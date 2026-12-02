import functools
import hashlib
import inspect
import logging
import time
from collections.abc import Awaitable, Callable, Mapping
from contextvars import ContextVar
from enum import Enum
from typing import (
    Annotated,
    Literal,
    ParamSpec,
    TypeVar,
    get_args,
    get_origin,
    get_type_hints,
)
from uuid import uuid4

import orjson
from fastapi import Response
from pydantic import BaseModel, TypeAdapter
from starlette.datastructures import MutableHeaders
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from . import database

logger = logging.getLogger(__name__)

_RELEASE_LOCK_SCRIPT = (
    "if redis.call('get', KEYS[1]) == ARGV[1] "
    "then return redis.call('del', KEYS[1]) else return 0 end"
)

P = ParamSpec("P")
R = TypeVar("R")

STALE_THRESHOLD = 0.8


def _get_response_from_args(
    func: Callable[..., object],
    args: tuple[object, ...],
    kwargs: Mapping[str, object],
) -> Response | None:
    sig = inspect.signature(func)
    bound = sig.bind_partial(*args, **kwargs)
    bound.apply_defaults()
    for param_value in bound.arguments.values():
        if isinstance(param_value, Response):
            return param_value
    return None


def _should_cache_response(response: Response | None) -> bool:
    return response is None or response.status_code == 200


def _make_cache_key(
    func: Callable[..., object],
    args: tuple[object, ...],
    kwargs: Mapping[str, object],
) -> str:
    sig = inspect.signature(func)
    bound = sig.bind_partial(*args, **kwargs)
    bound.apply_defaults()

    normalized_kwargs = {}
    for param_name, param_value in bound.arguments.items():
        if not isinstance(param_value, Response):
            normalized_kwargs[param_name] = param_value

    key_data = {
        "func": getattr(func, "__name__", repr(func)),
        "kwargs": normalized_kwargs,
    }

    key_hash = hashlib.md5(
        orjson.dumps(key_data, option=orjson.OPT_SORT_KEYS, default=str)
    ).hexdigest()
    return f"cache:endpoint:{getattr(func, '__name__', repr(func))}:{key_hash}"


def _make_refresh_lock_key(cache_key: str) -> str:
    return f"{cache_key}:refreshing"


def _serialize_value(value: object) -> dict[str, object]:
    if isinstance(value, BaseModel):
        serialized_value = value.model_dump(mode="json", by_alias=True)
    else:
        serialized_value = value

    return {
        "value": serialized_value,
        "created_at": time.time(),
        "is_stale": False,
    }


def _deserialize_value[T](
    data: object, adapter: TypeAdapter[T], expected_type: object
) -> T:
    if not isinstance(data, dict) or "value" not in data:
        return adapter.validate_python(data)

    value = data.get("value")

    origin = get_origin(expected_type)
    if origin is Annotated and isinstance(value, dict):
        args = get_args(expected_type)
        union_type = args[0]
        union_members = get_args(union_type)

        for member in union_members:
            if hasattr(member, "model_fields"):
                for field_name, field_info in member.model_fields.items():
                    if field_name in value and isinstance(value[field_name], str):
                        field_type = field_info.annotation
                        origin_type = get_origin(field_type)
                        if origin_type is Literal:
                            literal_args = get_args(field_type)
                            for arg in literal_args:
                                if (
                                    isinstance(arg, Enum)
                                    and arg.value == value[field_name]
                                ):
                                    value[field_name] = arg
                                    break

    return adapter.validate_python(value)


def _is_cache_stale(cache_data: object, ttl: int) -> bool:
    if not isinstance(cache_data, dict):
        return True

    if cache_data.get("is_stale"):
        return True

    created_at = cache_data.get("created_at")
    if created_at:
        if not isinstance(created_at, (int, float)):
            raise TypeError("Cache creation timestamp must be numeric")
        age = time.time() - created_at
        stale_threshold = ttl * STALE_THRESHOLD
        if age > stale_threshold:
            return True

    return False


def cached(
    ttl: int = 3600,
) -> Callable[[Callable[P, Awaitable[R]]], Callable[P, Awaitable[R]]]:
    def decorator(func: Callable[P, Awaitable[R]]) -> Callable[P, Awaitable[R]]:
        func_name: str = getattr(func, "__name__", repr(func))
        adapter: TypeAdapter[R] | None = None
        expected_type: object = None

        @functools.wraps(func)
        async def wrapper(*args: P.args, **kwargs: P.kwargs) -> R:
            nonlocal adapter, expected_type
            # Resolve annotations lazily, after the endpoint module has loaded.
            if adapter is None:
                hints = get_type_hints(func, include_extras=True)
                if "return" not in hints:
                    # Without a declared contract, cached JSON cannot safely be
                    # reconstructed as the function's return type.
                    return await func(*args, **kwargs)
                expected_type = hints["return"]
                adapter = TypeAdapter[R](expected_type)
            redis = await database.get_redis()
            cache_key = _make_cache_key(func, args, kwargs)
            refresh_lock_key = _make_refresh_lock_key(cache_key)

            try:
                cached_data = await redis.get(cache_key)
                if cached_data:
                    cache_entry = orjson.loads(cached_data)

                    if not _is_cache_stale(cache_entry, ttl):
                        age = time.time() - (
                            cache_entry.get("created_at") or time.time()
                        )
                        _limit_response_ttl(max(0, int(ttl - age)))
                        return _deserialize_value(
                            cache_entry,
                            adapter,
                            expected_type,
                        )

                    if isinstance(cache_entry, dict) and "value" in cache_entry:
                        try:
                            lock_token = uuid4().hex
                            if await redis.set(
                                refresh_lock_key, lock_token, ex=10, nx=True
                            ):
                                try:
                                    fresh_result = await func(*args, **kwargs)
                                    response_obj = _get_response_from_args(
                                        func, args, kwargs
                                    )
                                    if _should_cache_response(response_obj):
                                        serialized = _serialize_value(
                                            adapter.dump_python(
                                                fresh_result, mode="json", by_alias=True
                                            )
                                        )
                                        await redis.setex(
                                            cache_key, ttl, orjson.dumps(serialized)
                                        )
                                    _limit_response_ttl(ttl)
                                    return fresh_result
                                finally:
                                    await redis.eval(
                                        _RELEASE_LOCK_SCRIPT,
                                        1,
                                        refresh_lock_key,
                                        lock_token,
                                    )
                        except Exception:
                            logger.exception("Cache refresh error for %s", func_name)

                        _limit_response_ttl(0)
                        return _deserialize_value(
                            cache_entry,
                            adapter,
                            expected_type,
                        )

            except Exception:
                logger.exception("Cache get error for %s", func_name)

            result = await func(*args, **kwargs)

            response_obj = _get_response_from_args(func, args, kwargs)
            if _should_cache_response(response_obj):
                try:
                    serialized = _serialize_value(
                        adapter.dump_python(result, mode="json", by_alias=True)
                    )
                    await redis.setex(cache_key, ttl, orjson.dumps(serialized))
                except Exception:
                    logger.exception("Cache set error for %s", func_name)

            _limit_response_ttl(ttl)
            return result

        return wrapper

    return decorator


CACHE_CONTROL_POLICY = "__cache_control_policy__"
CachePolicy = tuple[str, str | None]
DEFAULT_PUBLIC_TTL = 3600
_response_ttl: ContextVar[int | None] = ContextVar("_response_ttl", default=None)
NO_STORE_CACHE_CONTROL = "private, no-store"


def _limit_response_ttl(seconds: int) -> None:
    current = _response_ttl.get()
    if current is None or seconds < current:
        _response_ttl.set(seconds)


def private[**P, R](func: Callable[P, R]) -> Callable[P, R]:
    setattr(func, CACHE_CONTROL_POLICY, ("private", None))
    return func


def no_store[**P, R](func: Callable[P, R]) -> Callable[P, R]:
    setattr(func, CACHE_CONTROL_POLICY, (NO_STORE_CACHE_CONTROL, "no-cache"))
    return func


class CacheControlMiddleware:
    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        async def send_with_cache_policy(message: Message) -> None:
            if message["type"] == "http.response.start":
                endpoint = scope.get("endpoint")
                policy = getattr(endpoint, CACHE_CONTROL_POLICY, None)
                headers = MutableHeaders(scope=message)
                if policy is not None:
                    cache_control, pragma = policy
                    headers["Cache-Control"] = cache_control
                    if pragma is not None:
                        headers["Pragma"] = pragma
                elif "cache-control" not in headers:
                    # Successful reads are public unless explicitly restricted.
                    if scope["method"] in {"GET", "HEAD"} and (
                        200 <= message["status"] < 300
                    ):
                        ttl = _response_ttl.get()
                        if ttl is None:
                            ttl = DEFAULT_PUBLIC_TTL
                        headers["Cache-Control"] = f"public, max-age=0, s-maxage={ttl}"
                    else:
                        headers["Cache-Control"] = NO_STORE_CACHE_CONTROL
                        headers["Pragma"] = "no-cache"
                else:
                    # Some error handlers supply headers without a decorator.
                    # Fastly requires private; no-store alone is not sufficient.
                    directives = {
                        part.strip().split("=", 1)[0].lower()
                        for part in headers["Cache-Control"].split(",")
                    }
                    if (
                        directives & {"no-store", "no-cache"}
                        and "private" not in directives
                    ):
                        headers["Cache-Control"] = (
                            f"private, {headers['Cache-Control']}"
                        )

            await send(message)

        token = _response_ttl.set(None)
        try:
            await self.app(scope, receive, send_with_cache_policy)
        finally:
            _response_ttl.reset(token)


async def mark_stale_by_pattern(pattern: str) -> int:
    try:
        redis = await database.get_redis()
        marked_count = 0
        cursor = 0
        while True:
            cursor, keys = await redis.scan(cursor=cursor, match=pattern, count=100)
            for key in keys:
                try:
                    cached_data = await redis.get(key)
                    if cached_data:
                        cache_entry = orjson.loads(cached_data)
                        if isinstance(cache_entry, dict):
                            cache_entry["is_stale"] = True
                            await redis.set(
                                key, orjson.dumps(cache_entry), keepttl=True
                            )
                            marked_count += 1
                except Exception:
                    logger.exception("Error marking key %s as stale", key)

            if cursor == 0:
                break

        return marked_count
    except Exception:
        logger.exception("Cache mark stale error for pattern %s", pattern)
        return 0


async def invalidate_cache_by_pattern(pattern: str) -> int:
    try:
        redis = await database.get_redis()
        deleted_count = 0
        cursor = 0
        while True:
            cursor, keys = await redis.scan(cursor=cursor, match=pattern, count=100)
            if keys:
                deleted_count += await redis.delete(*keys)

            if cursor == 0:
                break

        return deleted_count
    except Exception:
        logger.exception("Cache invalidation error for pattern %s", pattern)
        return 0

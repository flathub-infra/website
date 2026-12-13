import base64
import datetime
import re
from enum import StrEnum
from typing import Annotated, Any
from urllib.parse import urlsplit

import jwt
from fastapi import APIRouter, Depends, FastAPI, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel
from sentry_sdk.types import Breadcrumb, DataCollectionUserOptions, Event, Hint
from sqlalchemy import select

from . import http_client, models
from .config import settings
from .types import JSONObject, is_json_object


class EmailCategory(StrEnum):
    BUILD_NOTIFICATION = "build_notification"
    DEVELOPER_INVITE = "developer_invite"
    DEVELOPER_INVITE_ACCEPTED = "developer_invite_accepted"
    DEVELOPER_INVITE_DECLINED = "developer_invite_declined"
    DEVELOPER_LEFT = "developer_left"
    MODERATION_APPROVED = "moderation_approved"
    MODERATION_HELD = "moderation_held"
    MODERATION_DISCUSSION = "moderation_discussion"
    MODERATION_REJECTED = "moderation_rejected"
    SECURITY_LOGIN = "security_login"
    UPLOAD_TOKEN_CREATED = "upload_token_created"
    EMAIL_LOGIN = "email_login"


_EMAIL_LOGIN_TASK = "send_email_login_link"
_EMAIL_AUTH_PATH = "/auth/email"
_SERIALIZED_EMAIL_LOGIN = re.compile(
    r"""["']category["']\s*:\s*["']email_login["']|["']signinurl["']\s*:""",
    re.IGNORECASE,
)
# Stack frame fields describing code locations rather than runtime data.
_CODE_LOCATION_KEYS = frozenset(
    {"abs_path", "context_line", "filename", "module", "post_context", "pre_context"}
)
_AUTH_PATH_KEYS = frozenset(
    {"url", "url.full", "path", "route", "transaction", "transaction_name"}
)

# Sentry 3 collects more data by default than Sentry 2 did.
SENTRY_DATA_COLLECTION: DataCollectionUserOptions = {
    "user_info": False,
    "http_bodies": [],
    "queues": False,
    "database_query_data": False,
    "graphql": {"document": False, "variables": False},
    "gen_ai": {"inputs": False, "outputs": False},
    "mcp": {"inputs": False, "outputs": False},
    "http_headers": {
        "request": {
            "mode": "denylist",
            "terms": ["forwarded", "-ip", "remote-", "via", "-user"],
        },
    },
    "cookies": {"mode": "off"},
    "url_query_params": {"mode": "off"},
    "stack_frame_variables": {"mode": "denylist"},
}


def _is_email_auth_path(value: str) -> bool:
    try:
        path = urlsplit(value).path if "://" in value else value
    except ValueError:
        return _EMAIL_AUTH_PATH in value
    if " " in path:
        path = path.split(" ", 1)[1]
    path = path.split("?", 1)[0].split("#", 1)[0]
    return path in {_EMAIL_AUTH_PATH, f"/api/v2{_EMAIL_AUTH_PATH}"} or path.startswith(
        (f"{_EMAIL_AUTH_PATH}/", f"/api/v2{_EMAIL_AUTH_PATH}/")
    )


def _contains_email_auth_path(value: Any) -> bool:
    if isinstance(value, dict):
        for key, child in value.items():
            if (
                key in _AUTH_PATH_KEYS
                and isinstance(child, str)
                and _is_email_auth_path(child)
            ):
                return True
            if _contains_email_auth_path(child):
                return True
    elif isinstance(value, (list, tuple)):
        return any(_contains_email_auth_path(child) for child in value)
    return False


def _contains_email_login(value: Any) -> bool:
    if isinstance(value, dict):
        if value.get("category") == EmailCategory.EMAIL_LOGIN.value:
            return True
        if any(key.lower() == "signinurl" for key in value if isinstance(key, str)):
            return True
        for key, child in value.items():
            if key in _CODE_LOCATION_KEYS:
                continue
            if isinstance(child, str) and _EMAIL_LOGIN_TASK in child:
                return True
            if _contains_email_login(child):
                return True
    elif isinstance(value, (list, tuple)):
        return any(_contains_email_login(child) for child in value)
    elif isinstance(value, str):
        return (
            _SERIALIZED_EMAIL_LOGIN.search(value) is not None
            or _EMAIL_LOGIN_TASK in value
            or "/login/email/confirm" in value.lower()
        )
    return False


def sentry_before_send(event: Event, hint: Hint) -> Event:
    is_email_auth = _contains_email_auth_path(event)
    is_email_login = _contains_email_login(event)
    if not is_email_auth and not is_email_login:
        return event

    request = event.get("request")
    if isinstance(request, dict):
        safe_request: dict[str, object] = {}
        method = request.get("method")
        if isinstance(method, str):
            safe_request["method"] = method
        if is_email_auth:
            safe_request["url"] = _EMAIL_AUTH_PATH
        event["request"] = safe_request
    event.pop("extra", None)
    event.pop("breadcrumbs", None)
    event.pop("contexts", None)

    event.pop("message", None)
    event["logentry"] = {
        "message": (
            "Email login delivery failed"
            if is_email_login
            else "Email authentication request failed"
        )
    }
    exception = event.get("exception")
    if isinstance(exception, dict):
        for value in exception.get("values", []):
            if isinstance(value, dict):
                value["value"] = "[Filtered]"
                value.pop("mechanism", None)
                stacktrace = value.get("stacktrace")
                if isinstance(stacktrace, dict):
                    for frame in stacktrace.get("frames", []):
                        if isinstance(frame, dict):
                            frame.pop("vars", None)
    threads = event.get("threads")
    if isinstance(threads, dict):
        for thread in threads.get("values", []):
            if not isinstance(thread, dict):
                continue
            stacktrace = thread.get("stacktrace")
            if isinstance(stacktrace, dict):
                for frame in stacktrace.get("frames", []):
                    if isinstance(frame, dict):
                        frame.pop("vars", None)
    return event


def sentry_before_breadcrumb(crumb: Breadcrumb, hint: Hint) -> Breadcrumb | None:
    if _contains_email_auth_path(crumb) or _contains_email_login(crumb):
        return None
    return crumb


def sentry_traces_sampler(sampling_context: dict[str, Any]) -> float:
    # Spans are sent independently in Sentry 3. Exclude the whole request
    # before any child spans can be recorded, even if the caller sampled it.
    path = (sampling_context.get("asgi_scope") or {}).get("path")
    if isinstance(path, str) and _is_email_auth_path(path):
        return 0.0
    parent_sampled = sampling_context.get("parent_sampled")
    return float(parent_sampled) if parent_sampled is not None else 0.02


def _get_destination_and_append(
    payload: JSONObject,
    db,
    messages: list[tuple[str, JSONObject]],
    user: models.FlathubUser,
) -> None:
    message = _get_message_destination(user, payload, db)
    if message and message[0] not in dict(messages):
        messages.append(message)


def _get_message_destination(
    user: models.FlathubUser, payload: JSONObject, db
) -> tuple[str, JSONObject] | None:
    user_default_account = user.get_default_account(db)
    if user_default_account is None:
        print(f"Could not find default account for user #{user.id}")
        return None

    email = user_default_account.email
    if email is None:
        print(f"Could not find email address for user #{user.id}")
        return None

    return (email, payload)


def send_email_new(payload: JSONObject, db) -> None:
    from . import worker

    messages: list[tuple[str, JSONObject]] = []
    raw_message_info = payload.get("messageInfo")
    message_info = raw_message_info if is_json_object(raw_message_info) else {}
    app_name = message_info.get("appName") or message_info.get("appId")

    subject = payload.get("subject")
    if isinstance(app_name, str) and isinstance(subject, str):
        payload["subject"] = app_name + " | " + subject

    app_id = message_info.get("appId")
    if isinstance(app_id, str) and not payload.get("inform_only_moderators"):
        # Get the developers of the app
        by_github_repo = (
            db.session.query(models.FlathubUser)
            .filter(
                models.FlathubUser.id.in_(
                    select(models.GithubAccount.user).where(
                        models.GithubAccount.id
                        == models.GithubRepository.github_account,
                        models.GithubRepository.reponame == app_id,
                    )
                )
            )
            .all()
        )
        for user in by_github_repo:
            _get_destination_and_append(payload, db, messages, user)

        direct_upload_app = models.DirectUploadApp.by_app_id(db, app_id)
        if direct_upload_app is not None:
            by_direct_upload = models.DirectUploadAppDeveloper.by_app(
                db, direct_upload_app
            )
            for _dev, user in by_direct_upload:
                _get_destination_and_append(payload, db, messages, user)

    if "inform_only_moderators" in payload or "inform_moderators" in payload:
        users_with_moderator_permissions = models.FlathubUser.by_permission(
            db, "moderation"
        )
        for user in users_with_moderator_permissions:
            _get_destination_and_append(payload, db, messages, user)

    if payload.get("inform_admins"):
        admin_users = models.Role.by_name_users(db, models.RoleName.ADMIN)
        for user in admin_users:
            _get_destination_and_append(payload, db, messages, user)

    user_id = payload.get("userId")
    if isinstance(user_id, int):
        # Get the user's email address
        if user := models.FlathubUser.by_id(db, user_id):
            _get_destination_and_append(payload, db, messages, user)
        else:
            # User doesn't exist anymore?
            pass

    messages = [m for m in messages if m is not None]

    for dest, message in messages:
        # Queue each message separately so that if one fails, the others won't be resent when the task is retried
        worker.send_one_email_new.send(message, dest)


def send_one_email_new(payload: JSONObject, dest: str) -> None:
    payload["to"] = dest

    result = http_client.post(f"{settings.backend_node_url}/emails", json=payload)

    if result.status_code != 200:
        raise RuntimeError(f"Failed to send email (HTTP {result.status_code})")


router = APIRouter(prefix="/emails")


class BuildNotificationRequest(BaseModel):
    app_id: str
    build_id: int
    build_repo: str
    diagnostics: list[Any]


@router.post(
    "/build-notification",
    tags=["email"],
    responses={
        200: {"description": "Build notification sent successfully"},
        422: {"description": "Validation error"},
        500: {"description": "Internal server error"},
    },
)
def build_notification(
    request: BuildNotificationRequest,
    authorization: Annotated[HTTPAuthorizationCredentials, Depends(HTTPBearer())],
):
    from . import worker

    if settings.flat_manager_build_secret is None:
        raise HTTPException(
            status_code=500,
            detail="flat_manager_not_configured",
        )

    try:
        claims = jwt.decode(
            authorization.credentials,
            base64.b64decode(settings.flat_manager_build_secret),
            algorithms=["HS256"],
        )
        if "reviewcheck" not in claims["scope"]:
            raise HTTPException(status_code=403, detail="invalid_scope")
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="invalid_token")

    errors = [d for d in request.diagnostics if not d["is_warning"]]
    if not errors:
        return

    subject = f"Build #{request.build_id} failed"

    payload = {
        "messageId": f"{request.build_repo}/{request.build_id}",
        "creation_timestamp": datetime.datetime.now(datetime.UTC).timestamp(),
        "subject": subject,
        "previewText": subject,
        "messageInfo": {
            "category": EmailCategory.BUILD_NOTIFICATION,
            "appId": request.app_id,
            "appName": request.app_id,  # todo get app name
            "diagnostics": errors,
            "buildId": request.build_id,
            "buildRepo": request.build_repo,
        },
    }
    worker.send_email_new.send(payload)


def register_to_app(app: FastAPI):
    app.include_router(router)

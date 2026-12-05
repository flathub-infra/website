import asyncio
import importlib
import sys
import types
from contextlib import contextmanager
from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock

import dns.exception
import dns.resolver
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient


def _load_verification_module(monkeypatch):
    fake_worker = types.ModuleType("app.worker")
    fake_worker.republish_app = SimpleNamespace(send=lambda _app_id: None)

    fake_logins = types.ModuleType("app.logins")
    fake_logins.LoginInformation = type("LoginInformation", (), {})
    fake_logins.refresh_oauth_token = lambda _account: None

    monkeypatch.setitem(sys.modules, "app.worker", fake_worker)
    monkeypatch.setitem(sys.modules, "app.logins", fake_logins)
    sys.modules.pop("app.verification", None)

    import app.verification as verification_module

    return importlib.reload(verification_module)


class TxtAnswer:
    def __init__(self, *strings: bytes):
        self.strings = strings


def test_dns_record_name_uses_derived_domain(monkeypatch):
    verification = _load_verification_module(monkeypatch)

    assert (
        verification._get_dns_record_name("io.github.ramm_fr.Orion")
        == "_flathub.ramm-fr.github.io"
    )
    assert verification._get_dns_record_name("com.github.example.App") is None


def test_dns_checker_accepts_exact_split_token_among_multiple_records(monkeypatch):
    verification = _load_verification_module(monkeypatch)
    token = "12345678-1234-1234-1234-123456789abc"

    async def resolve(record_name, record_type, lifetime):
        assert record_name == "_flathub.ramm-fr.github.io"
        assert record_type == "TXT"
        assert lifetime == 5
        return [
            TxtAnswer(b"unrelated-token"),
            TxtAnswer(token[:18].encode(), token[18:].encode()),
        ]

    monkeypatch.setattr(verification.dns.asyncresolver, "resolve", resolve)

    result = asyncio.run(
        verification.CheckDnsVerification()(
            "io.github.ramm_fr.Orion",
            token,
        )
    )

    assert result == verification.DnsVerificationResult(verified=True)


def test_dns_checker_rejects_substring_token(monkeypatch):
    verification = _load_verification_module(monkeypatch)
    token = "12345678-1234-1234-1234-123456789abc"

    async def resolve(_record_name, _record_type, lifetime):
        assert lifetime == 5
        return [TxtAnswer(f"prefix-{token}-suffix".encode())]

    monkeypatch.setattr(verification.dns.asyncresolver, "resolve", resolve)

    result = asyncio.run(
        verification.CheckDnsVerification()("io.github.ramm_fr.Orion", token)
    )

    assert result == verification.DnsVerificationResult(
        verified=False,
        detail=verification.ErrorDetail.DNS_TOKEN_NOT_PRESENT,
    )


@pytest.mark.parametrize(
    ("error", "detail"),
    [
        (dns.resolver.NXDOMAIN(), "dns_record_not_found"),
        (dns.resolver.NoAnswer(), "dns_record_not_found"),
        (dns.exception.Timeout(), "dns_lookup_failed"),
        (dns.exception.DNSException("malformed reply"), "dns_lookup_failed"),
    ],
)
def test_dns_checker_maps_resolver_errors(monkeypatch, error, detail):
    verification = _load_verification_module(monkeypatch)

    async def resolve(_record_name, _record_type, lifetime):
        assert lifetime == 5
        raise error

    monkeypatch.setattr(verification.dns.asyncresolver, "resolve", resolve)

    result = asyncio.run(
        verification.CheckDnsVerification()(
            "io.github.ramm_fr.Orion",
            "12345678-1234-1234-1234-123456789abc",
        )
    )

    assert result == verification.DnsVerificationResult(
        verified=False,
        detail=detail,
    )


def test_domain_setup_and_available_methods_share_pending_token(monkeypatch):
    verification_module = _load_verification_module(monkeypatch)
    token = "12345678-1234-1234-1234-123456789abc"
    pending = SimpleNamespace(method="website", token=token, verified=False)
    replica_db = SimpleNamespace()

    @contextmanager
    def fake_get_db(db_type="replica"):
        assert db_type == "replica"
        yield replica_db

    monkeypatch.setattr(verification_module, "_check_app_id", lambda *args: None)
    monkeypatch.setattr(verification_module, "get_db", fake_get_db)
    monkeypatch.setattr(
        verification_module.models.AppVerification,
        "by_app_and_user",
        lambda _db, _app_id, _user: pending,
    )

    login = SimpleNamespace(user=SimpleNamespace(id=42))
    website = verification_module.setup_website_verification(
        login=login, app_id="org.example.App", new_app=False
    )
    dns_token = verification_module.setup_dns_verification(
        login=login, app_id="org.example.App", new_app=False
    )
    methods = verification_module.get_available_methods(
        login=login, app_id="org.example.App", new_app=False
    ).methods

    assert website.token == token
    assert dns_token == verification_module.DnsVerificationToken(
        domain="example.org",
        record_name="_flathub.example.org",
        token=token,
    )
    assert methods == [
        verification_module.AvailableMethod(
            method=verification_module.AvailableMethodType.WEBSITE,
            website="example.org",
            website_token=token,
        ),
        verification_module.AvailableMethod(
            method=verification_module.AvailableMethodType.DNS,
            dns_domain="example.org",
            dns_record_name="_flathub.example.org",
            dns_token=token,
        ),
    ]


def test_verification_status_is_not_http_cached(monkeypatch):
    verification = _load_verification_module(monkeypatch)
    redis = AsyncMock()
    redis.get.return_value = None
    monkeypatch.setattr(
        verification.cache.database, "get_redis", AsyncMock(return_value=redis)
    )
    monkeypatch.setattr(
        verification, "_get_existing_verification", lambda _app_id: None
    )
    app = FastAPI()
    verification.register_to_app(app)

    with TestClient(verification.cache.CacheControlMiddleware(app)) as client:
        response = client.get("/verification/org.example.App/status")

    assert response.status_code == 200
    assert response.json()["verified"] is False
    assert response.headers["cache-control"] == "private, no-store"
    assert response.headers["pragma"] == "no-cache"


@pytest.mark.parametrize(
    ("developer", "admin", "method", "account", "allowed"),
    [
        (True, False, "website", 42, True),
        (True, False, "website", 99, False),
        (False, False, "dns", 42, False),
        (True, False, "manual", 42, False),
        (False, True, "manual", 99, True),
        (True, True, "dns", 99, True),
        (True, True, None, None, False),
    ],
)
def test_can_unverify(monkeypatch, developer, admin, method, account, allowed):
    from app.login_info import logged_in

    verification = _load_verification_module(monkeypatch)
    app_id = "org.example.App"
    user = SimpleNamespace(
        id=42,
        permissions=lambda: {"modify-users"} if admin else set(),
        dev_flatpaks=lambda db: [app_id] if developer else [],
    )

    @contextmanager
    def get_db(_db_type):
        yield SimpleNamespace(session=SimpleNamespace(merge=lambda u: u))

    monkeypatch.setattr(verification, "get_db", get_db)
    existing = SimpleNamespace(method=method, account=account) if method else None
    monkeypatch.setattr(verification, "_get_existing_verification", lambda _: existing)
    app = FastAPI()
    verification.register_to_app(app)
    app.dependency_overrides[logged_in] = lambda: SimpleNamespace(user=user)
    with TestClient(verification.cache.CacheControlMiddleware(app)) as client:
        response = client.get(f"/verification/{app_id}/can-unverify")
    assert response.status_code == 200
    assert response.json() is allowed
    assert response.headers["cache-control"] == "private, no-store"


def test_dns_verification_status_reports_domain(monkeypatch):
    verification_module = _load_verification_module(monkeypatch)
    persisted = SimpleNamespace(
        method="dns",
        verified=True,
        verified_timestamp=datetime.fromtimestamp(123, UTC),
    )
    monkeypatch.setattr(
        verification_module,
        "_get_existing_verification",
        lambda _app_id: persisted,
    )

    result = asyncio.run(
        verification_module.get_verification_status.__wrapped__(
            "io.github.ramm_fr.Orion"
        )
    )

    assert result == verification_module.VerificationStatusDns(
        verified=True,
        timestamp="123",
        method=verification_module.VerificationMethod.DNS,
        website="ramm-fr.github.io",
    )


@pytest.mark.parametrize("new_app", [False, True])
def test_confirm_dns_verification_persists_expected_effects(monkeypatch, new_app):
    verification_module = _load_verification_module(monkeypatch)

    class FakeSession:
        def commit(self):
            events.append("commit")

        def query(self, model, *args, **kwargs):
            if model is verification_module.models.AppVerification:

                def lock():
                    events.append("lock")
                    return SimpleNamespace(first=lambda: pending)

                return SimpleNamespace(
                    filter_by=lambda **kw: SimpleNamespace(with_for_update=lock)
                )
            return SimpleNamespace(
                filter_by=lambda **kw: SimpleNamespace(first=lambda: None)
            )

        def execute(self, stmt):
            pass

    events = []
    pending = SimpleNamespace(
        method="website",
        token="12345678-1234-1234-1234-123456789abc",
        verified=False,
        verified_timestamp=None,
    )
    writer_db = SimpleNamespace(session=FakeSession())
    replica_db = SimpleNamespace()

    @contextmanager
    def fake_get_db(db_type="replica"):
        yield writer_db if db_type == "writer" else replica_db

    monkeypatch.setattr(verification_module, "_check_app_id", lambda *args: None)
    monkeypatch.setattr(verification_module, "get_db", fake_get_db)
    monkeypatch.setattr(
        verification_module.models.AppVerification,
        "by_app_and_user",
        lambda _db, _app_id, _user: pending,
    )
    monkeypatch.setattr(
        verification_module,
        "_cleanup_stale_verifications",
        lambda _db, app_id, account: events.append(("cleanup", app_id, account)),
    )
    monkeypatch.setattr(
        verification_module,
        "_create_direct_upload_app",
        lambda _user, app_id: events.append(("create", app_id)),
    )
    monkeypatch.setattr(
        verification_module.worker.republish_app,
        "send",
        lambda app_id: events.append(("republish", app_id)),
    )

    async def mark_stale(pattern):
        events.append(("cache", pattern))

    async def check(_app_id, _token):
        return verification_module.DnsVerificationResult(verified=True)

    monkeypatch.setattr(
        verification_module.cache,
        "mark_stale_by_pattern",
        mark_stale,
    )

    result = asyncio.run(
        verification_module.confirm_dns_verification(
            login=SimpleNamespace(user=SimpleNamespace(id=42)),
            app_id="org.example.App",
            new_app=new_app,
            check=check,
        )
    )

    assert result == verification_module.DnsVerificationResult(verified=True)
    assert pending.method == "dns"
    assert pending.verified is True
    assert pending.verified_timestamp is not None
    common_events = [
        "lock",
        ("cleanup", "org.example.App", 42),
        "commit",
    ]
    if new_app:
        assert events == [("create", "org.example.App"), *common_events]
    else:
        assert events == [
            *common_events,
            ("republish", "org.example.App"),
            ("cache", "cache:endpoint:get_verification_status:*"),
        ]


def test_direct_upload_creation_requires_direct_upload_permission(monkeypatch):
    verification_module = _load_verification_module(monkeypatch)
    user = SimpleNamespace(id=42, permissions=lambda: set())
    db_types = []
    database = SimpleNamespace(
        session=SimpleNamespace(
            merge=lambda _user: user,
            query=lambda *args, **kwargs: SimpleNamespace(
                filter_by=lambda **kw: SimpleNamespace(first=lambda: None)
            ),
            execute=lambda stmt: None,
        ),
    )

    @contextmanager
    def fake_get_db(db_type="replica"):
        db_types.append(db_type)
        yield database

    monkeypatch.setattr(verification_module, "get_db", fake_get_db)

    with pytest.raises(verification_module.HTTPException) as exc_info:
        verification_module._create_direct_upload_app(user, "org.example.App")

    assert exc_info.value.status_code == 403
    assert exc_info.value.detail == verification_module.ErrorDetail.NOT_UPLOADER
    assert db_types == ["writer", "replica"]

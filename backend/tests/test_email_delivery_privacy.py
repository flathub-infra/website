import json
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest

ROOT_DIR = Path(__file__).resolve().parents[1]
sys.path.append(str(ROOT_DIR))

from app import emails


def test_email_login_category_is_registered():
    assert emails.EmailCategory.EMAIL_LOGIN.value == "email_login"


def test_delivery_error_excludes_payload_and_response_body(monkeypatch):
    secret = "token-secret"
    response_body = f"upstream echoed {secret}"
    payload = {
        "messageInfo": {
            "category": emails.EmailCategory.EMAIL_LOGIN.value,
            "signInUrl": f"https://example.test/confirm#token={secret}",
        }
    }
    monkeypatch.setattr(
        emails.http_client,
        "post",
        lambda *args, **kwargs: SimpleNamespace(status_code=503, text=response_body),
    )

    try:
        emails.send_one_email_new(payload, "reader@example.test")
    except RuntimeError as error:
        assert "HTTP 503" in str(error)
        assert "Failed to send email" in str(error)
        assert secret not in repr(error)
        assert response_body not in repr(error)
        assert "reader@example.test" not in repr(error)
    else:
        raise AssertionError("send_one_email_new did not report the failed delivery")


def test_sentry_filter_removes_email_auth_request_data():
    token = "bearer-secret"
    event = {
        "request": {
            "url": "https://api.example.test/auth/email/confirm",
            "data": {"token": token},
        },
        "extra": {"input": token},
        "breadcrumbs": {"values": [{"data": {"token": token}}]},
        "exception": {
            "values": [
                {
                    "value": f"invalid token: {token}",
                    "stacktrace": {"frames": [{"vars": {"token": token}}]},
                }
            ]
        },
    }

    filtered = emails.sentry_before_send(event, {})

    serialized = json.dumps(filtered)
    assert token not in serialized
    assert "data" not in filtered["request"]
    assert filtered["request"] == {"url": "/auth/email"}
    assert "extra" not in filtered
    assert "breadcrumbs" not in filtered


def test_sentry_filter_removes_email_login_worker_args():
    token = "mail-link-secret"
    event = {
        "extra": {
            "actor_name": "send_email_login_link",
            "args": ["reader@example.test", token],
        },
        "contexts": {"dramatiq": {"args": ["reader@example.test", token]}},
        "breadcrumbs": {
            "values": [
                {
                    "data": {
                        "messageInfo": {
                            "category": "email_login",
                            "signInUrl": f"https://example.test/#token={token}",
                        }
                    }
                }
            ]
        },
        "exception": {"values": [{"value": f"failed with {token}"}]},
    }

    filtered = emails.sentry_before_send(event, {})

    serialized = json.dumps(filtered)
    assert token not in serialized
    assert "reader@example.test" not in serialized
    assert "extra" not in filtered
    assert "contexts" not in filtered
    assert "breadcrumbs" not in filtered


def test_sentry_breadcrumb_filter_drops_email_auth_and_mail_payloads():
    auth_breadcrumb = {
        "category": "http",
        "data": {
            "url": "https://api.example.test/auth/email/request",
            "body": "email",
        },
    }
    mail_breadcrumb = {
        "data": {"messageInfo": {"category": "email_login", "signInUrl": "secret"}}
    }
    serialized_mail_breadcrumb = {
        "data": {
            "body": json.dumps(
                {
                    "messageInfo": {
                        "category": "email_login",
                        "signInUrl": "secret",
                    }
                }
            )
        }
    }
    direct_link_breadcrumb = {
        "data": {
            "url": "https://example.test/en/login/email/confirm#token=secret",
        }
    }
    unrelated_breadcrumb = {
        "category": "http",
        "data": {"url": "https://example.test/"},
    }

    assert emails.sentry_before_breadcrumb(auth_breadcrumb, {}) is None
    assert emails.sentry_before_breadcrumb(mail_breadcrumb, {}) is None
    assert emails.sentry_before_breadcrumb(serialized_mail_breadcrumb, {}) is None
    assert emails.sentry_before_breadcrumb(direct_link_breadcrumb, {}) is None
    assert (
        emails.sentry_before_breadcrumb(unrelated_breadcrumb, {})
        is unrelated_breadcrumb
    )


def test_sentry_breadcrumb_filter_drops_email_auth_url_full():
    breadcrumb = {
        "category": "httplib",
        "data": {"url.full": "https://api.example.test/auth/email/request"},
    }

    assert emails.sentry_before_breadcrumb(breadcrumb, {}) is None


@pytest.mark.parametrize(
    ("path", "parent_sampled", "expected_rate"),
    [
        ("/auth/email/request", None, 0.0),
        ("/api/v2/auth/email/confirm", True, 0.0),
        ("/auth/login", None, 0.02),
        ("/auth/login", True, 1.0),
        ("/auth/login", False, 0.0),
    ],
)
def test_sentry_trace_sampling_excludes_email_auth(path, parent_sampled, expected_rate):
    sampling_context = {
        "asgi_scope": {"path": path},
        "parent_sampled": parent_sampled,
    }

    assert emails.sentry_traces_sampler(sampling_context) == expected_rate


def test_sentry_filter_keeps_unrelated_errors_in_email_login_module():
    event = {
        "message": "database timeout",
        "exception": {
            "values": [
                {
                    "value": "database timeout",
                    "stacktrace": {
                        "frames": [
                            {
                                "filename": "app/email_login.py",
                                "abs_path": "/app/app/email_login.py",
                                "module": "app.email_login",
                                "function": "email_login_allowed",
                                "context_line": "    if email_login_allowed(db, user):",
                                "vars": {"user_id": "1"},
                            }
                        ]
                    },
                }
            ]
        },
    }

    filtered = emails.sentry_before_send(event, {})

    assert filtered["message"] == "database timeout"
    assert filtered["exception"]["values"][0]["value"] == "database timeout"
    frame = filtered["exception"]["values"][0]["stacktrace"]["frames"][0]
    assert frame["vars"] == {"user_id": "1"}

import hashlib
import hmac
import json
import os
import sys
from unittest.mock import patch

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.append(ROOT_DIR)

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import config
from app.routes import github_webhook

SECRET = "hook-secret"


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(config.settings, "github_org_webhook_secret", SECRET)
    app = FastAPI()
    github_webhook.register_to_app(app)
    with TestClient(app) as client_:
        yield client_


def _post(client, payload, event="membership", secret=SECRET, raw=None):
    body = raw if raw is not None else json.dumps(payload).encode()
    headers = {"X-GitHub-Event": event}
    if secret is not None:
        digest = hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
        headers["X-Hub-Signature-256"] = f"sha256={digest}"
    return client.post("/webhooks/github", content=body, headers=headers)


@pytest.mark.parametrize(
    ("event", "payload"),
    [
        ("membership", {"organization": {"login": "flathub"}}),
        ("team", {"action": "deleted", "organization": {"login": "flathub"}}),
        (
            "team",
            {"action": "edited", "changes": {}, "organization": {"login": "flathub"}},
        ),
        (
            "organization",
            {"action": "member_removed", "organization": {"login": "flathub"}},
        ),
    ],
)
def test_team_events_enqueue_sync(client, event, payload):
    with patch("app.worker.sync_moderators.sync_moderators.send") as send:
        response = _post(client, payload, event)

    assert response.status_code == 200
    send.assert_called_once_with()


@pytest.mark.parametrize(
    ("event", "payload"),
    [
        ("membership", {"organization": {"login": "other"}}),
        ("ping", {"organization": {"login": "flathub"}}),
        (
            "team",
            {"action": "added_to_repository", "organization": {"login": "flathub"}},
        ),
        (
            "team",
            {
                "action": "edited",
                "changes": {"name": {"from": "old"}},
                "organization": {"login": "flathub"},
            },
        ),
        (
            "organization",
            {"action": "member_added", "organization": {"login": "flathub"}},
        ),
    ],
)
def test_other_events_are_ignored(client, event, payload):
    with patch("app.worker.sync_moderators.sync_moderators.send") as send:
        response = _post(client, payload, event)

    assert response.status_code == 200
    send.assert_not_called()


@pytest.mark.parametrize("secret", [None, "wrong"])
def test_bad_signature_rejected(client, secret):
    with patch("app.worker.sync_moderators.sync_moderators.send") as send:
        response = _post(client, {"organization": {"login": "flathub"}}, secret=secret)

    assert response.status_code == 401
    send.assert_not_called()


def test_invalid_json_rejected(client):
    response = _post(client, None, raw=b"not json")

    assert response.status_code == 400


def test_unset_secret_returns_503(client, monkeypatch):
    monkeypatch.setattr(config.settings, "github_org_webhook_secret", None)

    response = _post(client, {"organization": {"login": "flathub"}})

    assert response.status_code == 503


def test_enqueue_failure_returns_503(client):
    with patch(
        "app.worker.sync_moderators.sync_moderators.send",
        side_effect=RuntimeError("broker down"),
    ):
        response = _post(client, {"organization": {"login": "flathub"}})

    assert response.status_code == 503

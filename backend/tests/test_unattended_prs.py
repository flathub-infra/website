import hashlib
import hmac
import importlib
import json
import os
from contextlib import contextmanager
from datetime import timedelta
from types import SimpleNamespace
from unittest.mock import MagicMock
from uuid import uuid4

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import config, login_info, models, unattended_prs, utils
from app.routes import github_webhook
from app.routes import unattended_prs as unattended_routes

ping_module = importlib.import_module("app.worker.ping_unattended_prs")
check_module = importlib.import_module("app.worker.check_unattended_pr_response")

SECRET = "hook-secret"
REPO = "org.example.App"


@pytest.fixture
def db(monkeypatch):
    url = os.getenv("TEST_DATABASE_URL")
    if not url:
        pytest.skip("TEST_DATABASE_URL is not configured")

    from sqlalchemy import create_engine, text
    from sqlalchemy.orm import Session

    from app.db_session import DBSession

    schema = f"unattended_{uuid4().hex}"
    admin = create_engine(url)
    with admin.begin() as connection:
        connection.execute(text(f'CREATE SCHEMA "{schema}"'))
    engine = create_engine(url, connect_args={"options": f"-c search_path={schema}"})
    try:
        models.Base.metadata.create_all(
            engine, tables=[models.Base.metadata.tables["unattendedpullrequest"]]
        )

        @contextmanager
        def writer(_db_type="writer"):
            with Session(engine, expire_on_commit=False) as session:
                yield DBSession(session)
                session.commit()

        for module in (github_webhook, ping_module, check_module, unattended_routes):
            monkeypatch.setattr(module, "get_db", writer)
        yield writer
    finally:
        engine.dispose()
        with admin.begin() as connection:
            connection.execute(text(f'DROP SCHEMA "{schema}" CASCADE'))
        admin.dispose()


@pytest.fixture
def client(monkeypatch, db):
    monkeypatch.setattr(config.settings, "github_org_webhook_secret", SECRET)
    app = FastAPI()
    github_webhook.register_to_app(app)
    with TestClient(app) as client_:
        yield client_


@pytest.fixture
def github(monkeypatch):
    github = MagicMock()
    repo = github.return_value.get_repo.return_value
    repo.get_collaborator_permission.side_effect = lambda login: (
        "write"
        if login in {"maintainer", "team-writer"}
        else "admin"
        if login == "owner"
        else "read"
    )
    repo.get_collaborators.return_value = [
        SimpleNamespace(
            login=login,
            type=kind,
            permissions=SimpleNamespace(push=push, admin=admin),
        )
        for login, kind, push, admin in [
            ("maintainer", "User", True, False),
            ("team-writer", "User", True, False),
            ("reviewer", "User", True, False),
            ("admin", "User", True, True),
            ("flathubbot", "User", True, False),
            ("reader", "User", False, False),
        ]
    ]
    repo.get_commit.return_value.get_combined_status.return_value.state = "success"
    repo.get_pull.return_value.draft = False
    team = github.return_value.get_organization.return_value.get_team_by_slug
    team.return_value.get_members.return_value = [SimpleNamespace(login="reviewer")]
    monkeypatch.setattr(ping_module, "Github", github)
    monkeypatch.setattr(check_module, "Github", github)
    actor = check_module.check_unattended_pr_response
    monkeypatch.setattr(actor, "send", actor.fn)
    return repo


def _post(client, event, payload, secret=SECRET):
    body = json.dumps(
        {"organization": {"login": "flathub"}, "repository": {"name": REPO}, **payload}
    ).encode()
    digest = hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    return client.post(
        "/webhooks/github",
        content=body,
        headers={"X-GitHub-Event": event, "X-Hub-Signature-256": f"sha256={digest}"},
    )


def _user(login, kind="User"):
    return {"login": login, "type": kind}


def _open(
    client,
    age,
    number=1,
    author="alice",
    kind="User",
    action="opened",
    draft=False,
    base="master",
    changes=None,
):
    opened = (utils.utcnow() - age).isoformat() + "Z"
    response = _post(
        client,
        "pull_request",
        {
            "action": action,
            "changes": changes or {},
            "pull_request": {
                "number": number,
                "title": f"Fix {number}",
                "user": _user(author, kind),
                "author_association": "CONTRIBUTOR",
                "head": {"sha": "abc"},
                "base": {"ref": base},
                "draft": draft,
                "created_at": opened,
            },
        },
    )
    assert response.status_code == 200


def _comment(client, login, association, kind="User", number=1, body="Looks good"):
    response = _post(
        client,
        "issue_comment",
        {
            "action": "created",
            "issue": {"number": number, "pull_request": {}},
            "comment": {
                "user": _user(login, kind),
                "author_association": association,
                "body": body,
            },
        },
    )
    assert response.status_code == 200


def _listed(db):
    with db() as session:
        return [
            item.number
            for item in unattended_prs.list_unattended(session, utils.utcnow())
        ]


def test_bad_signature_records_nothing(client, db):
    response = _post(client, "pull_request", {"action": "opened"}, secret="wrong")

    assert response.status_code == 401
    assert _listed(db) == []


def test_beta_prs_are_not_tracked(client, db):
    _open(client, timedelta(days=11), base="beta")

    assert _listed(db) == []


def test_retargeting_follows_beta_exclusion(client, db):
    _open(client, timedelta(days=11))
    _open(client, timedelta(days=11), action="edited", base="beta")
    assert _listed(db) == []

    _open(
        client,
        timedelta(days=11),
        action="edited",
        changes={"base": {"ref": {"from": "beta"}}},
    )
    with db() as session:
        row = session.scalars(unattended_prs.select(unattended_prs.Model)).one()
        assert row.closed_at is None
        assert utils.utcnow() - row.opened_at < timedelta(minutes=1)


def test_tracked_beta_pr_is_dropped_before_ping(client, db, github):
    _open(client, timedelta(days=11))
    github.get_pull.return_value.base.ref = "beta"

    ping_module.ping_unattended_prs.fn()

    assert _listed(db) == []
    github.get_issue.return_value.create_comment.assert_not_called()


@pytest.mark.parametrize(
    ("login", "association", "listed"),
    [
        ("maintainer", "COLLABORATOR", []),
        ("team-writer", "MEMBER", []),
        ("owner", "MEMBER", []),
        ("reviewer", "MEMBER", []),
        ("reader", "COLLABORATOR", [1]),
        ("org-member", "MEMBER", [1]),
        ("passerby", "NONE", [1]),
    ],
)
def test_only_writers_and_reviewers_answer_pr(
    client, db, github, login, association, listed
):
    _open(client, timedelta(days=11))
    ping_module.ping_unattended_prs.fn()

    _comment(client, login, association)

    assert _listed(db) == listed


@pytest.mark.parametrize(
    ("login", "kind"),
    [("alice", "User"), ("flathubbot", "User"), ("github-actions[bot]", "Bot")],
)
def test_author_and_bot_comments_keep_pr_waiting(client, db, github, login, kind):
    _open(client, timedelta(days=11))

    _comment(client, login, "COLLABORATOR", kind)

    assert _listed(db) == [1]


def test_bot_command_keeps_pr_waiting(client, db, github):
    _open(client, timedelta(days=11))

    _comment(client, "maintainer", "COLLABORATOR", body="bot, build")

    assert _listed(db) == [1]


@pytest.mark.parametrize(("state", "listed"), [("pending", []), ("success", [1])])
def test_bot_pr_needs_green_ci(client, db, github, state, listed):
    github.get_commit.return_value.get_combined_status.return_value.state = state
    _open(client, timedelta(days=11), author="flathubbot")

    ping_module.ping_unattended_prs.fn()

    assert _listed(db) == listed
    assert github.get_issue.return_value.create_comment.called == bool(listed)


def test_ping_is_sent_once_to_team_writers(client, db, github):
    _open(client, timedelta(days=5))

    ping_module.ping_unattended_prs.fn()
    ping_module.ping_unattended_prs.fn()

    comment = github.get_issue.return_value.create_comment
    comment.assert_called_once()
    body = comment.call_args.args[0]
    assert body.startswith("@maintainer @team-writer this pull request")
    assert "@admin" not in body
    assert "@reviewer" not in body
    github.get_collaborators.assert_called_once_with(affiliation="all")


def test_ping_waits_five_days(client, db, github):
    _open(client, timedelta(days=5) - timedelta(minutes=1))

    ping_module.ping_unattended_prs.fn()

    github.get_issue.return_value.create_comment.assert_not_called()


@pytest.mark.parametrize("author", ["team-writer", "reviewer"])
def test_writer_and_reviewer_prs_are_dropped(client, db, github, author):
    _open(client, timedelta(days=11), author=author)

    ping_module.ping_unattended_prs.fn()

    assert _listed(db) == []
    github.get_issue.return_value.create_comment.assert_not_called()


def test_dashboard_lists_from_ten_days_oldest_first(client, db):
    _open(client, timedelta(days=10) - timedelta(minutes=1), number=1)
    _open(client, timedelta(days=10), number=2)
    _open(client, timedelta(days=30), number=3)

    assert _listed(db) == [3, 2]


def test_dismissed_pr_is_neither_listed_nor_pinged(client, db, github):
    _open(client, timedelta(days=11))

    unattended_routes.dismiss_unattended_pull_request(REPO, 1, moderator=None)
    ping_module.ping_unattended_prs.fn()

    assert _listed(db) == []
    github.get_issue.return_value.create_comment.assert_not_called()


def test_draft_prs_are_not_tracked(client, db):
    _open(client, timedelta(days=11), number=1, draft=True)
    _open(client, timedelta(days=11), number=2)
    _open(client, timedelta(days=11), number=2, action="converted_to_draft", draft=True)

    assert _listed(db) == []


def test_existing_draft_tracking_is_dropped(client, db, github):
    _open(client, timedelta(days=11))
    github.get_pull.return_value.draft = True

    ping_module.ping_unattended_prs.fn()

    assert _listed(db) == []
    github.get_issue.return_value.create_comment.assert_not_called()


def test_ready_for_review_starts_waiting(client, db, monkeypatch):
    _open(client, timedelta(days=30), number=1, draft=True)
    _open(client, timedelta(days=30), number=1, action="ready_for_review")
    _open(client, timedelta(days=30), number=2)
    _open(client, timedelta(days=30), number=2, action="converted_to_draft", draft=True)
    _open(client, timedelta(days=30), number=2, action="ready_for_review")

    assert _listed(db) == []
    later = utils.utcnow() + timedelta(days=10)
    monkeypatch.setattr(utils, "utcnow", lambda: later)
    assert _listed(db) == [1, 2]


@pytest.mark.parametrize(
    ("permissions", "status"),
    [
        ({"moderation", "view-users", "modify-users"}, 200),
        ({"moderation"}, 200),
        ({"quality-moderation"}, 403),
    ],
)
def test_dashboard_needs_moderation(db, monkeypatch, permissions, status):
    user = SimpleNamespace(permissions=lambda: permissions)

    @contextmanager
    def replica(_db_type="replica"):
        yield SimpleNamespace(session=SimpleNamespace(merge=lambda value: value))

    monkeypatch.setattr(login_info, "get_db", replica)
    app = FastAPI()
    app.dependency_overrides[login_info.logged_in] = lambda: SimpleNamespace(user=user)
    unattended_routes.register_to_app(app)
    with TestClient(app) as client:
        response = client.get("/admin/unattended-pull-requests")

        dismiss = client.post(f"/admin/unattended-pull-requests/{REPO}/1/dismiss")

    assert response.status_code == status
    assert dismiss.status_code == (403 if status == 403 else 404)

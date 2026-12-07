import importlib
import os
import sys
from contextlib import contextmanager
from types import SimpleNamespace
from unittest.mock import MagicMock

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.append(ROOT_DIR)

import pytest

from app import models

module = importlib.import_module("app.worker.sync_moderators")


def _user(user_id):
    return SimpleNamespace(id=user_id, deleted=False)


@pytest.fixture
def sync(monkeypatch):
    moderators = [_user(1), _user(2)]
    role = SimpleNamespace(id=7, flathubusers=moderators)
    session = MagicMock()
    session.scalars.return_value = [2, 3]
    db = SimpleNamespace(session=session)

    @contextmanager
    def fake_get_db(db_type):
        assert db_type == "writer"
        yield db

    team = SimpleNamespace(get_members=lambda: [SimpleNamespace(id=22)])
    github = MagicMock()
    github.return_value.get_organization.return_value.get_team_by_slug.return_value = (
        team
    )
    audit = MagicMock()

    monkeypatch.setattr(module, "get_db", fake_get_db)
    monkeypatch.setattr(module, "Github", github)
    monkeypatch.setattr(module.audit_log, "enqueue_audit_log", audit)
    monkeypatch.setattr(models.Role, "by_name", lambda db, name: role)
    return SimpleNamespace(session=session, audit=audit, github=github)


def test_grants_and_revokes_to_match_team(sync):
    module.sync_moderators.fn()

    (added,) = sync.session.add_all.call_args.args
    assert [row.flathubuser_id for row in added] == [3]
    sync.session.execute.assert_called()
    audited = [
        (call.args[2], call.kwargs["target_user_id"])
        for call in sync.audit.call_args_list
    ]
    assert audited == [
        (models.AuditEventType.ROLE_GRANTED, 3),
        (models.AuditEventType.ROLE_REVOKED, 1),
    ]


def test_dry_run_changes_nothing(sync):
    module.sync_moderators.fn(dry_run=True)

    sync.session.add_all.assert_not_called()
    sync.audit.assert_not_called()


def test_github_failure_changes_nothing(sync):
    sync.github.return_value.get_organization.side_effect = RuntimeError("boom")

    with pytest.raises(RuntimeError):
        module.sync_moderators.fn()

    sync.session.add_all.assert_not_called()
    sync.audit.assert_not_called()

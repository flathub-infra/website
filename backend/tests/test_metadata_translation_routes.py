from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
from github import Consts, GithubException

from app import login_info
from app import metadata_translation_batches as batches
from app.metadata_translation_github import MetadataSource
from app.metadata_translations import MetadataDocument, MetadataError
from app.routes import metadata_translations as routes


def client(monkeypatch, *, authenticated=True, permissions=(), disabled=False):
    app = FastAPI()
    routes.register_to_app(app)
    user = SimpleNamespace(
        id=42, login_disabled=disabled, permissions=lambda: set(permissions)
    )
    database = MagicMock()
    database.__enter__.return_value.session.get.return_value = user
    monkeypatch.setattr(login_info, "get_db", lambda *args: database)

    @app.middleware("http")
    async def session(request, call_next):
        request.scope["session"] = (
            {"user-id": user.id, "auth-method": "github"} if authenticated else {}
        )
        return await call_next(request)

    repo = MagicMock()
    monkeypatch.setattr(routes, "_repo", lambda *args, **kwargs: repo)
    monkeypatch.setattr(
        routes,
        "read_saved_translation",
        lambda repo, source, app_id, locale: (
            source,
            batches._annotate(MetadataDocument(source.content, app_id, locale), {}),
            None,
            None,
            None,
            [],
        ),
    )
    return TestClient(app), repo


INDEX_STATUS_PATHS = (
    "/metadata-translations/index-status",
    "/metadata-translations/index-status/org.example.App?locale=de",
)
PROTECTED_GET_PATHS = (
    "/metadata-translations/org.example.App?locale=de",
    "/metadata-translations/queue?locale=de",
    *INDEX_STATUS_PATHS,
)


@pytest.mark.parametrize("authenticated,disabled", [(False, False), (True, True)])
def test_metadata_translation_routes_require_active_login(
    monkeypatch, authenticated, disabled
):
    http, repo = client(monkeypatch, authenticated=authenticated, disabled=disabled)
    url = "/metadata-translations/org.example.App?locale=de"
    for path in PROTECTED_GET_PATHS:
        assert http.get(path).status_code == 401
    assert (
        http.post(
            url, json={"revision": "a" * 40, "changes": {"/component/summary": "Text"}}
        ).status_code
        == 401
    )
    repo.create_pull.assert_not_called()


def test_revision_conflict_is_actionable(monkeypatch):
    http, _ = client(monkeypatch)
    submit = MagicMock(side_effect=MetadataError("source_changed"))
    monkeypatch.setattr(routes, "queue_translation", submit)
    response = http.post(
        "/metadata-translations/org.example.App?locale=de",
        json={
            "revision": "a" * 40,
            "versions": {"/component/summary": "v1"},
            "changes": {"/component/summary": "Text"},
        },
    )
    assert response.status_code == 409
    assert response.json()["detail"] == "source_changed"
    assert submit.call_args.args[-1] == 42


def test_save_returns_queued_without_a_pull_request_url(monkeypatch):
    http, repo = client(monkeypatch)
    queue = MagicMock(return_value={"url": None, "state": "queued", "units": []})
    monkeypatch.setattr(routes, "queue_translation", queue)
    response = http.post(
        "/metadata-translations/org.example.App?locale=de",
        json={
            "revision": "a" * 40,
            "versions": {"/component/summary": "v1"},
            "changes": {"/component/summary": "Text"},
        },
    )
    assert response.status_code == 200
    assert response.json() == {"url": None, "state": "queued", "units": []}
    assert queue.call_args.args[-1] == 42
    repo.create_pull.assert_not_called()


def test_collaboration_precondition_and_conflict_payload(monkeypatch):
    http, _ = client(monkeypatch)
    unit = routes.SharedTranslationUnit(
        id="summary",
        source="Text",
        field="summary",
        context="",
        translation="Theirs",
        version="new-version",
        last_editor_id=43,
    )
    queue = MagicMock(side_effect=batches.TextConflict(unit))
    monkeypatch.setattr(routes, "queue_translation", queue)
    url = "/metadata-translations/org.example.App?locale=de"
    draft = {"revision": "a" * 40, "changes": {"summary": "Mine"}}
    assert http.post(url, json=draft).status_code == 422
    queue.assert_not_called()
    response = http.post(url, json={**draft, "versions": {"summary": "old-version"}})
    assert response.status_code == 409
    assert response.json()["detail"] == {
        "code": "text_conflict",
        "unit": unit.model_dump(),
    }


def test_read_source_returns_existing_translations_and_submission_availability(
    monkeypatch,
):
    http, _ = client(monkeypatch)
    monkeypatch.setattr(routes.config.settings, "github_bot_token", None)
    monkeypatch.setattr(
        routes,
        "read_source",
        lambda *args: SimpleNamespace(
            revision="a" * 40,
            sha="file-sha",
            path="org.example.App.metainfo.xml",
            content=b"""<component><id>org.example.App</id>
                <metadata_license>CC0-1.0</metadata_license>
                <summary>Read text</summary>
                <summary xml:lang="de">Text lesen</summary></component>""",
        ),
    )
    response = http.get("/metadata-translations/org.example.App?locale=de")
    assert response.status_code == 200
    data = response.json()
    assert data["units"][0]["translation"] == "Text lesen"
    assert data["metadata_license"] == "CC0-1.0"
    assert data["can_submit"] is False
    assert "/blob/" + "a" * 40 in data["source_url"]


def test_editor_reads_without_github_request_delay(monkeypatch):
    app_id = "org.example.App"
    database = MagicMock()
    monkeypatch.setattr(routes, "get_db", lambda _: database)
    app = SimpleNamespace(type="desktop-application", appstream={})
    monkeypatch.setattr(routes.App, "by_appid", lambda *_: app)
    monkeypatch.setattr(routes.config.settings, "github_bot_token", "test-token")
    github = MagicMock()
    monkeypatch.setattr(routes, "Github", github)

    routes._repo(app_id)

    github.assert_called_once_with("test-token", seconds_between_requests=0)
    github.return_value.get_repo.assert_called_once_with(f"flathub/{app_id}")

    github.reset_mock()
    routes._repo(app_id, write=True)

    github.assert_called_once_with(
        "test-token", seconds_between_requests=Consts.DEFAULT_SECONDS_BETWEEN_REQUESTS
    )


@pytest.mark.parametrize(
    "conflict", ["source", "missing", "invalid", "wrong_component"]
)
def test_published_branch_conflict_returns_recoverable_snapshot(monkeypatch, conflict):
    http, repo = client(monkeypatch)
    content = b"""<component><id>org.example.App</id>
        <metadata_license>CC0-1.0</metadata_license>
        <summary>Read text</summary></component>"""
    source = MetadataSource("a" * 40, "metadata.xml", "file-sha", content)
    document = MetadataDocument(content, "org.example.App", "de")
    saved = document.apply({document.units()[0].id: "Saved translation"})
    batch = SimpleNamespace(
        recipe_target=None,
        revision=source.revision,
        path=source.path,
        source_sha=source.sha,
        source_content=content,
        content=saved,
        locale="de",
        field_edits={},
        state="submitted",
        changes={},
        error=None,
        generation=0,
        published_ids=[document.units()[0].id],
        previous_translations=[],
        url="https://github.com/flathub/org.example.App/pull/1",
    )
    query = MagicMock()
    query.first.return_value = batch
    query.with_for_update.return_value = query
    monkeypatch.setattr(batches, "_query", lambda *args: query)
    monkeypatch.setattr(batches, "get_db", MagicMock())
    monkeypatch.setattr(routes, "read_source", lambda *args: source)
    monkeypatch.setattr(
        routes, "read_saved_translation", batches.read_saved_translation
    )
    monkeypatch.setattr(routes.config.settings, "github_bot_token", "test-token")
    repo.get_pulls.return_value = [
        SimpleNamespace(
            state="open",
            merged=False,
            base=SimpleNamespace(ref="master"),
            head=SimpleNamespace(ref="translations/test"),
        )
    ]
    repo.get_pull.return_value = repo.get_pulls.return_value[0]
    repo.get_contents.return_value = SimpleNamespace(
        decoded_content=saved.replace(b"Read text", b"Changed source")
    )
    if conflict == "missing":
        repo.get_contents.side_effect = GithubException(404, {"message": "Not found"})
    elif conflict == "invalid":
        repo.get_contents.return_value.decoded_content = (
            b"<component>Unescaped & text</component>"
        )
    elif conflict == "wrong_component":
        repo.get_contents.return_value.decoded_content = saved.replace(
            b"org.example.App", b"org.example.Other"
        )
    for _ in range(2):
        response = http.get("/metadata-translations/org.example.App?locale=de")
        assert response.status_code == 200
        data = response.json()
        assert data["revision"] == source.revision
        assert data["pull_request_url"] == batch.url
        assert data["units"][0]["source"] == "Read text"
        if conflict == "source":
            assert data["batch_error"] is None
            assert data["can_submit"] is True
            assert data["units"][0]["translation"] == ""
            assert [item["translation"] for item in data["previous_translations"]] == [
                "Saved translation"
            ]
        else:
            assert data["batch_error"] == "source_changed"
            assert data["batch_state"] == "failed"
            assert data["can_submit"] is False
            assert data["units"][0]["translation"] == "Saved translation"


@pytest.mark.parametrize(
    "permissions", [(), ("modify-users",), ("moderation",), ("quality-moderation",)]
)
def test_users_can_open_queue_but_not_index_status(monkeypatch, permissions):
    http, _ = client(monkeypatch, permissions=permissions)
    monkeypatch.setattr(
        routes,
        "language_queue",
        lambda _: {
            "apps": [],
            "attention": [],
            "indexing": False,
            "first_checks_pending": False,
        },
    )
    assert http.get("/metadata-translations/queue?locale=de").status_code == 200
    for path in INDEX_STATUS_PATHS:
        assert http.get(path).status_code == 403


@pytest.mark.parametrize("authenticated", [True, False])
def test_dismiss_recovered_translation_requires_login(monkeypatch, authenticated):
    http, _ = client(monkeypatch, authenticated=authenticated)
    mark_reviewed = MagicMock(return_value=[])
    monkeypatch.setattr(routes, "mark_translation_reviewed", mark_reviewed)
    item = {
        "id": "/component/summary",
        "field": "summary",
        "context": "",
        "source": "Original",
        "translation": "Recovered",
        "markup": False,
    }
    response = http.post(
        "/metadata-translations/org.example.App/dismiss?locale=de", json=item
    )
    if authenticated:
        assert response.status_code == 200
        assert response.json() == []
        mark_reviewed.assert_called_once_with("org.example.App", "de", item)
    else:
        assert response.status_code == 401
        mark_reviewed.assert_not_called()


@pytest.mark.parametrize("catalog_removed", [False, True])
def test_missing_source_exposes_read_only_snapshot(monkeypatch, catalog_removed):
    http, _ = client(monkeypatch)
    if catalog_removed:
        monkeypatch.setattr(
            routes, "_repo", MagicMock(side_effect=HTTPException(404, "app_not_found"))
        )
    else:
        monkeypatch.setattr(
            routes,
            "read_source",
            MagicMock(side_effect=MetadataError("unsupported_metadata")),
        )
    snapshot = MagicMock(
        return_value={
            "revision": "a" * 40,
            "path": "metadata.xml",
            "source_url": "",
            "locale": "de",
            "units": [],
            "metadata_license": "",
            "can_submit": False,
            "batch_error": "source_unavailable",
            "previous_translations": [
                {
                    "id": "x",
                    "field": "summary",
                    "context": "",
                    "source": "Old",
                    "translation": "Saved",
                }
            ],
        }
    )
    monkeypatch.setattr(routes, "unavailable_source_snapshot", snapshot)
    response = http.get("/metadata-translations/org.example.App?locale=de")
    assert response.status_code == 200
    assert response.json()["can_submit"] is False
    assert response.json()["previous_translations"][0]["translation"] == "Saved"
    snapshot.assert_called_once_with("org.example.App", "de")


def test_opt_out_takes_precedence_over_saved_snapshot(monkeypatch):
    http, _ = client(monkeypatch)
    record = MagicMock()
    monkeypatch.setattr(routes, "record_translation_opt_out", record)
    monkeypatch.setattr(
        routes,
        "read_source",
        MagicMock(side_effect=routes.TranslationsDisabled()),
    )
    snapshot = MagicMock(return_value=None)
    monkeypatch.setattr(routes, "unavailable_source_snapshot", snapshot)
    response = http.get("/metadata-translations/org.example.App?locale=de")
    assert response.status_code == 422
    assert response.json()["detail"] == "translations_disabled"
    record.assert_called_once_with("org.example.App")
    snapshot.assert_not_called()


def test_editor_cannot_replace_translation_pull_requests(monkeypatch):
    http, repo = client(monkeypatch)
    url = "/metadata-translations/org.example.App/rebase?locale=de"
    assert http.post(url, json={"revision": "a" * 40}).status_code == 404
    assert not repo.mock_calls


def test_invalid_xml_characters_return_validation_error(monkeypatch):
    http, _ = client(monkeypatch)
    content = b"<component><id>org.example.App</id><summary>Text</summary></component>"
    document = MetadataDocument(content, "org.example.App", "de")
    monkeypatch.setattr(
        routes,
        "queue_translation",
        lambda repo, app_id, locale, revision, changes, user_id, **kwargs: (
            document.apply(changes)
        ),
    )
    response = http.post(
        "/metadata-translations/org.example.App?locale=de",
        json={
            "revision": "a" * 40,
            "changes": {document.units()[0].id: "Invalid\x00text"},
            "versions": {document.units()[0].id: "v1"},
        },
    )
    assert response.status_code == 422
    assert response.json()["detail"] == "invalid_characters"


def test_invalid_payload_cannot_reach_github(monkeypatch):
    http, repo = client(monkeypatch)
    submit = MagicMock()
    monkeypatch.setattr(routes, "queue_translation", submit)
    url = "/metadata-translations/org.example.App?locale=de"
    assert (
        http.post(url, json={"revision": "master", "changes": {"x": "y"}}).status_code
        == 422
    )
    assert http.post(url, json={"revision": "a" * 40, "changes": {}}).status_code == 422
    assert (
        http.get("/metadata-translations/org.example.App?locale=../de").status_code
        == 422
    )
    submit.assert_not_called()
    repo.create_pull.assert_not_called()

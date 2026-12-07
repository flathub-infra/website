import copy
import datetime
import json
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import models  # noqa: F401 - initialize models before stats/utils
from app.login_info import LoginInformation, LoginState, login_state

APP_LISTS = (
    "top_apps",
    "top_games",
    "top_emulators",
    "top_game_stores",
    "top_game_utilities",
    "popular_apps_by_category",
    "biggest_growth_by_category",
    "newcomers_by_category",
    "most_improved_by_category",
    "hidden_gems",
)


@pytest.mark.parametrize(
    "source", ["none", "winner", "previous", "legacy", "pool_timeout", "missing_day"]
)
def test_snapshot_storage_failure_returns_persisted_report_or_503(monkeypatch, source):
    from sqlalchemy.exc import SQLAlchemyError
    from sqlalchemy.exc import TimeoutError as DatabaseTimeoutError

    from app.routes import year_in_review as route

    report = json.loads(
        (
            Path(__file__).parent
            / "snapshots/year_in_review_smoke__year_in_review__test_year_in_review.json"
        ).read_text()
    )
    monkeypatch.setattr(
        route.stats,
        "_get_country_downloads_for_year",
        MagicMock(side_effect=DatabaseTimeoutError()),
    )
    winner = {
        **report,
        "total_downloads": 123,
        "_snapshot": {"version": 3, "through": "2024-12-31"},
    }

    def load(year, primary=False):
        if source == "legacy":
            return {"year": 2024, "total_downloads": 10}
        if source == "pool_timeout":
            raise DatabaseTimeoutError()
        if source == "previous":
            if primary:
                raise SQLAlchemyError("primary unavailable")
            return {
                **winner,
                "through": "2024-12-18",
                "_snapshot": {"version": 3, "through": "2024-12-18"},
            }
        return (
            {**winner, "through": "2024-12-31"}
            if primary and source in ("winner", "missing_day")
            else None
        )

    monkeypatch.setattr(route.stats, "_load_year_in_review_base", load)
    monkeypatch.setattr(
        route.stats,
        "_build_year_in_review_base",
        AsyncMock(
            return_value=report,
            side_effect=route.stats._IncompleteYearStats
            if source == "missing_day"
            else None,
        ),
    )

    def fail_save(*args):
        raise SQLAlchemyError("write failed")

    monkeypatch.setattr(route.stats, "_save_year_in_review_base", fail_save)
    monkeypatch.setattr(
        route.stats,
        "_add_translations_to_year_in_review",
        AsyncMock(side_effect=lambda data, locale: data.copy()),
    )
    monkeypatch.setattr(
        route,
        "_get_year_in_review_v6_cached",
        route._get_year_in_review_v6_cached.__wrapped__,
    )
    api = FastAPI()
    route.register_to_app(api)
    api.dependency_overrides[login_state] = lambda: LoginInformation(
        state=LoginState.LOGGED_OUT, user=None, method=None
    )
    with TestClient(api) as client:
        response = client.get("/year-in-review/2024")
    if source in ("winner", "previous", "missing_day"):
        assert response.status_code == 200
        assert response.json()["total_downloads"] == 123
        assert (
            response.json()["geographic_stats"]["top_countries"]
            == report["geographic_stats"]["top_countries"]
        )
        assert response.json()["through"] == (
            "2024-12-18" if source == "previous" else "2024-12-31"
        )
    else:
        assert response.status_code == 503
        assert response.headers["retry-after"] == "60"


def test_signed_in_session_lookup_timeout_returns_503(monkeypatch):
    from fastapi import Request
    from sqlalchemy.exc import TimeoutError as DatabaseTimeoutError
    from starlette.middleware.sessions import SessionMiddleware

    from app import login_info
    from app.routes import year_in_review

    api = FastAPI()
    api.add_middleware(SessionMiddleware, secret_key="test")
    year_in_review.register_to_app(api)

    @api.get("/session")
    def session(request: Request):
        request.session["user-id"] = 1

    db = MagicMock()
    db.return_value.__enter__.return_value.session.get.side_effect = (
        DatabaseTimeoutError()
    )
    monkeypatch.setattr(login_info, "get_db", db)
    with TestClient(api) as client:
        client.get("/session")
        response = client.get("/year-in-review/2026")
    assert response.status_code == 503
    assert response.headers["retry-after"] == "60"


def test_cached_moderator_preview_stays_private(monkeypatch):
    from app.routes import year_in_review

    report = json.loads(
        (
            Path(__file__).parent
            / "snapshots/year_in_review_smoke__year_in_review__test_year_in_review.json"
        ).read_text()
    )
    year = report["year"]
    now = datetime.datetime(year, 12, 1, tzinfo=datetime.UTC)
    redis = AsyncMock()
    cached = {}
    redis.get.side_effect = cached.get
    redis.setex.side_effect = lambda key, ttl, value: cached.update({key: value})
    monkeypatch.setattr(
        year_in_review.stats.database, "get_redis", AsyncMock(return_value=redis)
    )
    monkeypatch.setattr(
        year_in_review.stats, "get_year_stats", AsyncMock(return_value=report)
    )
    get_db = MagicMock()
    get_db.return_value.__enter__.return_value.session.merge.return_value.permissions.return_value = {
        "quality-moderation"
    }
    monkeypatch.setattr(year_in_review, "get_db", get_db)
    api = FastAPI()
    year_in_review.register_to_app(api)
    api.dependency_overrides[login_state] = lambda: LoginInformation(
        state=LoginState.LOGGED_IN, user=MagicMock(), method=None
    )
    with patch.object(year_in_review, "datetime") as clock, TestClient(api) as client:
        clock.datetime.now.return_value = now
        assert client.get(f"/year-in-review/{year}").status_code == 200
        redis.setex.assert_awaited_once()
        redis.get.reset_mock()
        api.dependency_overrides[login_state] = lambda: LoginInformation(
            state=LoginState.LOGGED_OUT, user=None, method=None
        )
        assert client.get(f"/year-in-review/{year}").status_code == 422
        redis.get.assert_not_awaited()


@pytest.mark.parametrize("version", [3, 4])
def test_final_archive_serves_original_rankings_without_favorites_or_writes(
    monkeypatch, version
):
    from app.routes import year_in_review as route

    year = 2025
    report = json.loads(
        (
            Path(__file__).parent
            / "snapshots/year_in_review_smoke__year_in_review__test_year_in_review.json"
        ).read_text()
    )
    report.update(
        year=year,
        _snapshot={"version": version, "through": "2025-12-31"},
        geographic_stats=None,
        favorite_standouts=[{"app_id": "old.favorite"}],
        favorite_pairs=[{"shared_accounts": 35}],
    )
    original = copy.deepcopy(report)
    monkeypatch.setattr(
        route.stats, "_load_year_in_review_base", lambda *args, **kwargs: report
    )
    build = AsyncMock(side_effect=AssertionError("published review rebuilt"))
    save = MagicMock(side_effect=AssertionError("published review overwritten"))
    monkeypatch.setattr(route.stats, "_build_year_in_review_base", build)
    monkeypatch.setattr(route.stats, "_save_year_in_review_base", save)
    monkeypatch.setattr(route.stats.database, "get_db", MagicMock())
    monkeypatch.setattr(
        route.stats.utils,
        "utcnow",
        lambda: datetime.datetime(2026, 1, 2, tzinfo=datetime.UTC),
    )
    monkeypatch.setattr(
        route,
        "_get_year_in_review_v6_cached",
        route._get_year_in_review_v6_cached.__wrapped__,
    )
    api = FastAPI()
    route.register_to_app(api)
    api.dependency_overrides[login_state] = lambda: LoginInformation(
        state=LoginState.LOGGED_OUT, user=None, method=None
    )
    with TestClient(api) as client:
        response = client.get("/year-in-review/2025")
    assert response.status_code == 200
    result = response.json()
    assert result["through"] == "2025-12-31"
    for key in ("top_apps", "top_games"):
        assert [(a["app_id"], a["downloads"]) for a in result[key]] == [
            (a["app_id"], a["downloads"]) for a in original[key]
        ]
    assert "favorite_standouts" not in result and "favorite_pairs" not in result
    assert report == original
    build.assert_not_awaited()
    save.assert_not_called()


@pytest.mark.parametrize(
    "metadata",
    [
        pytest.param("removed", id="removed-app"),
        pytest.param("redirected", id="rebased-app"),
        pytest.param("broken-redirect", id="removed-rebase-target"),
        pytest.param("eol-redirect", id="eol-rebase-target"),
        pytest.param("cycle", id="rebase-cycle"),
        pytest.param("eol", id="end-of-life-page"),
        pytest.param(None, id="missing-appstream"),
        pytest.param({}, id="missing-fields"),
        pytest.param({"name": None, "icon": None, "summary": None}, id="null-fields"),
        pytest.param({"name": 42, "icon": [], "summary": {}}, id="invalid-fields"),
        pytest.param({"name": "", "icon": "", "summary": ""}, id="empty-fields"),
        pytest.param({"name": "Übersetzter Name"}, id="translated-name-only"),
        pytest.param(
            {"icon": "https://example.org/icon.png", "summary": "Beschreibung"},
            id="missing-name",
        ),
        pytest.param(
            {
                "name": "Übersetzter Name",
                "icon": "https://example.org/icon.png",
                "summary": "Beschreibung",
            },
            id="complete-translation",
        ),
    ],
)
def test_historical_response_with_missing_metadata(monkeypatch, metadata):
    with patch("meilisearch.Client"):
        from app import stats
        from app.routes import year_in_review

    app_id = "org.example.HistoricalApp"
    base = {
        "_snapshot": {
            "version": 3,
            "through": "2020-12-31",
        },
        "year": 2020,
        "total_downloads": 100,
        "new_apps_count": 1,
        "total_apps": 1,
        "updates_count": 10,
        "total_downloads_change": 50,
        "total_downloads_change_percentage": 100.0,
    }
    for key in APP_LISTS:
        item = {"app_id": app_id}
        if "category" in key:
            item["category"] = "Utility"
        if key in ("biggest_growth_by_category", "most_improved_by_category"):
            item.update(growth=50, growth_percentage=100)
        else:
            item["downloads"] = 100
        base[key] = [item]
    original = copy.deepcopy(base)
    monkeypatch.setattr(stats, "_load_year_in_review_base", lambda year: base)
    monkeypatch.setattr(
        stats,
        "_build_year_in_review_base",
        AsyncMock(side_effect=AssertionError("Finalized snapshots must not rebuild")),
    )

    app = MagicMock(
        app_id=app_id,
        summary={"branch": "stable"},
        is_eol=metadata == "eol",
        eol_branches=None,
    )
    app.get_translated_appstream.return_value = (
        metadata if isinstance(metadata, dict) else None
    )
    db = MagicMock()
    rebase = metadata in ("redirected", "broken-redirect", "eol-redirect", "cycle")
    apps = [] if metadata == "removed" or rebase else [app]
    rebases = []
    if rebase:
        successor = "org.example.Successor"
        intermediate = "org.example.Intermediate"
        rebases = [
            MagicMock(app_id=intermediate, old_app_ids=[app_id]),
            MagicMock(app_id=successor, old_app_ids=[intermediate]),
        ]
        if metadata == "cycle":
            rebases.append(MagicMock(app_id=app_id, old_app_ids=[successor]))
        if metadata in ("redirected", "eol-redirect"):
            target = MagicMock(
                app_id=successor,
                summary=None,
                is_eol=metadata == "eol-redirect",
                eol_branches=None,
            )
            target.get_translated_appstream.return_value = None
            if metadata == "redirected":
                target.summary = {"branch": "stable"}
                target.get_translated_appstream.return_value = {"name": "Successor"}
            apps.append(target)
    db.query.return_value.filter.side_effect = lambda condition: MagicMock(
        all=lambda: [row for row in apps if row.app_id in condition.right.value]
    )
    db.query.return_value.all.return_value = rebases
    get_db = MagicMock()
    get_db.return_value.__enter__.return_value = db
    monkeypatch.setattr(stats.database, "get_db", get_db)
    redis = AsyncMock()
    cached = {}
    redis.get.side_effect = cached.get
    redis.setex.side_effect = lambda key, ttl, value: cached.update({key: value})
    monkeypatch.setattr(stats.database, "get_redis", AsyncMock(return_value=redis))

    api = FastAPI()
    year_in_review.register_to_app(api)
    api.dependency_overrides[login_state] = lambda: LoginInformation(
        state=LoginState.LOGGED_OUT, user=None, method=None
    )
    with TestClient(api) as client:
        response = client.get("/year-in-review/2020", params={"locale": "de"})
        assert response.status_code == 200
        redis.setex.assert_awaited_once()
        monkeypatch.setattr(
            stats, "get_year_stats", AsyncMock(side_effect=AssertionError("Cache miss"))
        )
        assert (
            client.get("/year-in-review/2020", params={"locale": "de"}).json()
            == response.json()
        )

    fields = metadata if isinstance(metadata, dict) else {}
    expected = {
        key: value if isinstance(value := fields.get(key), str) else ""
        for key in ("name", "icon", "summary")
    }
    expected["name"] = expected["name"] or app_id
    assert response.json()["top_chart_limit"] == 10
    assert redis.get.call_args.args[0].startswith(
        "cache:endpoint:_get_year_in_review_v6_cached:"
    )
    assert response.json()["unavailable_app_ids"] == (
        [] if fields or metadata in ("redirected", "eol-redirect", "eol") else [app_id]
    )
    for key in APP_LISTS:
        assert response.json()[key] == [{**original[key][0], **expected}]
    assert base == original  # Locale enrichment must not mutate persisted statistics.
    if metadata != "removed" and not rebase:
        app.get_translated_appstream.assert_called_once_with("de")

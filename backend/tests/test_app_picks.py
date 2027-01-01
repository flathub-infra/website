import os
import sys
from contextlib import contextmanager
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.append(ROOT_DIR)

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import cache
from app.login_info import quality_moderator_only
from app.routes import app_picks


def test_get_app_of_the_day_admin_bypasses_shared_cache_and_replica():
    database_types = []

    @contextmanager
    def fake_get_db(database_type):
        database_types.append(database_type)
        yield object()

    app = FastAPI()
    app.dependency_overrides[quality_moderator_only] = lambda: object()
    app_picks.register_to_app(app)
    app.add_middleware(cache.CacheControlMiddleware)

    with (
        patch("app.routes.app_picks.get_db", side_effect=fake_get_db),
        patch(
            "app.routes.app_picks.models.AppOfTheDay.by_date",
            return_value=SimpleNamespace(app_id="org.example.App"),
        ),
        patch(
            "app.routes.app_picks.models.App.by_appid",
            return_value=SimpleNamespace(excluded_from_app_picks=False),
        ),
        TestClient(app) as client,
    ):
        response = client.get("/app-picks/admin/app-of-the-day/2026-08-27")

    assert response.status_code == 200
    assert response.json() == {
        "app_id": "org.example.App",
        "day": "2026-08-27",
    }
    assert response.headers["Cache-Control"] == "private"
    assert database_types == ["writer"]


@pytest.mark.parametrize("path", ["apps-of-the-week", "admin/apps-of-the-week"])
@pytest.mark.parametrize(
    ("date", "week", "year"),
    [
        ("2025-12-29", 1, 2026),
        ("2026-12-31", 53, 2026),
        ("2027-01-01", 53, 2026),
    ],
)
def test_weekly_picks_use_iso_week_year(path, date, week, year):
    @contextmanager
    def fake_get_db(_database_type):
        yield object()

    def get_weekly_picks(_db, lookup_week, lookup_year):
        if (lookup_week, lookup_year) == (week, year):
            return [SimpleNamespace(app_id="org.example.App", position=1)]
        return []

    app = FastAPI()
    app.dependency_overrides[quality_moderator_only] = lambda: object()
    app_picks.register_to_app(app)

    with (
        patch.object(cache.database, "get_redis", new_callable=AsyncMock) as get_redis,
        patch.object(app_picks, "get_db", side_effect=fake_get_db),
        patch.object(
            app_picks.models.AppsOfTheWeek, "by_week", side_effect=get_weekly_picks
        ),
        patch.object(
            app_picks.models.App,
            "by_appid",
            return_value=SimpleNamespace(excluded_from_app_picks=False),
        ),
        patch.object(app_picks.models.App, "get_fullscreen_app", return_value=False),
        TestClient(app) as client,
    ):
        get_redis.return_value.get.return_value = None
        response = client.get(f"/app-picks/{path}/{date}")

    assert response.status_code == 200
    assert response.json() == {
        "apps": [{"app_id": "org.example.App", "position": 1, "isFullscreen": False}]
    }

from contextlib import contextmanager
from types import SimpleNamespace

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session

from app.cache import CacheControlMiddleware
from app.login_info import LoginInformation, LoginState, login_state
from app.moderation import review

APP_ID = "org.example.App"
PATH = f"/moderation/apps/{APP_ID}/app-pick-exclusion"


@pytest.fixture
def exclusion_api(monkeypatch):
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False})
    with engine.connect() as connection:
        connection.execute(
            text(
                "CREATE TABLE apps (app_id TEXT PRIMARY KEY, "
                "excluded_from_app_picks BOOLEAN NOT NULL DEFAULT FALSE)"
            )
        )
        connection.execute(
            text("INSERT INTO apps (app_id) VALUES (:app_id)"), {"app_id": APP_ID}
        )
        connection.commit()

        @contextmanager
        def get_writer(db_type):
            assert db_type == "writer"
            with Session(connection) as session:
                yield SimpleNamespace(session=session)
                session.commit()

        @contextmanager
        def get_replica(db_type):
            assert db_type == "replica"
            yield SimpleNamespace(session=SimpleNamespace(merge=lambda user: user))

        monkeypatch.setattr(review, "get_db", get_writer)
        monkeypatch.setattr("app.login_info.get_db", get_replica)

        app = FastAPI()
        app.include_router(review.router)
        app.add_middleware(CacheControlMiddleware)

        def login(permissions):
            app.dependency_overrides[login_state] = lambda: LoginInformation(
                LoginState.LOGGED_OUT if permissions is None else LoginState.LOGGED_IN,
                None
                if permissions is None
                else SimpleNamespace(permissions=lambda: permissions),
                None,
            )

        login(["moderation"])
        with TestClient(app) as client:
            yield client, login


def test_moderator_can_set_and_clear_app_pick_exclusion(exclusion_api):
    client, _ = exclusion_api

    response = client.get(PATH)
    assert response.status_code == 200
    assert "no-store" in response.headers["Cache-Control"]
    assert response.json() == {"excluded_from_app_picks": False}

    for excluded in (True, True, False):
        body = {"excluded_from_app_picks": excluded}
        response = client.put(PATH, json=body)
        assert response.status_code == 200
        assert response.json() == body
        assert client.get(PATH).json() == body


@pytest.mark.parametrize(
    ("permissions", "status"),
    [(None, 401), ([], 403), (["quality-moderation"], 403)],
)
def test_app_pick_exclusion_requires_moderation(exclusion_api, permissions, status):
    client, login = exclusion_api
    login(permissions)

    assert client.get(PATH).status_code == status
    assert (
        client.put(PATH, json={"excluded_from_app_picks": True}).status_code == status
    )


def test_app_pick_exclusion_rejects_unknown_apps(exclusion_api):
    client, _ = exclusion_api
    path = PATH.replace(APP_ID, "org.example.Missing")

    for response in (
        client.get(path),
        client.put(path, json={"excluded_from_app_picks": True}),
    ):
        assert response.status_code == 404
        assert response.json() == {"detail": "App not found"}

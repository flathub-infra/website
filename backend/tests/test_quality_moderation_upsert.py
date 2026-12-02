import datetime
import os
import sys
from contextlib import contextmanager
from types import SimpleNamespace
from uuid import uuid4

import pytest
from fastapi import HTTPException

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.append(ROOT_DIR)

from app import models
from app.db_session import DBSession
from app.routes import quality_moderation


@pytest.fixture
def quality_db(monkeypatch):
    url = os.getenv("TEST_DATABASE_URL")
    if not url:
        pytest.skip("TEST_DATABASE_URL is not configured")

    from sqlalchemy import create_engine, text
    from sqlalchemy.orm import Session

    schema = f"quality_{uuid4().hex}"
    admin = create_engine(url)
    with admin.begin() as connection:
        connection.execute(text(f'CREATE SCHEMA "{schema}"'))
    engine = create_engine(url, connect_args={"options": f"-c search_path={schema}"})
    try:
        models.Base.metadata.create_all(
            engine,
            tables=[
                models.FlathubUser.__table__,
                models.GuidelineCategory.__table__,
                models.Guideline.__table__,
                models.QualityModeration.__table__,
            ],
        )

        @contextmanager
        def writer(_db_type="writer"):
            with Session(engine, expire_on_commit=False) as session:
                yield DBSession(session)
                session.commit()

        with writer() as db:
            db.session.add(models.GuidelineCategory(id="general", order=1))
            db.session.add(models.FlathubUser(id=7, display_name="Moderator"))
            for guideline_id, read_only in (("manual", False), ("automatic", True)):
                db.session.add(
                    models.Guideline(
                        id=guideline_id,
                        url="https://example.org",
                        needed_to_pass_since=datetime.date(2024, 1, 1),
                        read_only=read_only,
                        order=1,
                        guideline_category_id="general",
                    )
                )
        yield writer
    finally:
        engine.dispose()
        with admin.begin() as connection:
            connection.execute(text(f'DROP SCHEMA "{schema}" CASCADE'))
        admin.dispose()


def _passed(db, guideline_id):
    return (
        db.session.query(models.QualityModeration.passed)
        .filter_by(app_id="org.example.App", guideline_id=guideline_id)
        .scalar()
    )


def test_automated_upsert_keeps_moderator_verdict(quality_db):
    with quality_db() as db:
        models.QualityModeration.upsert(db, "org.example.App", "manual", True, 7)
        models.QualityModeration.upsert(db, "org.example.App", "manual", False, None)
        assert _passed(db, "manual") is True
        models.QualityModeration.upsert(db, "org.example.App", "manual", False, 7)
        assert _passed(db, "manual") is False


def test_automated_upsert_updates_automated_verdict(quality_db):
    with quality_db() as db:
        models.QualityModeration.upsert(db, "org.example.App", "automatic", True, None)
        models.QualityModeration.upsert(db, "org.example.App", "automatic", False, None)
        assert _passed(db, "automatic") is False


def test_moderator_cannot_write_read_only_guideline(quality_db, monkeypatch):
    monkeypatch.setattr(quality_moderation, "get_db", lambda _db_type: quality_db())
    monkeypatch.setattr(models.App, "by_appid", lambda _db, _app_id: None)
    body = quality_moderation.UpsertQualityModeration(
        guideline_id="automatic", passed=True
    )
    moderator = SimpleNamespace(user=SimpleNamespace(id=7))

    with pytest.raises(HTTPException) as exc:
        quality_moderation.set_quality_moderation_for_app(
            body, "org.example.App", moderator=moderator
        )

    assert exc.value.status_code == 409

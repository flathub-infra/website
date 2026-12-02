import datetime
from dataclasses import dataclass
from typing import Literal, cast, overload

from fastapi import APIRouter, FastAPI, HTTPException, Path
from pydantic import BaseModel, Field

from .. import cache, models
from ..database import get_db, get_json_key
from ..login_info import QualityModeratorDep, QualityModeratorOrAppAuthorDep
from ..models import (
    App,
    AppPickRecommendationsResponse,
    FlathubUser,
    QualityModeration,
    QualityModerationDashboardResponse,
    QualityModerationRequest,
    QualityModerationStatus,
    SimpleQualityModerationResponse,
)

router = APIRouter(prefix="/quality-moderation")


@dataclass
class Guideline:
    id: str
    url: str
    needed_to_pass_since: datetime.date
    category: str
    read_only: bool = False


class UpsertQualityModeration(BaseModel):
    guideline_id: str
    passed: bool


def register_to_app(app: FastAPI):
    app.include_router(router)


class QualityModerationType(BaseModel):
    guideline_id: str
    guideline: Guideline
    app_id: str
    passed: bool | None
    comment: str | None
    needed_to_pass_since: datetime.date


class QualityModerationModeratorType(QualityModerationType):
    updated_at: datetime.datetime | None
    updated_by: str | None


class QualityModerationResponse[G: QualityModerationType = QualityModerationType](
    BaseModel
):
    guidelines: list[G]
    is_fullscreen_app: bool
    review_requested_at: datetime.datetime | None = None
    metadata_changed_at: dict[str, datetime.datetime] = Field(default_factory=dict)


class QualityModerationModeratorResponse(
    QualityModerationResponse[QualityModerationModeratorType]
):
    pass


@overload
def _get_quality_moderation_response(
    db, app_id: str, include_attribution: Literal[True]
) -> QualityModerationModeratorResponse: ...


@overload
def _get_quality_moderation_response(
    db, app_id: str, include_attribution: Literal[False]
) -> QualityModerationResponse: ...


def _get_quality_moderation_response(
    db, app_id: str, include_attribution: bool
) -> QualityModerationResponse | QualityModerationModeratorResponse:
    rows = QualityModeration.by_appid(db, app_id)
    editor_ids = {
        moderation.updated_by
        for _, moderation, _ in rows
        if moderation is not None and moderation.updated_by is not None
    }
    editor_names = (
        dict(
            db.session.query(FlathubUser.id, FlathubUser.display_name)
            .filter(FlathubUser.id.in_(editor_ids))
            .all()
        )
        if editor_ids and include_attribution
        else {}
    )

    moderator_guidelines: list[QualityModerationModeratorType] = []
    public_guidelines: list[QualityModerationType] = []
    for guideline, moderation, _ in rows:
        guideline_data = {
            "guideline_id": guideline.id,
            "app_id": app_id,
            "passed": moderation.passed if moderation else None,
            "comment": moderation.comment if moderation else None,
            "guideline": Guideline(
                id=guideline.id,
                url=guideline.url,
                needed_to_pass_since=guideline.needed_to_pass_since,
                read_only=guideline.read_only,
                category=guideline.guideline_category_id,
            ),
            "needed_to_pass_since": guideline.needed_to_pass_since,
        }
        if include_attribution:
            moderator_guidelines.append(
                QualityModerationModeratorType(
                    **guideline_data,
                    updated_at=moderation.updated_at if moderation else None,
                    updated_by=(
                        editor_names.get(moderation.updated_by)
                        if moderation and moderation.updated_by is not None
                        else None
                    ),
                )
            )
        else:
            public_guidelines.append(QualityModerationType(**guideline_data))

    review_request = QualityModerationRequest.by_appid(db, app_id)
    is_fullscreen_app = App.get_fullscreen_app(db, app_id)
    review_requested_at = review_request.created_at if review_request else None
    app = App.by_appid(db, app_id)
    metadata_changed_at = (app.quality_metadata_updated_at if app else None) or {}
    if include_attribution:
        return QualityModerationModeratorResponse(
            guidelines=moderator_guidelines,
            is_fullscreen_app=is_fullscreen_app,
            review_requested_at=review_requested_at,
            metadata_changed_at=metadata_changed_at,
        )
    return QualityModerationResponse(
        guidelines=public_guidelines,
        is_fullscreen_app=is_fullscreen_app,
        review_requested_at=review_requested_at,
        metadata_changed_at=metadata_changed_at,
    )


class FailedByGuideline(BaseModel):
    guideline_id: str
    not_passed: int


class GuidelineStatsByCategory(BaseModel):
    category: str
    passed: int
    not_passed: int
    unrated: int


@router.get(
    "/status",
    tags=["quality-moderation"],
    responses={
        200: {"model": QualityModerationDashboardResponse},
        400: {"description": "Invalid pagination parameters"},
        401: {"description": "Unauthorized"},
        403: {"description": "Forbidden - quality moderator required"},
        422: {"description": "Validation error"},
        500: {"description": "Internal server error"},
    },
)
@cache.private
def get_quality_moderation_status(
    page: int = 1,
    page_size: int = 25,
    filter: Literal["all", "passing", "todo"] = "all",
    *,
    _moderator: QualityModeratorDep,
) -> QualityModerationDashboardResponse:
    if page < 1:
        raise HTTPException(
            status_code=400,
        )

    with get_db("replica") as db:
        all_quality_apps = App.status_summarized(db, page, page_size, filter)

    for app in all_quality_apps.apps:
        app.appstream = get_json_key(f"apps:{app.id}")

    return all_quality_apps


@router.get(
    "/passing-apps",
    tags=["quality-moderation"],
    responses={
        200: {"model": SimpleQualityModerationResponse},
        400: {"description": "Invalid pagination parameters"},
        422: {"description": "Validation error"},
        500: {"description": "Internal server error"},
    },
)
@cache.private
def get_passing_quality_apps(
    page: int = 1,
    page_size: int = 25,
) -> SimpleQualityModerationResponse:
    if page < 1:
        raise HTTPException(
            status_code=400,
        )

    with get_db("replica") as db:
        passing_quality_apps = App.status_summarized(db, page, page_size, "passing")

    return SimpleQualityModerationResponse(
        apps=[app.id for app in passing_quality_apps.apps],
        pagination=passing_quality_apps.pagination,
    )


@router.get(
    "/app-pick-recommendations",
    tags=["quality-moderation"],
    responses={
        200: {"description": "App pick recommendations"},
        401: {"description": "Unauthorized"},
        403: {"description": "Forbidden - quality moderator required"},
        422: {"description": "Validation error"},
        500: {"description": "Internal server error"},
    },
)
@cache.private
def get_app_pick_recommendations(
    recommendation_date: datetime.date | None = None,
    *,
    _moderator: QualityModeratorDep,
) -> AppPickRecommendationsResponse:
    if recommendation_date is None:
        recommendation_date = datetime.datetime.now(datetime.UTC).date()
    with get_db("replica") as db:
        return App.app_pick_recommendations(db, recommendation_date)


@router.get(
    "/failed-by-guideline",
    tags=["quality-moderation"],
    responses={
        200: {"description": "Apps grouped by failed guidelines"},
        401: {"description": "Unauthorized"},
        403: {"description": "Forbidden - quality moderator required"},
        500: {"description": "Internal server error"},
    },
)
@cache.private
def get_quality_moderation_stats(
    _moderator: QualityModeratorDep,
) -> list[FailedByGuideline]:
    with get_db("replica") as db:
        return cast("list[FailedByGuideline]", QualityModeration.group_by_guideline(db))


@router.get(
    "/stats-by-category",
    tags=["quality-moderation"],
    responses={
        200: {"description": "Quality moderation statistics grouped by category"},
        401: {"description": "Unauthorized"},
        403: {"description": "Forbidden - quality moderator required"},
        500: {"description": "Internal server error"},
    },
)
@cache.private
def get_quality_moderation_stats_by_category(
    _moderator: QualityModeratorDep,
) -> list[GuidelineStatsByCategory]:
    with get_db("replica") as db:
        return cast(
            "list[GuidelineStatsByCategory]", QualityModeration.group_by_category(db)
        )


@router.get(
    "/{app_id}",
    tags=["quality-moderation"],
    responses={
        200: {"description": "Quality moderation details for app"},
        404: {"description": "App not found"},
        422: {"description": "Validation error"},
        500: {"description": "Internal server error"},
    },
)
@cache.private
def get_quality_moderation_for_app(
    app_id: str = Path(
        min_length=6,
        max_length=255,
        pattern=r"^[A-Za-z_][\w\-\.]+$",
        examples=["org.gnome.Glade"],
    ),
) -> QualityModerationResponse:
    with get_db("replica") as db:
        app = App.by_appid(db, app_id)
        if app and app.excluded_from_app_picks:
            raise HTTPException(status_code=404, detail="App excluded from app picks")
        return _get_quality_moderation_response(db, app_id, include_attribution=False)


@router.get(
    "/{app_id}/moderator",
    tags=["quality-moderation"],
    responses={
        200: {"description": "Quality moderation details including edit attribution"},
        401: {"description": "Unauthorized"},
        403: {"description": "Forbidden - quality moderator required"},
        404: {"description": "App not found"},
        422: {"description": "Validation error"},
        500: {"description": "Internal server error"},
    },
)
@cache.no_store
def get_quality_moderation_for_app_as_moderator(
    app_id: str = Path(
        min_length=6,
        max_length=255,
        pattern=r"^[A-Za-z_][\w\-\.]+$",
        examples=["org.gnome.Glade"],
    ),
    *,
    _moderator: QualityModeratorDep,
) -> QualityModerationModeratorResponse:
    with get_db("replica") as db:
        app = App.by_appid(db, app_id)
        if app and app.excluded_from_app_picks:
            raise HTTPException(status_code=404, detail="App excluded from app picks")
        return _get_quality_moderation_response(db, app_id, include_attribution=True)


@router.post(
    "/{app_id}",
    tags=["quality-moderation"],
    responses={
        200: {"description": "Quality moderation updated successfully"},
        401: {"description": "Unauthorized"},
        403: {"description": "Forbidden - quality moderator required"},
        404: {"description": "App not found"},
        409: {"description": "Guideline is read-only"},
        422: {"description": "Validation error"},
        500: {"description": "Internal server error"},
    },
)
def set_quality_moderation_for_app(
    body: UpsertQualityModeration,
    app_id: str = Path(
        min_length=6,
        max_length=255,
        pattern=r"^[A-Za-z_][\w\-\.]+$",
        examples=["org.gnome.Glade"],
    ),
    *,
    moderator: QualityModeratorDep,
) -> QualityModerationModeratorResponse:
    with get_db("writer") as db:
        app = App.by_appid(db, app_id)
        guideline = db.session.get(models.Guideline, body.guideline_id)
        if guideline and guideline.read_only:
            raise HTTPException(status_code=409, detail="Guideline is read-only")
        if app and app.excluded_from_app_picks:
            raise HTTPException(status_code=404, detail="App excluded from app picks")
        QualityModeration.upsert(
            db, app_id, body.guideline_id, body.passed, moderator.user.id
        )

        result = _get_quality_moderation_response(db, app_id, include_attribution=True)
    return result


@router.get(
    "/{app_id}/status",
    tags=["quality-moderation"],
    responses={
        200: {"description": "App quality moderation status"},
        401: {"description": "Unauthorized"},
        403: {"description": "Forbidden - quality moderator required"},
        404: {"description": "App not found"},
        422: {"description": "Validation error"},
        500: {"description": "Internal server error"},
    },
)
@cache.no_store
def get_quality_moderation_status_for_app(
    app_id: str = Path(
        min_length=6,
        max_length=255,
        pattern=r"^[A-Za-z_][\w\-\.]+$",
        examples=["org.gnome.Glade"],
    ),
    *,
    _moderator: QualityModeratorOrAppAuthorDep,
) -> QualityModerationStatus:
    with get_db("replica") as db:
        app = App.by_appid(db, app_id)
        if app and app.excluded_from_app_picks:
            raise HTTPException(status_code=404, detail="App excluded from app picks")
        app_quality_status = QualityModeration.by_appid_summarized(db, app_id)

    return app_quality_status


@router.post(
    "/{app_id}/request-review",
    tags=["quality-moderation"],
    responses={
        200: {"description": "Review requested successfully"},
        401: {"description": "Unauthorized"},
        403: {"description": "Forbidden - not app developer"},
        404: {"description": "App not found"},
        422: {"description": "Validation error"},
        500: {"description": "Internal server error"},
    },
)
def request_review_for_app(
    app_id: str = Path(
        min_length=6,
        max_length=255,
        pattern=r"^[A-Za-z_][\w\-\.]+$",
        examples=["org.gnome.Glade"],
    ),
    *,
    moderator: QualityModeratorOrAppAuthorDep,
):
    with get_db("writer") as db:
        app = App.by_appid(db, app_id)
        if app and app.excluded_from_app_picks:
            raise HTTPException(status_code=404, detail="App excluded from app picks")
        QualityModerationRequest.create(db, app_id, moderator.user.id)
        return QualityModeration.by_appid_summarized(db, app_id)


@router.delete(
    "/{app_id}/request-review",
    tags=["quality-moderation"],
    responses={
        204: {"description": "Review request cancelled successfully"},
        401: {"description": "Unauthorized"},
        403: {"description": "Forbidden - not app developer"},
        404: {"description": "App not found"},
        422: {"description": "Validation error"},
        500: {"description": "Internal server error"},
    },
)
def delete_review_request_for_app(
    app_id: str = Path(
        min_length=6,
        max_length=255,
        pattern=r"^[A-Za-z_][\w\-\.]+$",
        examples=["org.gnome.Glade"],
    ),
    *,
    _moderator: QualityModeratorDep,
) -> QualityModerationModeratorResponse:
    with get_db("writer") as db:
        app = App.by_appid(db, app_id)
        if app and app.excluded_from_app_picks:
            raise HTTPException(status_code=404, detail="App excluded from app picks")
        QualityModerationRequest.delete(db, app_id)

        result = _get_quality_moderation_response(db, app_id, include_attribution=True)
    return result


@router.post(
    "/{app_id}/fullscreen",
    tags=["quality-moderation"],
    responses={
        200: {"description": "Fullscreen setting updated successfully"},
        401: {"description": "Unauthorized"},
        403: {"description": "Forbidden - quality moderator required"},
        404: {"description": "App not found"},
        422: {"description": "Validation error"},
        500: {"description": "Internal server error"},
    },
)
def set_fullscreen_app(
    is_fullscreen_app: bool,
    app_id: str = Path(
        min_length=6,
        max_length=255,
        pattern=r"^[A-Za-z_][\w\-\.]+$",
        examples=["org.gnome.Glade"],
    ),
    *,
    moderator: QualityModeratorDep,
) -> QualityModerationModeratorResponse:
    with get_db("writer") as db:
        app = App.by_appid(db, app_id)
        if app and app.excluded_from_app_picks:
            raise HTTPException(status_code=404, detail="App excluded from app picks")
        App.set_fullscreen_app(db, app_id, is_fullscreen_app)

        result = _get_quality_moderation_response(db, app_id, include_attribution=True)
    return result

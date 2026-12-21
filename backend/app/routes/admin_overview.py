from fastapi import APIRouter, FastAPI
from pydantic import BaseModel

from .. import cache, models, unattended_prs, utils
from ..database import get_db
from ..login_info import ModeratorDep
from ..moderation.permission_reviews import (
    PermissionReviewSummary,
    review_page,
    review_query,
)
from ..moderation.review import ModerationAppsResponse, get_moderation_apps

router = APIRouter(prefix="/admin/overview", tags=["admin-overview"])

LISTED = 5


class PermissionReviewPage(BaseModel):
    items: list[PermissionReviewSummary]
    total: int


class UnattendedPullRequests(BaseModel):
    items: list[unattended_prs.UnattendedPullRequestItem]
    total: int


class AdminOverview(BaseModel):
    moderation: ModerationAppsResponse
    pending_reviews: PermissionReviewPage
    unattended_pull_requests: UnattendedPullRequests


@router.get("")
@cache.private
def get_admin_overview(moderator: ModeratorDep) -> AdminOverview:
    moderation = get_moderation_apps(limit=LISTED, _moderator=moderator)
    with get_db("replica") as db:
        unattended = unattended_prs.list_unattended(db, utils.utcnow())
        return AdminOverview(
            moderation=moderation,
            pending_reviews=review_page(
                db.session,
                review_query("pending"),
                models.PermissionAssessmentObservation.id,
                LISTED,
            ),
            unattended_pull_requests=UnattendedPullRequests(
                items=unattended[:LISTED], total=len(unattended)
            ),
        )


def register_to_app(app: FastAPI):
    app.include_router(router)

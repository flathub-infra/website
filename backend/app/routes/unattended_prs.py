from fastapi import APIRouter, FastAPI

from .. import cache, utils
from ..database import get_db
from ..login_info import ModeratorDep
from ..unattended_prs import UnattendedPullRequestItem, list_unattended

router = APIRouter(
    prefix="/admin/unattended-pull-requests", tags=["unattended-pull-requests"]
)


def register_to_app(app: FastAPI):
    app.include_router(router)


@router.get("")
@cache.private
def get_unattended_pull_requests(
    moderator: ModeratorDep,
) -> list[UnattendedPullRequestItem]:
    with get_db("replica") as db:
        return list_unattended(db, utils.utcnow())

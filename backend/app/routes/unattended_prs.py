import asyncio

from fastapi import APIRouter, FastAPI, HTTPException
from github import Github
from sqlalchemy import update

from .. import cache, config, models, utils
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


@router.post("/{repo}/{number}/dismiss", status_code=204)
def dismiss_unattended_pull_request(
    repo: str, number: int, moderator: ModeratorDep
) -> None:
    Model = models.UnattendedPullRequest
    with get_db("writer") as db:
        dismissed = db.session.scalar(
            update(Model)
            .where(Model.repo == repo, Model.number == number)
            .values(last_human_activity_at=utils.utcnow())
            .returning(Model.number)
        )
        if dismissed is None:
            raise HTTPException(status_code=404, detail="Pull request not found")


def _search_inactive_repository_issues() -> dict[str, int]:
    issues = Github(config.settings.github_bot_token).search_issues(
        'org:flathub label:"inactive repo" author:flathubbot is:issue is:open'
    )
    return {issue.repository_url.rsplit("/", 1)[1]: issue.number for issue in issues}


@cache.cached(ttl=3600)
async def inactive_repository_issues() -> dict[str, int]:
    return await asyncio.to_thread(_search_inactive_repository_issues)


@router.get("/inactive-issues")
@cache.private
async def get_inactive_repository_issues(moderator: ModeratorDep) -> dict[str, int]:
    return await inactive_repository_issues()

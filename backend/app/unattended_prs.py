from datetime import UTC, datetime, timedelta
from typing import Any

from pydantic import BaseModel
from sqlalchemy import or_, select, update
from sqlalchemy.dialects.postgresql import insert

from . import models, utils

PING_AFTER = timedelta(days=5)
SURFACE_AFTER = timedelta(days=10)
BOT_LOGINS = {"flathubbot"}
IGNORED_BASE = "beta"
ATTENTION_EVENTS = {
    "issue_comment": ("created", "comment"),
    "pull_request_review": ("submitted", "review"),
    "pull_request_review_comment": ("created", "comment"),
}
EVENTS = {"pull_request", *ATTENTION_EVENTS}

Model = models.UnattendedPullRequest


class UnattendedPullRequestItem(BaseModel):
    repo: str
    number: int
    title: str
    author: str
    author_is_bot: bool
    opened_at: datetime
    ping_sent_at: datetime | None


def is_bot(login: str, user_type: str) -> bool:
    return user_type == "Bot" or login in BOT_LOGINS


def _update(db, repo: str, number: int, *conditions, **values) -> None:
    db.session.execute(
        update(Model)
        .where(Model.repo == repo, Model.number == number, *conditions)
        .values(**values)
    )


def record_event(
    db, event: str, payload: dict[str, Any], now: datetime
) -> tuple[str, int, str] | None:
    repo = payload["repository"]["name"]
    if not utils.is_valid_app_id(repo):
        return None
    action = payload["action"]

    if event == "pull_request":
        pr = payload["pull_request"]
        number = pr["number"]
        if pr["base"]["ref"] == IGNORED_BASE:
            _update(db, repo, number, closed_at=now)
            return None
        retargeted = (
            action == "edited"
            and payload["changes"].get("base", {}).get("ref", {}).get("from")
            == IGNORED_BASE
        )
        if action in {"opened", "ready_for_review"} or retargeted:
            if pr["draft"]:
                return None
            author_is_bot = is_bot(pr["user"]["login"], pr["user"]["type"])
            if not author_is_bot and pr["author_association"] in {
                "OWNER",
                "COLLABORATOR",
            }:
                return
            statement = insert(Model).values(
                repo=repo,
                number=number,
                title=pr["title"],
                author=pr["user"]["login"],
                author_is_bot=author_is_bot,
                head_sha=pr["head"]["sha"],
                opened_at=datetime.fromisoformat(pr["created_at"])
                .astimezone(UTC)
                .replace(tzinfo=None)
                if action == "opened"
                else now,
            )
            if action == "opened":
                statement = statement.on_conflict_do_nothing()
            else:
                statement = statement.on_conflict_do_update(
                    index_elements=[Model.repo, Model.number],
                    set_={"closed_at": None, "opened_at": now},
                )
            db.session.execute(statement)
        elif action in {"converted_to_draft", "closed"}:
            _update(db, repo, number, closed_at=now)
        elif action == "reopened":
            _update(db, repo, number, closed_at=now if pr["draft"] else None)
        elif action == "synchronize":
            _update(db, repo, number, head_sha=pr["head"]["sha"], ci_passed=False)
        elif action == "edited":
            _update(db, repo, number, title=pr["title"])
        return None

    expected_action, key = ATTENTION_EVENTS[event]
    if action != expected_action:
        return None
    if event == "issue_comment":
        if "pull_request" not in payload["issue"]:
            return None
        number = payload["issue"]["number"]
    else:
        number = payload["pull_request"]["number"]
    response = payload[key]
    if event == "issue_comment" and response["body"].lstrip().lower().startswith(
        "bot,"
    ):
        return None
    login = response["user"]["login"]
    if is_bot(login, response["user"]["type"]) or response[
        "author_association"
    ] not in {"OWNER", "MEMBER", "COLLABORATOR"}:
        return None
    pending = db.session.scalar(
        select(Model.number).where(
            Model.repo == repo,
            Model.number == number,
            Model.author != login,
            Model.last_human_activity_at.is_(None),
        )
    )
    return None if pending is None else (repo, number, login)


def writers(gh_repo, reviewers: set[str]) -> set[str]:
    return {
        user.login
        for user in gh_repo.get_collaborators(affiliation="all")
        if user.permissions.push
        and not user.permissions.admin
        and not is_bot(user.login, user.type)
        and user.login not in reviewers
    }


def has_write_access(gh_repo, login: str) -> bool:
    return gh_repo.get_collaborator_permission(login) in {"admin", "write"}


def waiting(older_than: datetime):
    return (
        Model.closed_at.is_(None),
        Model.last_human_activity_at.is_(None),
        Model.opened_at <= older_than,
    )


def list_unattended(db, now: datetime) -> list[UnattendedPullRequestItem]:
    rows = db.session.scalars(
        select(Model)
        .where(
            *waiting(now - SURFACE_AFTER), or_(~Model.author_is_bot, Model.ci_passed)
        )
        .order_by(Model.opened_at, Model.repo, Model.number)
    )
    return [
        UnattendedPullRequestItem.model_validate(row, from_attributes=True)
        for row in rows
    ]

import logging

import dramatiq
from github import Github, GithubException
from sqlalchemy import and_, or_, select

from .. import config, cron, models, utils
from ..database import get_db
from ..unattended_prs import (
    IGNORED_BASE,
    PING_AFTER,
    has_write_access,
    waiting,
    writers,
)

logger = logging.getLogger(__name__)

Model = models.UnattendedPullRequest


@cron.cron("40 4 * * *")
@dramatiq.actor
def ping_unattended_prs():
    now = utils.utcnow()
    due = (
        *waiting(now - PING_AFTER),
        or_(
            Model.ping_sent_at.is_(None),
            and_(Model.author_is_bot, ~Model.ci_passed),
        ),
    )
    with get_db("writer") as db:
        keys = db.session.execute(select(Model.repo, Model.number).where(*due)).all()
    if not keys:
        return

    github = Github(config.settings.github_bot_token)
    reviewers = {
        member.login
        for member in github.get_organization("flathub")
        .get_team_by_slug("reviewers")
        .get_members()
    }
    for repo, number in keys:
        with get_db("writer") as db:
            pr = db.session.scalars(
                select(Model)
                .where(Model.repo == repo, Model.number == number, *due)
                .with_for_update(skip_locked=True)
            ).first()
            if pr is None:
                continue
            try:
                _ping(db, github, pr, now, reviewers)
            except GithubException:
                logger.exception("Failed to ping flathub/%s#%s", repo, number)


def _ping(
    db, github: Github, pr: models.UnattendedPullRequest, now, reviewers: set[str]
) -> None:
    gh_repo = github.get_repo(f"flathub/{pr.repo}", lazy=True)
    pull = gh_repo.get_pull(pr.number)
    if pull.draft or pull.base.ref == IGNORED_BASE:
        pr.closed_at = now
        return
    if pr.author_is_bot:
        if gh_repo.get_commit(pr.head_sha).get_combined_status().state != "success":
            return
        pr.ci_passed = True
        if pr.ping_sent_at is not None:
            return
    elif pr.author in reviewers or has_write_access(gh_repo, pr.author):
        db.session.delete(pr)
        return

    mentions = sorted(
        f"@{login}" for login in writers(gh_repo, reviewers) - {pr.author}
    )
    if not mentions:
        return

    days = (now - pr.opened_at).days
    body = (
        f"{' '.join(mentions)} this pull request has had no response for "
        f"{days} days. Please take a look."
    )
    gh_repo.get_issue(pr.number).create_comment(body)
    pr.ping_sent_at = now

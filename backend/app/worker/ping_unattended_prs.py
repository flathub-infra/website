import logging

import dramatiq
from github import Github, GithubException
from sqlalchemy import and_, or_, select

from .. import config, cron, models, utils
from ..database import get_db
from ..unattended_prs import PING_AFTER, direct_writers, waiting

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

    github = Github(config.settings.github_bot_token)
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
                _ping(db, github, pr, now)
            except GithubException:
                logger.exception("Failed to ping flathub/%s#%s", repo, number)


def _ping(db, github: Github, pr: models.UnattendedPullRequest, now) -> None:
    gh_repo = github.get_repo(f"flathub/{pr.repo}", lazy=True)
    if pr.author_is_bot:
        if gh_repo.get_commit(pr.head_sha).get_combined_status().state != "success":
            return
        pr.ci_passed = True
        if pr.ping_sent_at is not None:
            return
    elif gh_repo.get_collaborator_permission(pr.author) in {"admin", "write"}:
        db.session.delete(pr)
        return

    mentions = sorted(f"@{login}" for login in direct_writers(gh_repo) - {pr.author})
    if not mentions:
        return

    days = (now - pr.opened_at).days
    body = (
        f"{' '.join(mentions)} this pull request has had no response for "
        f"{days} days. Please take a look."
    )
    if config.settings.unattended_pr_ping_dry_run:
        logger.info("Dry run, not pinging flathub/%s#%s: %s", pr.repo, pr.number, body)
    else:
        gh_repo.get_issue(pr.number).create_comment(body)
    pr.ping_sent_at = now

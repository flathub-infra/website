import dramatiq
from github import Github
from sqlalchemy import update

from .. import config, models, utils
from ..database import get_db
from ..unattended_prs import has_write_access

Model = models.UnattendedPullRequest


@dramatiq.actor(max_retries=3, min_backoff=60000, max_backoff=60000)
def check_unattended_pr_response(repo: str, number: int, login: str):
    github = Github(config.settings.github_bot_token)
    reviewers = (
        github.get_organization("flathub").get_team_by_slug("reviewers").get_members()
    )
    if not any(member.login == login for member in reviewers) and not has_write_access(
        github.get_repo(f"flathub/{repo}", lazy=True), login
    ):
        return

    with get_db("writer") as db:
        db.session.execute(
            update(Model)
            .where(Model.repo == repo, Model.number == number)
            .values(last_human_activity_at=utils.utcnow())
        )

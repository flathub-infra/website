import logging

import dramatiq
from github import Github
from sqlalchemy import delete, func, select

from .. import audit_log, config, models
from ..database import get_db

logger = logging.getLogger(__name__)


@dramatiq.actor(max_retries=3, min_backoff=60000, max_backoff=60000)
def sync_moderators(dry_run: bool = False):
    with get_db("writer") as db:
        db.session.execute(
            select(func.pg_advisory_xact_lock(func.hashtext("sync_moderators")))
        )
        team = (
            Github(config.settings.github_bot_token)
            .get_organization("flathub")
            .get_team_by_slug("reviewers")
        )
        member_ids = [member.id for member in team.get_members()]

        role = models.Role.by_name(db, models.RoleName.MODERATOR)
        if role is None:
            raise ValueError(f"Role {models.RoleName.MODERATOR} not found")
        moderators = {user.id for user in role.flathubusers if not user.deleted}
        members = set(
            db.session.scalars(
                select(models.FlathubUser.id)
                .join(
                    models.GithubAccount,
                    models.GithubAccount.user == models.FlathubUser.id,
                )
                .where(
                    ~models.FlathubUser.deleted,
                    models.GithubAccount.github_userid.in_(member_ids),
                )
            )
        )
        granted = sorted(members - moderators)
        revoked = sorted(moderators - members)

        logger.info(
            "Moderator sync (dry_run=%s): granting %s, revoking %s",
            dry_run,
            granted,
            revoked,
        )
        if dry_run:
            return

        db.session.add_all(
            models.flathubuser_role(flathubuser_id=user_id, role_id=role.id)
            for user_id in granted
        )
        db.session.execute(
            delete(models.flathubuser_role).where(
                models.flathubuser_role.role_id == role.id,
                models.flathubuser_role.flathubuser_id.in_(revoked),
            )
        )

    for event_type, user_ids in (
        (models.AuditEventType.ROLE_GRANTED, granted),
        (models.AuditEventType.ROLE_REVOKED, revoked),
    ):
        for user_id in user_ids:
            audit_log.enqueue_audit_log(
                None,
                None,
                event_type,
                target_user_id=user_id,
                details={"role": str(models.RoleName.MODERATOR)},
            )

import logging

import dramatiq
from fastapi import HTTPException

from .. import cron, models
from ..database import get_db

logger = logging.getLogger(__name__)


@cron.cron("*/10 * * * *")
@dramatiq.actor
def revoke_stale_upload_tokens():
    from ..login_info import can_manage_app
    from ..routes.upload_tokens import revoke_user_upload_tokens

    revocations: list[tuple[int, str | None]] = []
    with get_db("writer") as db:
        pairs = (
            db.session.query(models.UploadToken.issued_to, models.UploadToken.app_id)
            .filter(
                models.UploadToken.revoked.is_(False),
                models.UploadToken.issued_to.is_not(None),
            )
            .distinct()
            .all()
        )
        users: dict[int, models.FlathubUser | None] = {}
        disabled_users: set[int] = set()
        for user_id, app_id in pairs:
            if user_id not in users:
                users[user_id] = models.FlathubUser.by_id(db, user_id)
            user = users[user_id]
            if user is None or user.login_disabled:
                if user_id not in disabled_users:
                    disabled_users.add(user_id)
                    revocations.append((user_id, None))
            elif models.DirectUploadApp.by_app_id(
                db, app_id
            ) is not None and not can_manage_app(db, user, app_id):
                revocations.append((user_id, app_id))

    for user_id, app_id in revocations:
        try:
            revoke_user_upload_tokens(user_id, app_id)
        except HTTPException:
            logger.exception(
                "Failed to revoke upload tokens for user %s app %s", user_id, app_id
            )

import logging
from datetime import UTC, datetime

import dramatiq
import redis

from .. import apps, config, exceptions, models, search, summary, utils
from ..database import get_db, get_json_key

logger = logging.getLogger(__name__)

redis_conn = redis.Redis(
    host=config.settings.redis_state_host,
    port=config.settings.redis_state_port,
    db=config.settings.redis_state_db,
)


@dramatiq.actor(queue_name="slow")
def update():
    lock = redis_conn.lock("update:lock", timeout=3_600, blocking_timeout=0)
    if not lock.acquire():
        logger.info("Skipping update, another update is running")
        return
    try:
        _update()
    finally:
        lock.release()


def _update():
    with get_db("writer") as db:
        apps.load_appstream(db)
        summary.update(db)
    exceptions.update()

    all_apps = apps.get_appids(include_eol=True)
    non_eol_apps = apps.get_appids(include_eol=False)
    apps_created_at = {}

    for app_id in all_apps:
        with get_db("writer") as db:
            created_at = (
                db.session.query(models.App.initial_release_at)
                .filter(models.App.app_id == app_id)
                .scalar()
            )

        if created_at:
            apps_created_at[app_id] = created_at.timestamp()
        else:
            with get_db("writer") as db:
                app = models.App.by_appid(db, app_id)
                if app and app.summary and "timestamp" in app.summary:
                    created_at = app.summary["timestamp"]
                elif metadata := get_json_key(f"summary:{app_id}:stable"):
                    created_at = metadata.get("timestamp")

                if not created_at:
                    created_at = int(datetime.now(UTC).timestamp())

            if isinstance(created_at, str):
                created_at = float(created_at)
            elif not isinstance(created_at, (int, float)):
                created_at = datetime.now(UTC).timestamp()

            apps_created_at[app_id] = float(created_at)
            with get_db("writer") as db:
                models.App.set_initial_release_at(
                    db,
                    app_id,
                    datetime.fromtimestamp(float(created_at), UTC).replace(tzinfo=None),
                )

    if apps_created_at:
        search_added_at = []
        for app_id, value in apps_created_at.items():
            if app_id not in non_eol_apps:
                continue

            search_added_at.append(
                {
                    "id": utils.get_clean_app_id(app_id),
                    "added_at": int(value),
                }
            )

        search.create_or_update_apps(search_added_at)

    eol_apps = set(all_apps) - set(non_eol_apps)
    if eol_apps:
        eol_app_ids = [utils.get_clean_app_id(app_id) for app_id in eol_apps]
        search.delete_apps(eol_app_ids)

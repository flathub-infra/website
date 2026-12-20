import hashlib
import hmac
import json
import logging
from typing import Any

from fastapi import APIRouter, FastAPI, HTTPException, Request

from .. import config, unattended_prs, utils
from ..database import get_db

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/webhooks", tags=["github"])

TEAM_REPOSITORY_ACTIONS = {"added_to_repository", "removed_from_repository"}
TEAM_CHANGES_WITHOUT_MEMBERS = {
    "description",
    "name",
    "notification_setting",
    "repository",
}


def register_to_app(app: FastAPI) -> None:
    app.include_router(router)


@router.post(
    "/github",
    responses={
        200: {"description": "Event accepted or ignored"},
        400: {"description": "Invalid JSON payload"},
        401: {"description": "Missing or invalid signature"},
        503: {"description": "Webhook not configured or sync not enqueued"},
    },
)
async def github_webhook(request: Request) -> None:
    secret = config.settings.github_org_webhook_secret
    if not secret:
        raise HTTPException(status_code=503, detail="webhook_not_configured")

    body = await request.body()
    expected = "sha256=" + hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    signature = request.headers.get("X-Hub-Signature-256", "")
    if not hmac.compare_digest(expected.encode(), signature.encode()):
        raise HTTPException(status_code=401, detail="invalid_signature")

    try:
        payload = json.loads(body)
    except ValueError:
        raise HTTPException(status_code=400, detail="invalid_json") from None

    event = request.headers.get("X-GitHub-Event")
    if payload.get("organization", {}).get("login") != "flathub":
        return

    if event in unattended_prs.EVENTS:
        with get_db("writer") as db:
            response = unattended_prs.record_event(db, event, payload, utils.utcnow())
        if response is None:
            return

        from ..worker.check_unattended_pr_response import (
            check_unattended_pr_response,
        )

        try:
            check_unattended_pr_response.send(*response)
        except Exception as err:
            logger.exception("Failed to enqueue unattended PR response check")
            raise HTTPException(status_code=503, detail="enqueue_failed") from err
        return

    if not (
        event == "membership"
        or (event == "team" and _team_change_affects_members(payload))
        or (event == "organization" and payload.get("action") == "member_removed")
    ):
        return

    from ..worker.sync_moderators import sync_moderators

    try:
        sync_moderators.send()
    except Exception as err:
        logger.exception("Failed to enqueue moderator sync")
        raise HTTPException(status_code=503, detail="enqueue_failed") from err


def _team_change_affects_members(payload: dict[str, Any]) -> bool:
    action = payload.get("action")
    changes = payload.get("changes") or {}
    return action not in TEAM_REPOSITORY_ACTIONS and not (
        action == "edited"
        and changes
        and changes.keys() <= TEAM_CHANGES_WITHOUT_MEMBERS
    )

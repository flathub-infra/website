import hashlib
import hmac
import json
import logging

from fastapi import APIRouter, FastAPI, HTTPException, Request

from .. import config

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/webhooks", tags=["github"])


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
    if payload.get("organization", {}).get("login") != "flathub" or not (
        event in {"membership", "team"}
        or (event == "organization" and payload.get("action") == "member_removed")
    ):
        return

    from ..worker.sync_moderators import sync_moderators

    try:
        sync_moderators.send()
    except Exception as err:
        logger.exception("Failed to enqueue moderator sync")
        raise HTTPException(status_code=503, detail="enqueue_failed") from err

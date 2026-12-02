from datetime import UTC, datetime
from enum import StrEnum

from fastapi import APIRouter, FastAPI, HTTPException, Path, Request
from pydantic import BaseModel
from sqlalchemy.dialects.postgresql import insert as pg_insert

from .. import audit_log, cache, worker
from ..database import get_db, get_json_key
from ..db_session import DBSession
from ..emails import EmailCategory
from ..login_info import LoggedInDep, require_active_user
from ..logins import LoginStatusDep
from ..models import (
    MANAGE_APPS_PERMISSION,
    AuditEventType,
    DirectUploadApp,
    DirectUploadAppDeveloper,
    DirectUploadAppInvite,
    FlathubUser,
)
from .upload_tokens import revoke_user_upload_tokens

router = APIRouter(prefix="/invites")


class ErrorDetail(StrEnum):
    APP_NOT_FOUND = "app_not_found"
    NOT_LOGGED_IN = "not_logged_in"
    # You must be a developer of the app to perform this action.
    NOT_APP_DEVELOPER = "not_app_developer"
    # You must be the primary developer of the app to perform this action.
    NOT_PRIMARY_APP_DEVELOPER = "not_primary_app_developer"
    # No user was found with the given invite code.
    USER_NOT_FOUND = "user_not_found"
    # The user has already been invited to be a developer of this app.
    ALREADY_INVITED = "already_invited"
    # The user is already a developer of this app.
    ALREADY_DEVELOPER = "already_developer"
    # The invite could not be found (it was declined by the recipient, or retracted by the sender).
    INVITE_NOT_FOUND = "invite_not_found"
    # You must accept the Publisher Agreement in order to accept an invite.
    MUST_ACCEPT_PUBLISHER_AGREEMENT = "must_accept_publisher_agreement"
    # You cannot leave an app if you are the primary developer.
    CANNOT_ABANDON_APP = "cannot_abandon_app"
    # The developer could not be found.
    DEVELOPER_NOT_FOUND = "developer_not_found"
    NOT_UPLOADER = "not_uploader"


def _get_app(app_id: str) -> DirectUploadApp:
    with get_db("replica") as db_session:
        if app := DirectUploadApp.by_app_id(db_session, app_id):
            return app
        else:
            raise HTTPException(status_code=404, detail=ErrorDetail.APP_NOT_FOUND)


def _require_team_member(
    db: DBSession, app: DirectUploadApp, user: FlathubUser
) -> DirectUploadAppDeveloper:
    developer = DirectUploadAppDeveloper.by_developer_and_app(db, user, app)
    if developer is None:
        raise HTTPException(status_code=403, detail=ErrorDetail.NOT_APP_DEVELOPER)
    return developer


def _check_permission(
    db: DBSession,
    app: DirectUploadApp,
    caller: FlathubUser,
    require_primary: bool = False,
    require_uploader: bool = False,
) -> FlathubUser:
    user = require_active_user(db, caller.id)
    if MANAGE_APPS_PERMISSION in user.permissions():
        return user
    current_dev = _require_team_member(db, app, user)
    if require_primary and not current_dev.is_primary:
        raise HTTPException(
            status_code=403, detail=ErrorDetail.NOT_PRIMARY_APP_DEVELOPER
        )
    if require_uploader and "direct-upload" not in user.permissions():
        raise HTTPException(status_code=403, detail=ErrorDetail.NOT_UPLOADER)
    return user


class InviteStatus(BaseModel):
    is_pending: bool
    is_direct_upload_app: bool = True


@router.get(
    "/{app_id}",
    tags=["invite"],
    responses={
        200: {"model": InviteStatus},
        401: {"description": "Unauthorized"},
        404: {"description": "App not found"},
        422: {"description": "Validation error"},
        500: {"description": "Internal server error"},
    },
)
@cache.no_store
def get_invite_status(
    login: LoggedInDep,
    app_id: str = Path(
        min_length=6,
        max_length=255,
        pattern=r"^[A-Za-z_][\w\-\.]+$",
        examples=["org.gnome.Glade"],
    ),
) -> InviteStatus:
    with get_db("writer") as db_session:
        user = require_active_user(db_session, login.user.id)
        app = DirectUploadApp.by_app_id(db_session, app_id)
        if app is None:
            return InviteStatus(is_pending=False, is_direct_upload_app=False)

        invite = DirectUploadAppInvite.by_developer_and_app(db_session, user, app)
        if invite is not None:
            return InviteStatus(is_pending=True)

        developer = DirectUploadAppDeveloper.by_developer_and_app(db_session, user, app)
        if developer is not None or MANAGE_APPS_PERMISSION in user.permissions():
            return InviteStatus(is_pending=False)

        raise HTTPException(status_code=404, detail=ErrorDetail.INVITE_NOT_FOUND)


@router.post(
    "/{app_id}/invite",
    status_code=204,
    tags=["invite"],
    responses={
        204: {"description": "Invite sent successfully"},
        401: {"description": "Unauthorized"},
        403: {"description": "Forbidden - not app developer"},
        404: {"description": "App not found"},
        409: {"description": "Developer already invited or added"},
        422: {"description": "Validation error"},
        500: {"description": "Internal server error"},
    },
)
def invite_developer(
    invite_code: str,
    http_request: Request,
    login: LoggedInDep,
    app_id: str = Path(
        min_length=6,
        max_length=255,
        pattern=r"^[A-Za-z_][\w\-\.]+$",
        examples=["org.gnome.Glade"],
    ),
):
    app = _get_app(app_id)
    payload = None
    with get_db("writer") as db_session:
        _check_permission(
            db_session, app, login.user, require_primary=True, require_uploader=True
        )
        invited_user = FlathubUser.by_invite_code(
            db_session, invite_code.replace("-", "")
        )
        if invited_user is None:
            raise HTTPException(status_code=404, detail=ErrorDetail.USER_NOT_FOUND)

        existing_dev = DirectUploadAppDeveloper.by_developer_and_app(
            db_session, invited_user, app
        )
        if existing_dev is not None:
            raise HTTPException(status_code=400, detail=ErrorDetail.ALREADY_DEVELOPER)

        existing_invite = DirectUploadAppInvite.by_developer_and_app(
            db_session, invited_user, app
        )
        if existing_invite is not None:
            raise HTTPException(status_code=400, detail=ErrorDetail.ALREADY_INVITED)

        invite_id = db_session.execute(
            pg_insert(DirectUploadAppInvite)
            .values(app_id=app.id, developer_id=invited_user.id)
            .on_conflict_do_nothing(index_elements=["app_id", "developer_id"])
            .returning(DirectUploadAppInvite.id)
        ).scalar_one_or_none()
        if invite_id is None:
            raise HTTPException(status_code=400, detail=ErrorDetail.ALREADY_INVITED)
        db_session.commit()

        audit_log.enqueue_audit_log(
            http_request,
            login.user.id,
            AuditEventType.INVITE_SENT,
            target_user_id=invited_user.id,
            details={"app_id": app.app_id, "invite_id": invite_id},
        )

        if app_metadata := get_json_key(f"apps:{app.app_id}"):
            app_name = app_metadata["name"]
            subject = (
                f"You have been invited to be a developer of {app_name} ({app.app_id})"
            )
        else:
            app_name = None
            subject = f"You have been invited to be a developer of {app.app_id}"

        payload = {
            "messageId": f"{app.app_id}/{invite_id}/invited",
            "creation_timestamp": datetime.now(UTC).timestamp(),
            "userId": invited_user.id,
            "subject": subject,
            "previewText": subject,
            "messageInfo": {
                "category": EmailCategory.DEVELOPER_INVITE,
                "appId": app.app_id,
                "appName": app_name,
                "inviter": login.user.display_name,
            },
        }

    if payload:
        worker.send_email_new.send(payload)


@router.post(
    "/{app_id}/accept",
    status_code=204,
    tags=["invite"],
    responses={
        204: {"description": "Invite accepted successfully"},
        401: {"description": "Unauthorized"},
        403: {"description": "Forbidden - not invited or already a developer"},
        404: {"description": "App not found"},
        422: {"description": "Validation error"},
        500: {"description": "Internal server error"},
    },
)
def accept_invite(
    login: LoginStatusDep,
    http_request: Request,
    app_id: str = Path(
        min_length=6,
        max_length=255,
        pattern=r"^[A-Za-z_][\w\-\.]+$",
        examples=["org.gnome.Glade"],
    ),
):
    if not login.user or not login.state.logged_in():
        raise HTTPException(status_code=401, detail=ErrorDetail.NOT_LOGGED_IN)
    elif login.user.accepted_publisher_agreement_at is None:
        raise HTTPException(
            status_code=403, detail=ErrorDetail.MUST_ACCEPT_PUBLISHER_AGREEMENT
        )

    app = _get_app(app_id)
    payload = None

    with get_db("writer") as db_session:
        from ..email_login import require_oauth_upgrade

        require_oauth_upgrade(db_session, login.user)
        invite = DirectUploadAppInvite.by_developer_and_app(db_session, login.user, app)
        if invite is None:
            raise HTTPException(status_code=404, detail=ErrorDetail.INVITE_NOT_FOUND)

        existing_developer = (
            db_session.query(DirectUploadAppDeveloper)
            .filter(
                DirectUploadAppDeveloper.app_id == app.id,
                DirectUploadAppDeveloper.developer_id == login.user.id,
            )
            .first()
        )

        if existing_developer is None:
            developer = DirectUploadAppDeveloper(
                app_id=app.id,
                developer_id=login.user.id,
                is_primary=False,
            )
            db_session.add(developer)

        db_session.delete(invite)
        db_session.commit()

        audit_log.enqueue_audit_log(
            http_request,
            login.user.id,
            AuditEventType.INVITE_ACCEPTED,
            target_user_id=login.user.id,
            details={"app_id": app.app_id},
        )

        username = login.user.display_name

        if app_metadata := get_json_key(f"apps:{app.app_id}"):
            app_name = app_metadata["name"]
        else:
            app_name = None

        payload = {
            "messageId": f"{app_id}/{invite.id}/success",
            "creation_timestamp": datetime.now(UTC).timestamp(),
            "subject": f"{username} is now a developer",
            "previewText": f"{username} is now a developer",
            "messageInfo": {
                "category": EmailCategory.DEVELOPER_INVITE_ACCEPTED,
                "appId": app_id,
                "appName": app_name,
                "references": f"{app_id}/{invite.id}/invited",
                "login": username,
            },
        }

    if payload:
        worker.send_email_new.send(payload)


@router.post(
    "/{app_id}/decline",
    status_code=204,
    tags=["invite"],
    responses={
        204: {"description": "Invite declined successfully"},
        401: {"description": "Unauthorized"},
        403: {"description": "Forbidden - not invited"},
        404: {"description": "App not found"},
        422: {"description": "Validation error"},
        500: {"description": "Internal server error"},
    },
)
def decline_invite(
    http_request: Request,
    login: LoggedInDep,
    app_id: str = Path(
        min_length=6,
        max_length=255,
        pattern=r"^[A-Za-z_][\w\-\.]+$",
        examples=["org.gnome.Glade"],
    ),
):
    app = _get_app(app_id)
    payload = None

    with get_db("writer") as db_session:
        invite = DirectUploadAppInvite.by_developer_and_app(db_session, login.user, app)
        if invite is None:
            raise HTTPException(status_code=404, detail=ErrorDetail.INVITE_NOT_FOUND)

        db_session.delete(invite)
        db_session.commit()

        audit_log.enqueue_audit_log(
            http_request,
            login.user.id,
            AuditEventType.INVITE_DECLINED,
            target_user_id=invite.developer_id,
            details={"app_id": app.app_id},
        )

        primary_dev = DirectUploadAppDeveloper.primary_for_app(db_session, app)
        if primary_dev is None:
            raise HTTPException(status_code=500, detail="no_primary_developer")

        if app_metadata := get_json_key(f"apps:{app.app_id}"):
            app_name = app_metadata["name"]
        else:
            app_name = None

        payload = {
            "messageId": f"{app.app_id}/{invite.id}/decline",
            "creation_timestamp": datetime.now(UTC).timestamp(),
            "subject": f"{login.user.display_name} declined their invite",
            "previewText": f"{login.user.display_name} declined their invite",
            "messageInfo": {
                "category": EmailCategory.DEVELOPER_INVITE_DECLINED,
                "userId": primary_dev.developer_id,
                "appId": app.app_id,
                "appName": app_name,
                "references": f"{app_id}/{invite.id}/invited",
                "login": login.user.display_name,
            },
        }

    if payload:
        worker.send_email_new.send(payload)


@router.post(
    "/{app_id}/leave",
    status_code=204,
    tags=["invite"],
    responses={
        204: {"description": "Left team successfully"},
        401: {"description": "Unauthorized"},
        403: {
            "description": "Forbidden - not a developer or primary developer cannot leave"
        },
        404: {"description": "App not found"},
        422: {"description": "Validation error"},
        500: {"description": "Internal server error"},
    },
)
def leave_team(
    http_request: Request,
    login: LoggedInDep,
    app_id: str = Path(
        min_length=6,
        max_length=255,
        pattern=r"^[A-Za-z_][\w\-\.]+$",
        examples=["org.gnome.Glade"],
    ),
):
    app = _get_app(app_id)
    payload = None

    with get_db("writer") as db_session:
        developer = _require_team_member(db_session, app, login.user)
        if developer.is_primary:
            raise HTTPException(status_code=403, detail=ErrorDetail.CANNOT_ABANDON_APP)
        db_session.delete(developer)
        db_session.commit()

        audit_log.enqueue_audit_log(
            http_request,
            login.user.id,
            AuditEventType.DEVELOPER_LEFT,
            target_user_id=login.user.id,
            details={"app_id": app.app_id},
        )

        if app_metadata := get_json_key(f"apps:{app.app_id}"):
            app_name = app_metadata["name"]
        else:
            app_name = None

        payload = {
            "messageId": f"{app_id}/{login.user.id}/{datetime.now(UTC).isoformat()}/left",
            "creation_timestamp": datetime.now(UTC).timestamp(),
            "subject": f"{login.user.display_name} left the developer team",
            "previewText": f"{login.user.display_name} left the developer team",
            "messageInfo": {
                "category": EmailCategory.DEVELOPER_LEFT,
                "appId": app.app_id,
                "appName": app_name,
                "login": login.user.display_name,
            },
        }

    if payload:
        worker.send_email_new.send(payload)

    revoke_user_upload_tokens(login.user.id, app.app_id)


class Developer(BaseModel):
    id: int
    is_self: bool
    name: str | None
    is_primary: bool | None = None


class DevelopersResponse(BaseModel):
    developers: list[Developer]
    invites: list[Developer]


@router.get(
    "/{app_id}/developers",
    tags=["invite"],
    responses={
        200: {"model": DevelopersResponse},
        401: {"description": "Unauthorized"},
        403: {"description": "Forbidden - not a developer"},
        404: {"description": "App not found"},
        422: {"description": "Validation error"},
        500: {"description": "Internal server error"},
    },
)
@cache.no_store
def get_app_developers(
    login: LoggedInDep,
    app_id: str = Path(
        min_length=6,
        max_length=255,
        pattern=r"^[A-Za-z_][\w\-\.]+$",
        examples=["org.gnome.Glade"],
    ),
) -> DevelopersResponse:
    app = _get_app(app_id)
    with get_db("writer") as db_session:
        caller = _check_permission(db_session, app, login.user)
        invites = DirectUploadAppInvite.by_app(db_session, app)
        developers = DirectUploadAppDeveloper.by_app(db_session, app)

        return DevelopersResponse(
            developers=[
                Developer(
                    id=dev.id,
                    is_self=user.id == caller.id,
                    name=user.display_name,
                    is_primary=dev.is_primary,
                )
                for dev, user in developers
            ],
            invites=[
                Developer(
                    id=invite.id,
                    is_self=user.id == caller.id,
                    name=user.display_name,
                )
                for invite, user in invites
            ],
        )


@router.delete(
    "/{app_id}/remove-developer",
    status_code=204,
    tags=["invite"],
    responses={
        204: {"description": "Developer removed successfully"},
        401: {"description": "Unauthorized"},
        403: {"description": "Forbidden - not authorized to remove this developer"},
        404: {"description": "App or developer not found"},
        422: {"description": "Validation error"},
        500: {"description": "Internal server error"},
    },
)
def remove_developer(
    developer_id: int,
    http_request: Request,
    login: LoggedInDep,
    app_id: str = Path(
        min_length=6,
        max_length=255,
        pattern=r"^[A-Za-z_][\w\-\.]+$",
        examples=["org.gnome.Glade"],
    ),
):
    app = _get_app(app_id)
    with get_db("writer") as db_session:
        _check_permission(
            db_session, app, login.user, require_primary=True, require_uploader=True
        )
        developer = DirectUploadAppDeveloper.by_id(db_session, developer_id)
        if developer is None or developer.app_id != app.id:
            raise HTTPException(status_code=404, detail=ErrorDetail.DEVELOPER_NOT_FOUND)
        if developer.is_primary:
            raise HTTPException(status_code=400, detail=ErrorDetail.CANNOT_ABANDON_APP)

        removed_user_id = developer.developer_id
        db_session.delete(developer)
        db_session.commit()

        audit_log.enqueue_audit_log(
            http_request,
            login.user.id,
            AuditEventType.DEVELOPER_REMOVED,
            target_user_id=removed_user_id,
            details={"app_id": app.app_id, "developer_id": developer_id},
        )

    revoke_user_upload_tokens(removed_user_id, app.app_id)


@router.delete(
    "/{app_id}/revoke",
    status_code=204,
    tags=["invite"],
    responses={
        204: {"description": "Invite revoked successfully"},
        401: {"description": "Unauthorized"},
        403: {"description": "Forbidden - not authorized to revoke this invite"},
        404: {"description": "App or invite not found"},
        422: {"description": "Validation error"},
        500: {"description": "Internal server error"},
    },
)
def revoke_invite(
    invite_id: int,
    http_request: Request,
    login: LoggedInDep,
    app_id: str = Path(
        min_length=6,
        max_length=255,
        pattern=r"^[A-Za-z_][\w\-\.]+$",
        examples=["org.gnome.Glade"],
    ),
):
    app = _get_app(app_id)
    with get_db("writer") as db_session:
        _check_permission(
            db_session, app, login.user, require_primary=True, require_uploader=True
        )
        invite = DirectUploadAppInvite.by_id(db_session, invite_id)
        if invite is None or invite.app_id != app.id:
            raise HTTPException(status_code=404, detail=ErrorDetail.DEVELOPER_NOT_FOUND)

        revoked_user_id = invite.developer_id
        db_session.delete(invite)
        db_session.commit()

        audit_log.enqueue_audit_log(
            http_request,
            login.user.id,
            AuditEventType.INVITE_REVOKED,
            target_user_id=revoked_user_id,
            details={"app_id": app.app_id, "invite_id": invite_id},
        )


def register_to_app(app: FastAPI):
    app.include_router(router)

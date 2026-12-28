import functools
import importlib.resources
import json
import re
import xml.etree.ElementTree as ET
from datetime import UTC, datetime
from enum import StrEnum
from threading import Lock
from time import monotonic
from typing import Annotated, Literal
from uuid import uuid4

import dns.asyncresolver
import dns.exception
import dns.resolver
import github
import gitlab
import httpx
import publicsuffixlist
import sentry_sdk
from fastapi import APIRouter, Depends, FastAPI, HTTPException, Path, Request
from github import Github
from github.GithubException import UnknownObjectException
from pydantic import BaseModel, Field
from sqlalchemy.sql import func

from . import audit_log, cache, config, http_client, models, utils, worker
from .database import get_db
from .email_login import require_oauth_upgrade
from .login_info import (
    AppAuthorDep,
    LoggedInDep,
    LoggedInInformation,
    ModifyUsersDep,
    can_manage_app,
)
from .logins import refresh_oauth_token
from .utils import jti
from .verification_method import VerificationMethod


class ErrorDetail(StrEnum):
    # The app ID is not syntactically correct
    MALFORMED_APP_ID = "malformed_app_id"
    # The current user does not have access to the app's repository on github.com/flathub
    NOT_APP_DEVELOPER = "not_app_developer"
    # The app ID is not eligible for the requested verification method.
    INVALID_METHOD = "invalid_method"
    # The server could not connect to the website.
    FAILED_TO_CONNECT = "failed_to_connect"
    # The server got a non-200 status code from the website.
    SERVER_RETURNED_ERROR = "server_returned_error"
    # The correct token is not present in /.well-known/org.flathub.VerifiedApps.txt on the website.
    TOKEN_NOT_PRESENT = "app_not_listed"
    # The DNS TXT record does not exist.
    DNS_RECORD_NOT_FOUND = "dns_record_not_found"
    # The DNS TXT records do not contain the correct token.
    DNS_TOKEN_NOT_PRESENT = "dns_token_not_present"
    # The DNS TXT lookup failed.
    DNS_LOOKUP_FAILED = "dns_lookup_failed"
    # The app cannot be verified because the Flathub administrators manually blocked it.
    BLOCKED_BY_ADMINS = "blocked_by_admins"
    # The operation requires you to be logged in to Flathub or a specific provider.
    NOT_LOGGED_IN = "not_logged_in"
    # The operation requires a different user to be logged in.
    USERNAME_DOES_NOT_MATCH = "username_does_not_match"
    # The app ID contains a username that does not exist for its provider.
    USER_DOES_NOT_EXIST = "user_does_not_exist"
    # An issue occurred when connecting to the login provider.
    PROVIDER_ERROR = "provider_error"
    # The login provider denied access to the information needed, such as membership in the organization. This can
    # happen when verifying by GitHub organization if the organization has restricted access to OAuth apps. See
    # <https://docs.github.com/en/organizations/managing-oauth-access-to-your-organizations-data>.
    PROVIDER_DENIED_ACCESS = "provider_denied_access"
    # The currently logged in user is not a member of the required organization on a login provider.
    NOT_ORG_MEMBER = "not_org_member"
    # The currently logged in user is regular member, not an admin, of the required organization on a login provider.
    NOT_ORG_ADMIN = "not_org_admin"
    # The app can't be verified because it is already verified
    APP_ALREADY_VERIFIED = "app_already_verified"
    # Website verification needs to be set up before it can be confirmed
    MUST_SET_UP_FIRST = "must_set_up_first"
    # The app can't be verified as a new app because it already exists in github.org/flathub
    APP_ALREADY_EXISTS = "app_already_exists"
    # The user has not agreed to the publisher agreement
    MUST_ACCEPT_PUBLISHER_AGREEMENT = "must_accept_publisher_agreement"
    # The flat-manager variables are not configured
    FLAT_MANAGER_NOT_CONFIGURED = "flat_manager_not_configured"
    # The app ID is a runtime, which must be provisioned by an administrator
    IS_RUNTIME = "is_runtime"
    # Runtimes can never be archived or EOL-rebased
    RUNTIME_CANNOT_BE_ARCHIVED = "runtime_cannot_be_archived"
    NOT_UPLOADER = "not_uploader"


# Utility functions


def _get_manual_verification_maps() -> dict[str, str]:
    manual_maps: dict[str, str] = {}
    try:
        with importlib.resources.open_text(
            "app.staticfiles", "manual_verifications.json"
        ) as f:
            manual_maps = json.load(f)
    except (OSError, UnicodeDecodeError, json.JSONDecodeError) as err:
        print(f"Failed to load manual maps: {err}")
    return manual_maps


def _matches_prefixes(app_id: str, *prefixes) -> bool:
    return any(app_id.startswith(prefix + ".") for prefix in prefixes)


def _get_provider_username(app_id: str) -> tuple["LoginProvider", str] | None:
    if _matches_prefixes(app_id, "com.github", "io.github"):
        return (LoginProvider.GITHUB, _demangle_name(app_id.split(".")[2]))
    elif _matches_prefixes(app_id, "com.gitlab", "io.gitlab"):
        return (LoginProvider.GITLAB, _demangle_name(app_id.split(".")[2]))
    elif _matches_prefixes(app_id, "org.gnome.gitlab"):
        return (LoginProvider.GNOME_GITLAB, _demangle_name(app_id.split(".")[3]))
    elif _matches_prefixes(app_id, "org.gnome.World"):
        if maintainers := _get_gnome_doap_maintainers(app_id):
            return (LoginProvider.GNOME_GITLAB, maintainers[0])
    elif _matches_prefixes(app_id, "org.gnome.design"):
        return (LoginProvider.GNOME_GITLAB, "World/design")
    elif _matches_prefixes(app_id, "org.gnome"):
        if maintainers := _get_gnome_doap_maintainers(app_id, "GNOME"):
            return (LoginProvider.GNOME_GITLAB, maintainers[0])
    elif _matches_prefixes(app_id, "org.kde"):
        return (LoginProvider.KDE_GITLAB, "teams/flathub")

    return None


def _demangle_name(name: str) -> str:
    # Flatpak app IDs are slightly more restrictive than domain names, so some mangling is required. Fortunately,
    # given the syntax for domain name labels [1], the prescribed mangling rules are reversible.
    #
    # We also demangle login_provider usernames in the same way. For GitLab, the mangling rules are *not* reversible,
    # but because of GitLab Pages most people won't have a username that really contains underscores anyway.
    #
    # Mangling rules [2]:
    # - If an element starts with a digit, which is not allowed in D-Bus, prefix it with an underscore.
    # - Replace hyphens with underscores, since hyphens are not allowed in D-Bus.
    #
    # Domain names may not contain underscores, so any underscore in an app ID is the result of mangling. Hyphens
    # are not permitted as the first character of a domain name, so an underscore there is always escaping a
    # digit. Only a digit as the first character must be escaped as such, so an underscore anywhere else is always
    # replacing a hyphen.
    #
    # [1]: https://www.rfc-editor.org/rfc/rfc1035#section-2.3.1
    # [2]: https://dbus.freedesktop.org/doc/dbus-specification.html#message-protocol-names-bus
    name = name.removeprefix("_")
    # All other underscores are replacements for hyphens
    name = name.replace("_", "-")

    return name


@functools.cache
def _get_public_suffix_list() -> publicsuffixlist.PublicSuffixList:
    return publicsuffixlist.PublicSuffixList()


def _get_domain_name(app_id: str) -> tuple[str | None, bool]:
    manual_maps = _get_manual_verification_maps()
    if _matches_prefixes(app_id, "com.github", "com.gitlab"):
        # These app IDs are common, and we don't want to confuse people by saying they can put a file on GitHub/GitLab's main website.
        return (None, False)
    elif _matches_prefixes(
        app_id, "io.github", "io.gitlab", "io.frama", "page.codeberg"
    ):
        # You can, however, verify by putting a file on your *.github.io or *.gitlab.io site
        [tld, domain, username] = app_id.split(".")[0:3]
        username = _demangle_name(username)
        return (f"{username}.{domain}.{tld}".lower(), False)
    elif _matches_prefixes(app_id, "io.sourceforge", "net.sourceforge"):
        [tld, domain, projectname] = app_id.split(".")[0:3]
        projectname = _demangle_name(projectname)
        # https://sourceforge.net/p/forge/documentation/Project%20Web%20Services/
        return (f"{projectname}.{domain}.io".lower(), False)
    elif manual_maps and app_id in manual_maps:
        domain = manual_maps[app_id]
        return (domain.lower(), True)
    else:
        fqdn = ".".join(reversed(app_id.split("."))).lower()

        psl = _get_public_suffix_list()
        if psl.is_private(fqdn):
            private_suffix = psl.privatesuffix(fqdn)
            if private_suffix:
                return (_demangle_name(private_suffix), False)

        # fallback to the top-level domain
        [tld, domain] = app_id.split(".")[0:2]
        domain = _demangle_name(domain)
        return (f"{domain}.{tld}".lower(), False)


def _get_dns_record_name(app_id: str) -> str | None:
    domain, _ = _get_domain_name(app_id)
    return f"_flathub.{domain}" if domain else None


_GNOME_GITLAB_ORIGIN = "https://gitlab.gnome.org"
_GNOME_DOAP_WARNING_LIMIT = 50
_gnome_doap_warning_lock = Lock()
_gnome_doap_warning_hour = -1
_gnome_doap_warnings: set[tuple[str, str, str]] = set()


def _capture_gnome_doap_failure(app_id: str, url: str, reason: str) -> None:
    global _gnome_doap_warning_hour

    key = (app_id, url, reason)
    with _gnome_doap_warning_lock:
        hour_bucket = int(monotonic() // 3600)
        if hour_bucket != _gnome_doap_warning_hour:
            _gnome_doap_warnings.clear()
            _gnome_doap_warning_hour = hour_bucket
        if (
            key in _gnome_doap_warnings
            or len(_gnome_doap_warnings) >= _GNOME_DOAP_WARNING_LIMIT
        ):
            return
        _gnome_doap_warnings.add(key)

    with sentry_sdk.new_scope() as scope:
        scope.set_tag("app_id", app_id)
        scope.set_context("gnome_doap", {"url": url, "reason": reason})
        sentry_sdk.capture_message("GNOME DOAP lookup failed", level="warning")


def _report_gnome_doap_failure(app_id: str, url: str, reason: str) -> list[str]:
    _capture_gnome_doap_failure(app_id, url, reason)
    return []


def _get_gnome_doap_maintainers(app_id: str, group: str = "World") -> list[str]:
    match app_id:
        case "org.gnome.World.PikaBackup":
            repo_name = "pika-backup"
        case "org.gnome.Firmware":
            group = "World"
            repo_name = "gnome-firmware"
        case "org.gnome.Crosswords":
            return ["jrb"]
        case "org.gnome.Crosswords.Editor":
            return ["jrb"]
        case "org.gnome.Mahjongg":
            repo_name = "gnome-mahjongg"
        case "org.gnome.Music":
            repo_name = "gnome-music"
        case "org.gnome.Decibels":
            group = "GNOME/Incubator"
            repo_name = "decibels"
        case "org.gnome.Mines":
            repo_name = "gnome-mines"
        case "org.gnome.SwellFoop":
            repo_name = "swell-foop"
        case "org.gnome.DejaDup":
            group = "World"
            repo_name = "deja-dup"
        case "org.gnome.Sudoku":
            repo_name = "gnome-sudoku"
        case "org.gnome.Chess":
            repo_name = "gnome-chess"
        case "org.gnome.font-viewer":
            repo_name = "gnome-font-viewer"
        case "org.gnome.Characters":
            repo_name = "gnome-characters"
        case "org.gnome.Nibbles":
            repo_name = "gnome-nibbles"
        case "org.gnome.PowerStats":
            repo_name = "gnome-power-manager"
        case "org.gnome.Rhythmbox3":
            repo_name = "rhythmbox"
        case "org.gnome.SoundJuicer":
            repo_name = "sound-juicer"
        case "org.gnome.Tetravex":
            repo_name = "gnome-tetravex"
        case "org.gnome.dspy":
            repo_name = "d-spy"
        case _:
            repo_name = None

    if not repo_name:
        repo_name = app_id.split(".")[-1].lower()

    url = f"{_GNOME_GITLAB_ORIGIN}/{group}/{repo_name}/-/raw/HEAD/{repo_name}.doap"
    try:
        r = http_client.get(url, follow_redirects=True)
    except httpx.HTTPError:
        return _report_gnome_doap_failure(app_id, url, "request_failed")

    if any(
        response.url.path.rstrip("/") == "/users/sign_in"
        for response in (*r.history, r)
    ):
        return _report_gnome_doap_failure(app_id, url, "unexpected_html")

    if r.status_code != 200:
        return _report_gnome_doap_failure(app_id, url, f"http_{r.status_code}")

    media_type = r.headers.get("content-type", "").split(";", 1)[0].strip().lower()
    if media_type in {"text/html", "application/xhtml+xml"}:
        return _report_gnome_doap_failure(app_id, url, "unexpected_html")

    body = r.text
    # A login page need not be well-formed XML or have the right media type.
    if re.match(
        r"\ufeff?\s*(?>(?:<!--.*?-->|<\?xml\s+.*?\?>)\s*)*"
        r"(?:<!doctype\s+html\b|<html(?=[\s>/]))",
        body,
        re.IGNORECASE | re.DOTALL,
    ):
        return _report_gnome_doap_failure(app_id, url, "unexpected_html")

    try:
        root = ET.fromstring(body)
    except ET.ParseError:
        return _report_gnome_doap_failure(app_id, url, "invalid_xml")

    if root.tag.rsplit("}", 1)[-1].lower() == "html":
        return _report_gnome_doap_failure(app_id, url, "unexpected_html")

    maintainers = _parse_gnome_doap_maintainers(root)
    if not maintainers:
        return _report_gnome_doap_failure(app_id, url, "no_maintainers")
    return maintainers


def _parse_gnome_doap_maintainers(root: ET.Element) -> list[str]:
    maintainers: list[str] = []
    foaf_prefix = "{http://xmlns.com/foaf/0.1/}"
    rdf_resource = "{http://www.w3.org/1999/02/22-rdf-syntax-ns#}resource"
    maintainer_tags = root.findall("{http://usefulinc.com/ns/doap#}maintainer")
    for maintainer_tag in maintainer_tags:
        person_tags = maintainer_tag.findall(f"{foaf_prefix}Person")
        for person_tag in person_tags:
            for online_account in person_tag.findall(
                f"{foaf_prefix}account/{foaf_prefix}OnlineAccount"
            ):
                homepage = online_account.find(f"{foaf_prefix}accountServiceHomepage")
                service = homepage.get(rdf_resource, "") if homepage is not None else ""
                if service.strip().rstrip("/").lower() != _GNOME_GITLAB_ORIGIN:
                    continue

                if username := online_account.findtext(
                    f"{foaf_prefix}accountName", ""
                ).strip():
                    break
            else:
                username = person_tag.findtext(
                    "{http://api.gnome.org/doap-extensions#}userid", ""
                ).strip()

            if username:
                maintainers.append(username)
                break

    return maintainers


def _archive_github_repo(app_id: str):
    gh_token = config.settings.github_bot_token
    if not gh_token:
        return

    gh = Github(gh_token)
    repo = gh.get_repo(f"flathub/{app_id}")
    if repo.archived:
        return False

    repo.edit(archived=True)
    return True


# Routes
router = APIRouter(prefix="/verification")


class ErrorReturn(BaseModel):
    detail: ErrorDetail


class WebsiteVerificationResult(BaseModel):
    verified: bool
    detail: ErrorDetail | None = None
    status_code: int | None = None


class DnsVerificationResult(BaseModel):
    verified: bool
    detail: ErrorDetail | None = None


class CheckWebsiteVerification:
    """Downloads a domain's verified apps list and checks for a token. This is split into a dependency so it can be
    tested separately."""

    def __call__(self, app_id: str, token: str):
        domain, _ = _get_domain_name(app_id)
        if domain is None:
            return WebsiteVerificationResult(
                verified=False, detail=ErrorDetail.INVALID_METHOD
            )

        try:
            headers = {"User-Agent": "Flathub bot"}
            r = http_client.get(
                f"https://{domain}/.well-known/org.flathub.VerifiedApps.txt",
                timeout=5,
                headers=headers,
                follow_redirects=True,
            )
        except httpx.HTTPError:
            return WebsiteVerificationResult(
                verified=False, detail=ErrorDetail.FAILED_TO_CONNECT
            )

        if r.status_code != 200:
            return WebsiteVerificationResult(
                verified=False,
                detail=ErrorDetail.SERVER_RETURNED_ERROR,
                status_code=r.status_code,
            )

        if token in r.text:
            return WebsiteVerificationResult(verified=True)
        else:
            return WebsiteVerificationResult(
                verified=False, detail=ErrorDetail.TOKEN_NOT_PRESENT
            )


class CheckDnsVerification:
    async def __call__(self, app_id: str, token: str) -> DnsVerificationResult:
        record_name = _get_dns_record_name(app_id)
        if record_name is None:
            return DnsVerificationResult(
                verified=False, detail=ErrorDetail.INVALID_METHOD
            )

        try:
            answers = await dns.asyncresolver.resolve(record_name, "TXT", lifetime=5)
        except (dns.resolver.NXDOMAIN, dns.resolver.NoAnswer):
            return DnsVerificationResult(
                verified=False, detail=ErrorDetail.DNS_RECORD_NOT_FOUND
            )
        except dns.exception.DNSException:
            return DnsVerificationResult(
                verified=False, detail=ErrorDetail.DNS_LOOKUP_FAILED
            )

        expected_token = token.encode("ascii")
        if any(b"".join(answer.strings) == expected_token for answer in answers):
            return DnsVerificationResult(verified=True)

        return DnsVerificationResult(
            verified=False, detail=ErrorDetail.DNS_TOKEN_NOT_PRESENT
        )


class LoginProvider(StrEnum):
    GITHUB = "github"
    GITLAB = "gitlab"
    GNOME_GITLAB = "gnome"
    KDE_GITLAB = "kde"


# --- VerificationStatus Union Models ---


class VerificationStatusNone(BaseModel):
    verified: Literal[False]
    method: Literal[VerificationMethod.NONE]
    detail: str | None = None


class VerificationStatusManual(BaseModel):
    verified: Literal[True]
    timestamp: str
    method: Literal[VerificationMethod.MANUAL]
    detail: str | None = None


class VerificationStatusWebsite(BaseModel):
    verified: Literal[True]
    timestamp: str
    method: Literal[VerificationMethod.WEBSITE]
    website: str
    detail: str | None = None


class VerificationStatusDns(BaseModel):
    verified: Literal[True]
    timestamp: str
    method: Literal[VerificationMethod.DNS]
    website: str
    detail: str | None = None


class VerificationStatusLoginProvider(BaseModel):
    verified: Literal[True]
    timestamp: str
    method: Literal[VerificationMethod.LOGIN_PROVIDER]
    login_provider: LoginProvider
    login_name: str
    detail: str | None = None
    login_is_organization: bool | None = None


# Union type for VerificationStatus
VerificationStatus = Annotated[
    VerificationStatusNone
    | VerificationStatusManual
    | VerificationStatusWebsite
    | VerificationStatusDns
    | VerificationStatusLoginProvider,
    Field(discriminator="method"),
]


class ArchiveRequest(BaseModel):
    endoflife: str
    endoflife_rebase: str | None = None


def _is_github_app(app_id: str) -> bool:
    """Determines whether the app is a non-archived repo in github.com/flathub."""
    try:
        gh = github.Github(
            config.settings.github_client_id, config.settings.github_client_secret
        )
        try:
            repo = gh.get_repo(f"flathub/{app_id}")
            if repo.archived:
                return False
        except UnknownObjectException:
            return False
        except github.GithubException:
            raise HTTPException(status_code=500, detail="Failed to connect to GitHub")

        return True
    except httpx.HTTPError:
        raise HTTPException(status_code=500, detail="Failed to connect to GitHub")


def is_appid_runtime(app_id: str) -> str | Literal[False]:
    # All runtimes are pushed by verified vendors, but they might be using anything
    # matching tld.vendor.*, so we need to test refs against one specific ID
    # Extensions are special case maintained by other developers
    split_appid = app_id.split(".")

    if len(split_appid) < 3:
        return False

    if (
        split_appid[0] == "org"
        and split_appid[1] in ("gnome", "kde", "freedesktop")
        and split_appid[2] in ("Platform", "Sdk")
    ):
        if len(split_appid) > 3 and split_appid[3] == "Extension":
            return False
        else:
            app_id = ".".join([split_appid[0], split_appid[1], "Sdk"])
            return app_id
    return False


def _get_existing_verification(app_id: str) -> models.AppVerification | None:
    if runtime_id := is_appid_runtime(app_id):
        app_id = runtime_id

    # Get all verification rows for this app
    with get_db("replica") as db:
        verifications = models.AppVerification.all_by_app(db, app_id)

    # Manual unverification overrides any other verifications
    unverified = [
        verification
        for verification in verifications
        if verification.method == "manual" and not verification.verified
    ]
    if len(unverified):
        return unverified[0]

    # Get the verified row, if there is one (only one row can have verified=True due to a partial unique index)
    verified = [verification for verification in verifications if verification.verified]

    if len(verified):
        return verified[0]
    else:
        return None


def _cleanup_stale_verifications(db, app_id: str, current_account: int):
    db.session.query(models.AppVerification).filter(
        models.AppVerification.app_id == app_id,
        models.AppVerification.account != current_account,
        models.AppVerification.verified == False,
        models.AppVerification.method != "manual",
    ).delete()


def _check_app_id(
    app_id: str,
    new_app: bool,
    login: LoggedInDep,
):
    """Make sure the given user has development access to the given flatpak."""

    with get_db("writer") as db:
        require_oauth_upgrade(db, login.user)

    if not utils.is_valid_app_id(app_id):
        raise HTTPException(status_code=400, detail=ErrorDetail.MALFORMED_APP_ID)

    if new_app:
        if is_appid_runtime(app_id):
            # Runtimes must be provisioned by an administrator, not self-registered.
            raise HTTPException(status_code=403, detail=ErrorDetail.IS_RUNTIME)

        if login.user.accepted_publisher_agreement_at is None:
            raise HTTPException(
                status_code=403, detail=ErrorDetail.MUST_ACCEPT_PUBLISHER_AGREEMENT
            )

        with get_db("replica") as db:
            if models.DirectUploadApp.by_app_id(db, app_id) is not None:
                raise HTTPException(
                    status_code=400, detail=ErrorDetail.APP_ALREADY_EXISTS
                )

        if _is_github_app(app_id):
            raise HTTPException(status_code=400, detail=ErrorDetail.APP_ALREADY_EXISTS)

        if _matches_prefixes(app_id, "com.github", "com.gitlab"):
            # Do not allow new apps with com.github.* or com.gitlab.* app IDs. If GitHub or GitLab themselves want to
            # submit an app, they should ask for manual verification.
            raise HTTPException(status_code=400, detail=ErrorDetail.MALFORMED_APP_ID)
    else:
        with get_db("replica") as db:
            if not can_manage_app(db, db.session.merge(login.user), app_id):
                raise HTTPException(
                    status_code=403, detail=ErrorDetail.NOT_APP_DEVELOPER
                )

    existing = _get_existing_verification(app_id)

    if existing is None:
        return
    elif existing.method == "manual" and not existing.verified:
        raise HTTPException(status_code=403, detail=ErrorDetail.BLOCKED_BY_ADMINS)
    else:
        raise HTTPException(status_code=403, detail=ErrorDetail.APP_ALREADY_VERIFIED)


def get_verified_apps():
    with get_db("replica") as db:
        verified = models.AppVerification.all_verified(db)
        return verified


@router.get(
    "/{app_id}/status",
    status_code=200,
    response_model=VerificationStatus,
    response_model_exclude_none=True,
    tags=["verification"],
    responses={
        200: {"description": "Verification status for the app"},
        404: {"description": "App not found"},
    },
)
@cache.no_store
@cache.cached(ttl=3600)
async def get_verification_status(
    app_id: str = Path(
        min_length=6,
        max_length=255,
        pattern=r"^[A-Za-z_][\w\-\.]+$",
        examples=["org.gnome.Glade"],
    ),
) -> VerificationStatus:
    """Gets the verification status of the given app."""

    verification = _get_existing_verification(app_id)

    if verification is None or verification.verified_timestamp is None:
        return VerificationStatusNone(
            verified=False, method=VerificationMethod.NONE, detail="Not verified"
        )

    timestamp = str(int(verification.verified_timestamp.timestamp()))
    match verification.method:
        case "manual":
            return VerificationStatusManual(
                verified=True,
                timestamp=timestamp,
                method=VerificationMethod.MANUAL,
            )
        case "website":
            domain, _ = _get_domain_name(app_id)
            return VerificationStatusWebsite(
                verified=True,
                timestamp=timestamp,
                method=VerificationMethod.WEBSITE,
                website=domain or "",
            )
        case "dns":
            domain, _ = _get_domain_name(app_id)
            return VerificationStatusDns(
                verified=True,
                timestamp=timestamp,
                method=VerificationMethod.DNS,
                website=domain or "",
            )
        case "login_provider":
            provider_username = _get_provider_username(app_id)
            if provider_username is not None:
                (provider, username) = provider_username
                return VerificationStatusLoginProvider(
                    verified=True,
                    timestamp=timestamp,
                    method=VerificationMethod.LOGIN_PROVIDER,
                    login_provider=provider,
                    login_name=username,
                    login_is_organization=verification.login_is_organization,
                )

    return VerificationStatusNone(
        verified=False, method=VerificationMethod.NONE, detail="Not verified"
    )


class AvailableMethodType(StrEnum):
    WEBSITE = "website"
    DNS = "dns"
    LOGIN_PROVIDER = "login_provider"


class AvailableLoginMethodStatus(StrEnum):
    READY = "ready"
    USER_DOES_NOT_EXIST = ErrorDetail.USER_DOES_NOT_EXIST.value
    USERNAME_DOES_NOT_MATCH = ErrorDetail.USERNAME_DOES_NOT_MATCH.value
    PROVIDER_DENIED_ACCESS = ErrorDetail.PROVIDER_DENIED_ACCESS.value
    NOT_LOGGED_IN = ErrorDetail.NOT_LOGGED_IN.value
    NOT_ORG_MEMBER = ErrorDetail.NOT_ORG_MEMBER.value
    NOT_ORG_ADMIN = ErrorDetail.NOT_ORG_ADMIN.value


class AvailableMethod(BaseModel):
    method: AvailableMethodType
    website: str | None = None
    website_token: str | None = None
    dns_domain: str | None = None
    dns_record_name: str | None = None
    dns_token: str | None = None
    login_provider: LoginProvider | None = None
    login_name: str | None = None
    login_is_organization: bool | None = None
    login_status: AvailableLoginMethodStatus | None = None


class AvailableMethods(BaseModel):
    methods: list[AvailableMethod] | None = None
    detail: str | None = None


@router.get(
    "/{app_id}/available-methods",
    status_code=200,
    response_model=AvailableMethods,
    response_model_exclude_none=True,
    tags=["verification"],
    responses={
        200: {"model": AvailableMethods},
        401: {"description": "Unauthorized"},
        404: {"description": "App not found"},
        500: {"description": "Internal server error"},
    },
)
@cache.no_store
def get_available_methods(
    login: LoggedInDep,
    app_id: str = Path(
        min_length=6,
        max_length=255,
        pattern=r"^[A-Za-z_][\w\-\.]+$",
        examples=["org.gnome.Glade"],
    ),
    new_app: bool = False,
):
    """Gets the ways an app may be verified."""

    _check_app_id(app_id, new_app, login)

    methods = []

    domain, _ = _get_domain_name(app_id)

    if domain:
        with get_db("replica") as db:
            verification = models.AppVerification.by_app_and_user(
                db, app_id, login.user
            )
        if (
            verification is not None
            and not verification.verified
            and verification.method in DOMAIN_VERIFICATION_METHODS
            and verification.token is not None
        ):
            token = verification.token
        else:
            token = None

        methods.extend(
            [
                AvailableMethod(
                    method=AvailableMethodType.WEBSITE,
                    website=domain,
                    website_token=token,
                ),
                AvailableMethod(
                    method=AvailableMethodType.DNS,
                    dns_domain=domain,
                    dns_record_name=_get_dns_record_name(app_id),
                    dns_token=token,
                ),
            ]
        )

    if _get_provider_username(app_id) is not None:
        available_method = _check_login_provider_verification(app_id, new_app, login)
        methods.append(available_method)

    return AvailableMethods(methods=methods)


def _verify_by_github(username: str, account) -> AvailableMethod:
    # For GitHub, we allow verifying by either user or organization. If it's by organization, the user must be an
    # admin of that organization.

    result = AvailableMethod(
        method=AvailableMethodType.LOGIN_PROVIDER,
        login_provider=LoginProvider.GITHUB,
        login_name=username,
    )

    with get_db("replica") as db:
        account = models.GithubAccount.by_user(db, account)

    if account is None or account.login is None:
        result.login_status = AvailableLoginMethodStatus.NOT_LOGGED_IN
        return result

    try:
        gh = github.Github(account.token)

        try:
            user = gh.get_user(username)
        except UnknownObjectException:
            result.login_status = AvailableLoginMethodStatus.USER_DOES_NOT_EXIST
            return result

        if user.type == "User":
            result.login_is_organization = False

            # Verify the username matches. We use .lower() because GitHub usernames are case insensitive.
            if account.login.lower() != username.lower():
                result.login_status = AvailableLoginMethodStatus.USERNAME_DOES_NOT_MATCH
                return result

            result.login_status = AvailableLoginMethodStatus.READY
            return result

        elif user.type == "Organization":
            result.login_is_organization = True

            # Verify the current user is an admin of this organization
            try:
                membership = gh.get_user(account.login).get_organization_membership(
                    username
                )
            except github.GithubException as e:
                if e.status == 403 or e.status == 401:
                    result.login_status = (
                        AvailableLoginMethodStatus.PROVIDER_DENIED_ACCESS
                    )
                    return result
                elif e.status == 404:
                    result.login_status = AvailableLoginMethodStatus.NOT_ORG_MEMBER
                    return result
                else:
                    raise HTTPException(
                        status_code=500, detail=ErrorDetail.PROVIDER_ERROR
                    )

            if membership.role != "admin":
                result.login_status = AvailableLoginMethodStatus.NOT_ORG_ADMIN
                return result

            result.login_status = AvailableLoginMethodStatus.READY
            return result
        else:
            raise HTTPException(status_code=500, detail=ErrorDetail.PROVIDER_ERROR)
    except github.GithubException:
        raise HTTPException(status_code=500, detail=ErrorDetail.PROVIDER_ERROR)


def _verify_by_gitlab(username: str, account, model, provider, url) -> AvailableMethod:
    """Checks verification using a GitLab instance. If username is a group, the user must have owner, maintainer or
    developer access to that group. Returns True if the username is a group, returns False if it is a regular user,
    and raises an exception if verification fails."""

    result = AvailableMethod(
        method=AvailableMethodType.LOGIN_PROVIDER,
        login_provider=provider,
        login_name=username,
    )

    with get_db("replica") as db:
        account = model.by_user(db, account)

    if account is None:
        result.login_status = AvailableLoginMethodStatus.NOT_LOGGED_IN
        return result

    # If the username matches, return immediately. We use .lower() because GitLab usernames are case insensitive.
    if account.login.lower() == username.lower():
        result.login_status = AvailableLoginMethodStatus.READY
        return result

    try:
        access_token = refresh_oauth_token(account)
    except HTTPException:
        raise HTTPException(status_code=500, detail=ErrorDetail.PROVIDER_ERROR)
    if access_token is None:
        raise HTTPException(status_code=500, detail=ErrorDetail.PROVIDER_ERROR)

    gl = gitlab.Gitlab(url)

    # Does the username refer to a user or a group?
    matching_users = gl.users.list(username=username)
    if len(matching_users) == 1:
        result.login_is_organization = False
        result.login_status = AvailableLoginMethodStatus.USERNAME_DOES_NOT_MATCH
        return result

    try:
        gl.groups.get(username)
    except gitlab.GitlabError:
        # Group does not exist. Either it's private or it's a user.
        result.login_status = AvailableLoginMethodStatus.USERNAME_DOES_NOT_MATCH
        return result

    # python-gitlab does not support the userinfo endpoint AFAICT, so we have to do it manually.
    r = http_client.get(
        url + "/oauth/userinfo",
        headers={"Authorization": "Bearer " + access_token},
    )

    if r.status_code != 200:
        raise HTTPException(status_code=500, detail=ErrorDetail.PROVIDER_ERROR)

    userinfo = r.json()

    result.login_is_organization = True

    # Must be owner or maintainer of the group
    if (groups := userinfo.get("https://gitlab.org/claims/groups/owner")) and (
        username.lower() in [group.lower() for group in groups]
    ):
        result.login_status = AvailableLoginMethodStatus.READY
        return result

    if (groups := userinfo.get("https://gitlab.org/claims/groups/maintainer")) and (
        username.lower() in [group.lower() for group in groups]
    ):
        result.login_status = AvailableLoginMethodStatus.READY
        return result

    if (groups := userinfo.get("https://gitlab.org/claims/groups/developer")) and (
        username.lower() in [group.lower() for group in groups]
    ):
        result.login_status = AvailableLoginMethodStatus.READY
        return result

    result.login_status = AvailableLoginMethodStatus.NOT_ORG_MEMBER
    return result


def _check_login_provider_verification(
    app_id: str, new_app: bool, login: LoggedInInformation
) -> AvailableMethod:
    _check_app_id(app_id, new_app, login)

    provider_username = _get_provider_username(app_id)
    if provider_username is None:
        raise HTTPException(status_code=400, detail=ErrorDetail.INVALID_METHOD)

    (provider, username) = provider_username

    if provider == LoginProvider.GITHUB:
        return _verify_by_github(username, login.user)
    elif provider == LoginProvider.GITLAB:
        return _verify_by_gitlab(
            username,
            login.user,
            models.GitlabAccount,
            LoginProvider.GITLAB,
            "https://gitlab.com",
        )
    elif provider == LoginProvider.GNOME_GITLAB:
        return _verify_by_gitlab(
            username,
            login.user,
            models.GnomeAccount,
            LoginProvider.GNOME_GITLAB,
            _GNOME_GITLAB_ORIGIN,
        )
    elif provider == LoginProvider.KDE_GITLAB:
        return _verify_by_gitlab(
            username,
            login.user,
            models.KdeAccount,
            LoginProvider.KDE_GITLAB,
            "https://invent.kde.org",
        )
    else:
        raise HTTPException(status_code=500)


def _require_direct_upload_permission(
    user: models.FlathubUser,
) -> models.FlathubUser:
    with get_db("replica") as db:
        user = db.session.merge(user)
        if user.permissions().isdisjoint(
            {"direct-upload", models.MANAGE_APPS_PERMISSION}
        ):
            raise HTTPException(status_code=403, detail=ErrorDetail.NOT_UPLOADER)
    return user


def _create_direct_upload_app(user: models.FlathubUser, app_id: str):
    with get_db("writer") as db:
        require_oauth_upgrade(db, user)
    user = _require_direct_upload_permission(user)

    direct_upload_app = models.DirectUploadApp(app_id=app_id)
    with get_db("writer") as db:
        db.session.add(direct_upload_app)
        db.session.flush()
        app_developer = models.DirectUploadAppDeveloper(
            app_id=direct_upload_app.id, developer_id=user.id, is_primary=True
        )
        db.session.add(app_developer)


@router.post(
    "/{app_id}/verify-by-login-provider",
    status_code=200,
    tags=["verification"],
    responses={
        200: {"description": "Successfully verified"},
        401: {"description": "Unauthorized"},
        403: {
            "description": "Forbidden - verification method not available or not authorized"
        },
        404: {"description": "App not found"},
        422: {"description": "Validation error"},
        500: {"description": "Internal server error"},
    },
)
async def verify_by_login_provider(
    login: LoggedInDep,
    app_id: str = Path(
        min_length=6,
        max_length=255,
        pattern=r"^[A-Za-z_][\w\-\.]+$",
        examples=["org.gnome.Glade"],
    ),
    new_app: bool = False,
) -> ErrorReturn | None:
    """If the current account is eligible to verify the given account via SSO, and the app is not already verified by
    someone else, marks the app as verified."""

    available_method = _check_login_provider_verification(app_id, new_app, login)

    if available_method.login_status != AvailableLoginMethodStatus.READY:
        match available_method.login_status:
            case AvailableLoginMethodStatus.NOT_LOGGED_IN:
                status_code = 401
            case (
                AvailableLoginMethodStatus.USERNAME_DOES_NOT_MATCH
                | AvailableLoginMethodStatus.NOT_ORG_MEMBER
                | AvailableLoginMethodStatus.NOT_ORG_ADMIN
                | AvailableLoginMethodStatus.PROVIDER_DENIED_ACCESS
            ):
                status_code = 403
            case AvailableLoginMethodStatus.USER_DOES_NOT_EXIST:
                status_code = 400
            case _:
                status_code = 500

        raise HTTPException(
            status_code=status_code, detail=available_method.login_status
        )

    verification = models.AppVerification(
        app_id=app_id,
        account=login.user.id,
        method="login_provider",
        verified=True,
        verified_timestamp=func.now(),
        login_is_organization=available_method.login_is_organization,
    )
    with get_db("writer") as db:
        require_oauth_upgrade(db, login.user)
        db.session.merge(verification)

        if new_app:
            _create_direct_upload_app(login.user, app_id)

        _cleanup_stale_verifications(db, app_id, login.user.id)
        db.session.commit()

    if not new_app:
        worker.republish_app.send(app_id)
        await cache.mark_stale_by_pattern("cache:endpoint:get_verification_status:*")


class LinkResponse(BaseModel):
    link: str


@router.get(
    "/request-organization-access/github",
    response_model=LinkResponse,
    tags=["verification"],
    responses={
        200: {"model": LinkResponse},
        500: {"description": "Internal server error"},
    },
)
def request_organization_access_github():
    """Returns the URL to request access to the organization so we can verify the user's membership."""
    return LinkResponse(
        link=f"https://github.com/settings/connections/applications/{config.settings.github_client_id}"
    )


class WebsiteVerificationToken(BaseModel):
    domain: str
    token: str


class DnsVerificationToken(BaseModel):
    domain: str
    record_name: str
    token: str


DOMAIN_VERIFICATION_METHODS = frozenset({"website", "dns"})


def _get_or_create_domain_verification_token(
    app_id: str,
    user: models.FlathubUser,
    method: Literal["website", "dns"],
) -> str:
    with get_db("replica") as db:
        verification = models.AppVerification.by_app_and_user(db, app_id, user)

    if (
        verification is not None
        and not verification.verified
        and verification.method in DOMAIN_VERIFICATION_METHODS
        and verification.token is not None
    ):
        return verification.token

    token = str(uuid4())
    verification = models.AppVerification(
        app_id=app_id,
        account=user.id,
        method=method,
        verified=False,
        token=token,
    )
    with get_db("writer") as db:
        db.session.merge(verification)
        db.session.commit()

    return token


def _mark_domain_verified(
    db,
    app_id: str,
    user: models.FlathubUser,
    token: str,
    method: Literal["website", "dns"],
):
    locked = (
        db.session.query(models.AppVerification)
        .filter_by(app_id=app_id, account=user.id)
        .with_for_update()
        .first()
    )
    if locked is None or locked.token != token:
        raise HTTPException(status_code=400, detail=ErrorDetail.MUST_SET_UP_FIRST)

    locked.method = method
    locked.verified = True
    locked.verified_timestamp = func.now()


@router.post(
    "/{app_id}/setup-website-verification",
    status_code=200,
    response_model=WebsiteVerificationToken,
    tags=["verification"],
    responses={
        200: {"model": WebsiteVerificationToken},
        401: {"description": "Unauthorized"},
        403: {"description": "Forbidden - verification method not available"},
        404: {"description": "App not found"},
        422: {"description": "Validation error"},
        500: {"description": "Internal server error"},
    },
)
@cache.no_store
def setup_website_verification(
    login: LoggedInDep,
    app_id: str = Path(
        min_length=6,
        max_length=255,
        pattern=r"^[A-Za-z_][\w\-\.]+$",
        examples=["org.gnome.Glade"],
    ),
    new_app: bool = False,
):
    """Creates a token for the user to verify the app via website."""

    _check_app_id(app_id, new_app, login)

    domain, _ = _get_domain_name(app_id)
    if domain is None:
        raise HTTPException(status_code=400, detail=ErrorDetail.INVALID_METHOD)

    token = _get_or_create_domain_verification_token(
        app_id, login.user, method="website"
    )
    return WebsiteVerificationToken(domain=domain, token=token)


@router.post(
    "/{app_id}/confirm-website-verification",
    status_code=200,
    response_model=WebsiteVerificationResult,
    response_model_exclude_none=True,
    tags=["verification"],
    responses={
        200: {"model": WebsiteVerificationResult},
        401: {"description": "Unauthorized"},
        403: {"description": "Forbidden - verification failed"},
        404: {"description": "App not found"},
        422: {"description": "Validation error"},
        500: {"description": "Internal server error"},
    },
)
async def confirm_website_verification(
    login: LoggedInDep,
    check: Annotated[CheckWebsiteVerification, Depends(CheckWebsiteVerification)],
    app_id: str = Path(
        min_length=6,
        max_length=255,
        pattern=r"^[A-Za-z_][\w\-\.]+$",
        examples=["org.gnome.Glade"],
    ),
    new_app: bool = False,
):
    """Checks website verification, and if it succeeds, marks the app as verified for the current account."""

    _check_app_id(app_id, new_app, login)

    with get_db("replica") as db:
        verification = models.AppVerification.by_app_and_user(db, app_id, login.user)

    if (
        verification is None
        or verification.method not in DOMAIN_VERIFICATION_METHODS
        or verification.token is None
    ):
        raise HTTPException(status_code=400, detail=ErrorDetail.MUST_SET_UP_FIRST)

    result = check(app_id, verification.token)

    if result.verified:
        if new_app:
            _create_direct_upload_app(login.user, app_id)

        with get_db("writer") as db:
            require_oauth_upgrade(db, login.user)
            _mark_domain_verified(db, app_id, login.user, verification.token, "website")
            _cleanup_stale_verifications(db, app_id, login.user.id)
            db.session.commit()

        if not new_app:
            worker.republish_app.send(app_id)
            await cache.mark_stale_by_pattern(
                "cache:endpoint:get_verification_status:*"
            )

    return result


@router.post(
    "/{app_id}/setup-dns-verification",
    status_code=200,
    response_model=DnsVerificationToken,
    tags=["verification"],
    responses={
        200: {"model": DnsVerificationToken},
        401: {"description": "Unauthorized"},
        403: {"description": "Forbidden - verification method not available"},
        404: {"description": "App not found"},
        422: {"description": "Validation error"},
        500: {"description": "Internal server error"},
    },
)
@cache.no_store
def setup_dns_verification(
    login: LoggedInDep,
    app_id: str = Path(
        min_length=6,
        max_length=255,
        pattern=r"^[A-Za-z_][\w\-\.]+$",
        examples=["org.gnome.Glade"],
    ),
    new_app: bool = False,
):
    """Creates a token for the user to verify the app via DNS."""

    _check_app_id(app_id, new_app, login)

    domain, _ = _get_domain_name(app_id)
    record_name = _get_dns_record_name(app_id)
    if domain is None or record_name is None:
        raise HTTPException(status_code=400, detail=ErrorDetail.INVALID_METHOD)

    token = _get_or_create_domain_verification_token(app_id, login.user, method="dns")
    return DnsVerificationToken(domain=domain, record_name=record_name, token=token)


@router.post(
    "/{app_id}/confirm-dns-verification",
    status_code=200,
    response_model=DnsVerificationResult,
    response_model_exclude_none=True,
    tags=["verification"],
    responses={
        200: {"model": DnsVerificationResult},
        401: {"description": "Unauthorized"},
        403: {"description": "Forbidden - verification failed"},
        404: {"description": "App not found"},
        422: {"description": "Validation error"},
        500: {"description": "Internal server error"},
    },
)
async def confirm_dns_verification(
    login: LoggedInDep,
    check: Annotated[CheckDnsVerification, Depends(CheckDnsVerification)],
    app_id: str = Path(
        min_length=6,
        max_length=255,
        pattern=r"^[A-Za-z_][\w\-\.]+$",
        examples=["org.gnome.Glade"],
    ),
    new_app: bool = False,
):
    """Checks DNS verification, and marks the app as verified on success."""

    _check_app_id(app_id, new_app, login)

    with get_db("replica") as db:
        verification = models.AppVerification.by_app_and_user(db, app_id, login.user)

    if (
        verification is None
        or verification.method not in DOMAIN_VERIFICATION_METHODS
        or verification.token is None
    ):
        raise HTTPException(status_code=400, detail=ErrorDetail.MUST_SET_UP_FIRST)

    result = await check(app_id, verification.token)

    if result.verified:
        if new_app:
            _create_direct_upload_app(login.user, app_id)

        with get_db("writer") as db:
            require_oauth_upgrade(db, login.user)
            _mark_domain_verified(db, app_id, login.user, verification.token, "dns")
            _cleanup_stale_verifications(db, app_id, login.user.id)
            db.session.commit()

        if not new_app:
            worker.republish_app.send(app_id)
            await cache.mark_stale_by_pattern(
                "cache:endpoint:get_verification_status:*"
            )

    return result


@router.post(
    "/{app_id}/unverify",
    status_code=204,
    tags=["verification"],
    responses={
        204: {"description": "Successfully unverified"},
        401: {"description": "Unauthorized"},
        403: {"description": "Forbidden - not app author"},
        404: {"description": "App not found"},
        422: {"description": "Validation error"},
        500: {"description": "Internal server error"},
    },
)
async def unverify(
    http_request: Request,
    login: LoggedInDep,
    app_id: str = Path(
        min_length=6,
        max_length=255,
        pattern=r"^[A-Za-z_][\w\-\.]+$",
        examples=["org.gnome.Glade"],
    ),
):
    """If the current account has verified the given app, mark it as no longer verified."""

    with get_db("replica") as db:
        user = db.session.merge(login.user)
        can_modify_users = "modify-users" in user.permissions()
        is_app_author = app_id in user.dev_flatpaks(db)

    if not (can_modify_users or is_app_author):
        raise HTTPException(status_code=404)

    existing = _get_existing_verification(app_id)
    if existing is None:
        raise HTTPException(status_code=404)

    # At this point, the logged in user is one of:
    #
    #   - app author ONLY
    #   - app author AND modify-users
    #   - modify-users ONLY
    #
    # Having modify-users should bypass all restrictions even if they
    # happen to be an app author. So we use the negation of
    # can_modify_users to guard the checks for app authors ONLY.

    if not can_modify_users:
        if existing.method == "manual":
            raise HTTPException(status_code=403, detail=ErrorDetail.BLOCKED_BY_ADMINS)
        if existing.account != login.user.id:
            raise HTTPException(status_code=403, detail=ErrorDetail.NOT_APP_DEVELOPER)

    with get_db("writer") as db:
        verification = db.session.merge(existing)
        db.session.delete(verification)
        revoked_user_id = existing.account
        prior_method = existing.method
        db.session.commit()

    audit_log.enqueue_audit_log(
        http_request,
        login.user.id,
        models.AuditEventType.VERIFICATION_REVOKED,
        target_user_id=revoked_user_id,
        details={"app_id": app_id, "prior_method": prior_method},
    )

    worker.republish_app.send(app_id)
    await cache.mark_stale_by_pattern("cache:endpoint:get_verification_status:*")


@router.post(
    "/{app_id}/switch_to_direct_upload",
    status_code=204,
    tags=["verification"],
    responses={
        204: {"description": "Successfully switched to direct upload"},
        401: {"description": "Unauthorized"},
        403: {"description": "Forbidden - not app author"},
        404: {"description": "App not found"},
        422: {"description": "Validation error"},
        500: {"description": "Internal server error"},
    },
)
def switch_to_direct_upload(
    login: AppAuthorDep,
    app_id: str = Path(
        min_length=6,
        max_length=255,
        pattern=r"^[A-Za-z_][\w\-\.]+$",
        examples=["org.gnome.Glade"],
    ),
):
    if is_appid_runtime(app_id):
        # Runtimes must be provisioned by an administrator, not self-registered.
        raise HTTPException(status_code=403, detail=ErrorDetail.IS_RUNTIME)

    with get_db("replica") as db:
        is_direct_upload = models.DirectUploadApp.by_app_id(db, app_id) is not None

    if is_direct_upload:
        return

    is_verified = _get_existing_verification(app_id)
    if is_verified and not is_direct_upload:
        with get_db("writer") as db:
            _create_direct_upload_app(login.user, app_id)
            _archive_github_repo(app_id)
            db.session.commit()


@router.post(
    "/{app_id}/archive",
    status_code=204,
    tags=["verification"],
    responses={
        204: {"description": "Successfully archived"},
        401: {"description": "Unauthorized"},
        403: {"description": "Forbidden - not app author"},
        404: {"description": "App not found"},
        422: {"description": "Validation error"},
        500: {"description": "Internal server error"},
    },
)
def archive(
    request: ArchiveRequest,
    login: AppAuthorDep,
    app_id: str = Path(
        min_length=6,
        max_length=255,
        pattern=r"^[A-Za-z_][\w\-\.]+$",
        examples=["org.gnome.Glade"],
    ),
):
    if is_appid_runtime(app_id):
        raise HTTPException(
            status_code=403,
            detail=ErrorDetail.RUNTIME_CANNOT_BE_ARCHIVED,
        )
    with get_db("replica") as db:
        if models.RuntimeScope.by_app_id(db, app_id) is not None:
            raise HTTPException(
                status_code=403,
                detail=ErrorDetail.RUNTIME_CANNOT_BE_ARCHIVED,
            )
        direct_upload_app = models.DirectUploadApp.by_app_id(db, app_id)

    if direct_upload_app is not None:
        _require_direct_upload_permission(login.user)

    if not config.settings.flat_manager_api:
        raise HTTPException(
            status_code=500,
            detail=ErrorDetail.FLAT_MANAGER_NOT_CONFIGURED,
        )

    with get_db("replica") as db:
        upload_tokens = models.UploadToken.by_app_id(db, app_id)
    flat_manager_jwt = utils.create_flat_manager_token(
        "revoke_upload_token", ["tokenmanagement"], sub=""
    )
    for token in upload_tokens:
        response = http_client.post(
            config.settings.flat_manager_api + "/api/v1/tokens/revoke",
            headers={"Authorization": flat_manager_jwt},
            json={"token_ids": [jti(token)]},
        )

        if not response.is_success:
            raise HTTPException(status_code=500)
        token.revoked = True
        with get_db("writer") as db:
            db.session.merge(token)
            db.session.commit()

    with get_db("replica") as db:
        direct_upload_app = models.DirectUploadApp.by_app_id(db, app_id)
        if direct_upload_app and direct_upload_app.archived:
            return

    if direct_upload_app is not None:
        with get_db("writer") as db:
            direct_upload_app = db.session.merge(direct_upload_app)
            direct_upload_app.archived = True

    if not direct_upload_app:
        gh_repo_changed = _archive_github_repo(app_id)
        if not gh_repo_changed:
            return

    worker.republish_app.send(app_id, request.endoflife, request.endoflife_rebase)


@router.post(
    "/{app_id}/manual-verification",
    status_code=200,
    response_model=VerificationStatusManual,
    tags=["verification"],
    responses={
        200: {"model": VerificationStatusManual},
        401: {"description": "Unauthorized"},
        403: {"description": "Forbidden - not modify-users"},
        404: {"description": "App not found"},
        409: {"description": "Conflict - app is already verified"},
        422: {"description": "Validation error"},
        500: {"description": "Internal server error"},
    },
)
async def manual_verification(
    http_request: Request,
    login: ModifyUsersDep,
    app_id: str = Path(
        min_length=6,
        max_length=255,
        pattern=r"^[A-Za-z_][\w\-\.]+$",
        examples=["org.gnome.Glade"],
    ),
) -> VerificationStatusManual:

    with get_db("replica") as db:
        if not models.App.by_appid(db, app_id):
            raise HTTPException(status_code=404)

    existing = _get_existing_verification(app_id)
    if existing is not None and existing.verified:
        raise HTTPException(status_code=409, detail=ErrorDetail.APP_ALREADY_VERIFIED)

    now = datetime.now(UTC)

    verification = models.AppVerification(
        app_id=app_id,
        account=login.user.id,
        method="manual",
        verified=True,
        verified_timestamp=now,
    )
    with get_db("writer") as db:
        db.session.merge(verification)
        _cleanup_stale_verifications(db, app_id, login.user.id)
        db.session.commit()

    audit_log.enqueue_audit_log(
        http_request,
        login.user.id,
        models.AuditEventType.VERIFICATION_GRANTED,
        details={"app_id": app_id, "method": "manual"},
    )

    worker.republish_app.send(app_id)
    await cache.mark_stale_by_pattern("cache:endpoint:get_verification_status:*")

    return VerificationStatusManual(
        verified=True,
        timestamp=str(int(now.timestamp())),
        method=VerificationMethod.MANUAL,
    )


def register_to_app(app: FastAPI):
    """
    Register the login and authentication flows with the FastAPI application

    This also enables session middleware and the database middleware
    """
    app.include_router(router)

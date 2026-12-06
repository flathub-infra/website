import asyncio
import concurrent.futures
import copy
import datetime
import json
import logging
from collections import defaultdict
from collections.abc import Mapping
from typing import Literal, TypedDict, cast
from urllib.parse import urlparse, urlunparse

import httpx
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app import utils

from . import config, database, models, schemas, search, stats_db
from .country_population import get_country_population
from .database import get_db as stats_get_db
from .trending import calculate_trending_score as _calculate_trending_score
from .types import JSONValue, is_json_object
from .year_in_review_favorites import (
    FIRST_FAVORITES_YEAR,
    favorite_charts,
    has_published_favorites,
)

logger = logging.getLogger(__name__)


class StatsFromServer(TypedDict):
    countries: dict[str, int]
    date: datetime.date
    delta_downloads: int
    downloads: int
    updates: int
    flatpak_versions: dict[str, int]
    os_flatpak_versions: dict[str, dict[str, int]]
    os_versions: dict[str, int]
    ostree_versions: dict[str, int]
    ref_by_country: dict[str, dict[str, list[int]]]
    ref_by_os_version: dict[str, dict[str, list[int]]]
    refs: dict[str, dict[str, list[int]]]


FIRST_STATS_DATE = datetime.date(2018, 4, 29)
# Daily files absent from the stable download statistics archive.
KNOWN_STATS_GAPS = {
    datetime.date(2018, 6, 19),
    *(datetime.date(2018, 11, day) for day in range(20, 28)),
    datetime.date(2018, 12, 9),
    datetime.date(2018, 12, 10),
}


# Download thresholds for filtering meaningful statistics
# Used to exclude apps/categories with insufficient downloads from various calculations
MINIMAL_USAGE_THRESHOLD = (
    500  # Minimum downloads to indicate real usage (for hidden gems)
)
MEANINGFUL_DOWNLOADS_THRESHOLD = (
    1000  # Standard threshold for meaningful download counts
)
HIGH_DOWNLOADS_THRESHOLD = (
    5000  # Higher threshold for stricter filtering (percentage growth)
)
MINIMUM_GEM_THRESHOLD = 1000  # Minimum threshold for hidden gems calculation
NOT_DISTROS = [
    "",
    "unknown",
    "org.freedesktop.Platform",
    "org.freedesktop.Sdk",
    "org.freedesktop.platform",
    "org.gnome.Platform",
    "org.gnome.Sdk",
    "org.kde.Platform",
    "org.kde.Sdk",
]
MAX_DISTROS_IN_RESPONSE = 20
DISTRO_NAMES = {
    "almalinux": "AlmaLinux",
    "altlinux": "ALT Linux",
    "arch": "Arch Linux",
    "archarm": "Arch Linux ARM",
    "artix": "Artix Linux",
    "aurora": "Aurora",
    "bazzite": "Bazzite",
    "biglinux": "BigLinux",
    "bluefin": "Bluefin",
    "bluefin-dakota": "Bluefin Dakota",
    "cachyos": "CachyOS",
    "centos": "CentOS Stream",
    "debian": "Debian",
    "elementary": "elementary OS",
    "eln": "Fedora ELN",
    "endeavouros": "EndeavourOS",
    "fedora": "Fedora",
    "fedora-asahi-remix": "Fedora Asahi Remix",
    "garuda": "Garuda Linux",
    "gentoo": "Gentoo",
    "hummingbird": "Fedora Hummingbird",
    "kali": "Kali Linux",
    "kde-linux": "KDE Linux",
    "linuxmint": "Linux Mint",
    "manjaro": "Manjaro",
    "neon": "KDE neon",
    "nixos": "NixOS",
    "nobara": "Nobara",
    "omarchy": "Omarchy",
    "opensuse-leap": "openSUSE Leap",
    "opensuse-slowroll": "openSUSE Slowroll",
    "opensuse-tumbleweed": "openSUSE Tumbleweed",
    "org.gnome.os": "GNOME OS",
    "pika": "PikaOS",
    "pop": "Pop!_OS",
    "rhel": "Red Hat Enterprise Linux",
    "secureblue": "secureblue",
    "solus": "Solus",
    "steamos": "SteamOS",
    "tuxedo": "TUXEDO OS",
    "ubuntu": "Ubuntu",
    "ultramarine": "Ultramarine Linux",
    "vanilla": "Vanilla OS",
    "void": "Void Linux",
    "zorin": "Zorin OS",
}


def _get_stats_for_date(
    date: datetime.date, session: httpx.Client | None = None, *, use_cache: bool = True
) -> StatsFromServer | None:
    now = utils.utcnow().replace(tzinfo=datetime.UTC)
    cached = stats_db.load_day(date)
    if use_cache and cached is not None:
        payload, fetched_at = cached
        stable_at = datetime.datetime.combine(
            date + datetime.timedelta(days=2), datetime.time.min, tzinfo=datetime.UTC
        )
        stable = date <= now.date() - datetime.timedelta(days=2)
        fresh = now - fetched_at < datetime.timedelta(hours=4)
        if (not stable or fetched_at >= stable_at) and (
            date <= now.date() - datetime.timedelta(days=7) or fresh
        ):
            return cast("StatsFromServer", payload)
    url = urlparse(config.settings.stats_baseurl + date.strftime("/%Y/%m/%d.json"))
    if url.scheme == "file":
        try:
            with open(url.path) as stats_file:
                payload = json.load(stats_file)
        except FileNotFoundError:
            return None
    else:
        if session is None:
            with httpx.Client() as client:
                response = client.get(urlunparse(url), timeout=30.0)
        else:
            response = session.get(urlunparse(url), timeout=30.0)
        if response.status_code == 404:
            return None
        response.raise_for_status()
        payload = response.json()
    stats_db.save_day(date, payload, utils.utcnow().replace(tzinfo=datetime.UTC))
    return payload


def _import_source_dates() -> None:
    today = utils.utcnow().date()
    known = stats_db.known_dates(FIRST_STATS_DATE, today)
    stale = stats_db.stale_dates(FIRST_STATS_DATE, today - datetime.timedelta(days=2))
    dates = [
        FIRST_STATS_DATE + datetime.timedelta(days=i)
        for i in range((today - FIRST_STATS_DATE).days + 1)
    ]
    dates = [
        date
        for date in dates
        if date not in known
        or date in stale
        or date >= today - datetime.timedelta(days=7)
    ]
    with (
        httpx.Client() as client,
        concurrent.futures.ThreadPoolExecutor(max_workers=4) as executor,
    ):
        for offset in range(0, len(dates), 4):
            futures = {
                executor.submit(_get_stats_for_date, date, client): date
                for date in dates[offset : offset + 4]
            }
            for future in concurrent.futures.as_completed(futures):
                try:
                    future.result()
                except Exception:
                    logger.exception("Failed to fetch stats for %s", futures[future])
                    raise
    if config.settings.force_recompute_stats:
        stats_db.rebuild_refs()


def get_category_totals():
    categories = []
    category_totals = search.search_apps_post(
        search.SearchQuery(query="", filters=None), "en"
    )

    if (
        category_totals is None
        or category_totals.facetDistribution is None
        or "main_categories" not in category_totals.facetDistribution
    ):
        return categories

    for category, count in category_totals.facetDistribution["main_categories"].items():
        categories.append(
            {
                "category": category,
                "count": count,
            }
        )

    return categories


def get_distro_name(distro: str) -> str:
    return DISTRO_NAMES.get(distro, distro.replace("-", " ").title())


def format_distro_installs(
    per_distro: dict[str, int],
) -> tuple[list[dict[str, str | int]], int]:
    distros = sorted(per_distro.items(), key=lambda item: -item[1])
    top = [
        {"id": distro, "name": get_distro_name(distro), "installs": installs}
        for distro, installs in distros[:MAX_DISTROS_IN_RESPONSE]
    ]
    return top, sum(installs for _, installs in distros[MAX_DISTROS_IN_RESPONSE:])


def get_installs_by_ids(ids: list[str]):
    result = defaultdict()
    for app_id in ids:
        app_stats = database.get_json_key(f"app_stats:{app_id}")
        if app_stats is None:
            continue

        if "installs_per_day" in app_stats:
            app_stats["installs_per_day"] = dict(
                sorted(app_stats["installs_per_day"].items())
            )

        app_stats["id"] = app_id
        result[app_id] = app_stats
    return result


def _calculate_quality_passed_ratio(app_quality_status) -> float:
    if app_quality_status is None:
        return 0.0
    total = (
        app_quality_status.passed
        + app_quality_status.not_passed
        + app_quality_status.unrated
    )
    return app_quality_status.passed / total if total > 0 else 0.0


def _source_rows(sqldb, start, end):
    return sqldb.execute(
        text("""
        SELECT date, data - 'refs' - 'ref_by_country' - 'ref_by_os_version'
        FROM stats_daily WHERE date BETWEEN :start AND :end ORDER BY date
    """).execution_options(stream_results=True),
        {"start": start, "end": end},
    ).yield_per(64)


def _global_data(sqldb, app_count):
    today = utils.utcnow().date()
    versions_start = today - datetime.timedelta(days=31)
    versions_end = today - datetime.timedelta(days=2)
    series = {
        "downloads_per_day": {},
        "updates_per_day": {},
        "delta_downloads_per_day": {},
    }
    countries = defaultdict(int)
    os_versions, flatpak_versions = defaultdict(int), defaultdict(int)
    os_flatpak_versions = defaultdict(lambda: defaultdict(int))
    for date, data in _source_rows(sqldb, FIRST_STATS_DATE, today):
        for field, target in (
            ("downloads", "downloads_per_day"),
            ("updates", "updates_per_day"),
            ("delta_downloads", "delta_downloads_per_day"),
        ):
            if data.get(field) is not None:
                series[target][date.isoformat()] = data[field]
        for country, count in (data.get("countries") or {}).items():
            countries[country] += count
        if versions_start <= date <= versions_end:
            for field, target in (
                ("os_versions", os_versions),
                ("flatpak_versions", flatpak_versions),
            ):
                reported = data.get(field) or {}
                for version, count in reported.items():
                    target[version] += count
                unknown = sum((data.get("ostree_versions") or {}).values()) - sum(
                    reported.values()
                )
                if unknown > 0:
                    target["unknown"] += unknown
            for os_version, versions in (data.get("os_flatpak_versions") or {}).items():
                for version, count in versions.items():
                    os_flatpak_versions[os_version][version] += count
    result = {
        "totals": {
            "downloads": sum(series["downloads_per_day"].values()),
            "number_of_apps": app_count,
            "verified_apps": search.get_number_of_verified_apps(),
        },
        "countries": dict(countries),
        **series,
        "category_totals": get_category_totals(),
        "os_versions": dict(os_versions),
        "flatpak_versions": dict(flatpak_versions),
        "os_flatpak_versions": {
            key: dict(value) for key, value in os_flatpak_versions.items()
        },
    }
    if not is_json_object(result):
        raise TypeError("Statistics must be a JSON object")
    return result


def _put_global(sqldb, data):
    row = sqldb.get(models.StatsGlobal, 1)
    if row is None:
        row = models.StatsGlobal(
            id=1, data=data, computed_at=utils.utcnow().replace(tzinfo=datetime.UTC)
        )
        sqldb.add(row)
    else:
        row.data = data
        row.computed_at = utils.utcnow().replace(tzinfo=datetime.UTC)


def seed_global_snapshot() -> None:
    app_count = len(database.get_all_appids_for_frontend())
    with stats_get_db("writer") as sqldb:
        _put_global(sqldb, _global_data(sqldb, app_count))
        sqldb.commit()


def _date_windows(start, end):
    while start <= end:
        window_end = min(start + datetime.timedelta(days=29), end)
        yield start, window_end
        start = window_end + datetime.timedelta(days=1)


def _prepare_app_snapshot(sqldb, today):
    sqldb.execute(
        text("""
        CREATE TEMPORARY TABLE stats_app_daily_snapshot ON COMMIT DROP AS
        SELECT split_part(ref, '/', 1) AS app_id, date, sum(downloads - updates) AS installs
        FROM stats_daily_ref WHERE date <= :today
        GROUP BY split_part(ref, '/', 1), date
    """),
        {"today": today},
    )
    sqldb.execute(text("CREATE INDEX ON stats_app_daily_snapshot (app_id, date)"))
    sqldb.execute(
        text("""
        CREATE TEMPORARY TABLE stats_app_country_snapshot (
            app_id text NOT NULL, country text NOT NULL, installs numeric NOT NULL,
            PRIMARY KEY (app_id, country)
        ) ON COMMIT DROP
    """)
    )
    sqldb.execute(
        text("""
        CREATE TEMPORARY TABLE stats_app_distro_snapshot ON COMMIT DROP AS
        SELECT split_part(refs.key, '/', 1) AS app_id,
               split_part(versions.key, ';', 1) AS distro,
               coalesce(sum((versions.value->>0)::bigint - (versions.value->>1)::bigint), 0) AS installs
        FROM stats_daily d
        CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(d.data->'ref_by_os_version') = 'object' THEN d.data->'ref_by_os_version' ELSE '{}'::jsonb END) refs
        CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(refs.value) = 'object' THEN refs.value ELSE '{}'::jsonb END) versions
        WHERE d.date BETWEEN :start AND :today
          AND split_part(versions.key, ';', 1) <> ALL(:not_distros)
        GROUP BY 1, 2
    """),
        {
            "start": today - datetime.timedelta(days=29),
            "today": today,
            "not_distros": NOT_DISTROS,
        },
    )
    sqldb.execute(text("CREATE INDEX ON stats_app_distro_snapshot (app_id)"))
    stable = today - datetime.timedelta(days=2)
    for start, end in _date_windows(FIRST_STATS_DATE, stable):
        sqldb.execute(
            text("""
            INSERT INTO stats_app_country_snapshot (app_id, country, installs)
            SELECT split_part(refs.key, '/', 1), countries.key,
                   coalesce(sum((countries.value->>0)::bigint - (countries.value->>1)::bigint), 0)
            FROM stats_daily d
            CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(d.data->'ref_by_country') = 'object' THEN d.data->'ref_by_country' ELSE '{}'::jsonb END) refs
            CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(refs.value) = 'object' THEN refs.value ELSE '{}'::jsonb END) countries
            WHERE d.date BETWEEN :start AND :end
            GROUP BY split_part(refs.key, '/', 1), countries.key
            ON CONFLICT (app_id, country) DO UPDATE
            SET installs = stats_app_country_snapshot.installs + excluded.installs
        """),
            {"start": start, "end": end},
        )


def _app_batch(sqldb, ids, today) -> dict[str, models.AppStatsData]:
    stable = today - datetime.timedelta(days=2)
    result: dict[str, models.AppStatsData] = {
        app_id: {
            "installs_total": 0,
            "installs_last_month": 0,
            "installs_last_7_days": 0,
            "installs_per_day": {},
            "installs_per_country": {},
            "installs_per_distro": {},
            "installs_unreported_distro": 0,
        }
        for app_id in ids
    }
    rows = sqldb.execute(
        text("""
        SELECT app_id, date, installs FROM stats_app_daily_snapshot
        WHERE app_id = ANY(:ids) ORDER BY app_id, date
    """),
        {"ids": ids},
    ).yield_per(1000)
    for app_id, date, count in rows:
        count = int(count)
        item = result[app_id]
        item["installs_total"] += count
        if date >= today - datetime.timedelta(days=29):
            item["installs_last_month"] += count
        if date >= today - datetime.timedelta(days=6):
            item["installs_last_7_days"] += count
        if date <= stable:
            item["installs_per_day"][date.isoformat()] = count
    for item in result.values():
        if not item["installs_per_day"]:
            item["installs_total"] = 0
    rows = sqldb.execute(
        text("""
        SELECT app_id, country, installs FROM stats_app_country_snapshot
        WHERE app_id = ANY(:ids)
    """),
        {"ids": ids},
    ).yield_per(1000)
    for app_id, country, count in rows:
        result[app_id]["installs_per_country"][country] = int(count or 0)
    rows = sqldb.execute(
        text("""
        SELECT app_id, distro, installs FROM stats_app_distro_snapshot
        WHERE app_id = ANY(:ids) AND installs > 0
    """),
        {"ids": ids},
    ).yield_per(1000)
    for app_id, distro, count in rows:
        result[app_id]["installs_per_distro"][distro] = int(count)
    for item in result.values():
        item["installs_unreported_distro"] = max(
            item["installs_last_month"] - sum(item["installs_per_distro"].values()), 0
        )
    return result


def update(sqldb):
    _import_source_dates()
    today = utils.utcnow().date()
    stable = today - datetime.timedelta(days=2)
    _prepare_app_snapshot(sqldb, today)
    frontend = set(database.get_all_appids_for_frontend())
    app_ids = [
        row[0]
        for row in sqldb.execute(
            text("SELECT DISTINCT app_id FROM stats_app_daily_snapshot")
        )
    ]
    monthly_ids = {
        row[0]
        for row in sqldb.execute(
            text(
                "SELECT DISTINCT app_id FROM stats_app_daily_snapshot WHERE date >= :start"
            ),
            {"start": today - datetime.timedelta(days=29)},
        )
    }
    rebases = database.get_json_key("eol_rebase") or {}
    app_ids = sorted(set(app_ids) | set(rebases))
    present = set(app_ids)
    rebased: dict[str, models.AppStatsData] = {}
    for app_id, old_ids in rebases.items():
        sources = {app_id} | {
            old.removesuffix(":stable")
            for old in old_ids
            if old.removesuffix(":stable") in present
        }
        originals = _app_batch(sqldb, list(sources), today)
        item = copy.deepcopy(originals[app_id])
        for old in old_ids:
            old = old.removesuffix(":stable")
            if old not in originals:
                continue
            source = item if old == app_id else rebased.get(old, originals[old])
            item["installs_total"] += source["installs_total"]
            item["installs_last_month"] += source["installs_last_month"]
            item["installs_last_7_days"] += source["installs_last_7_days"]
            item["installs_unreported_distro"] += source["installs_unreported_distro"]
            for name, count in source["installs_per_distro"].items():
                item["installs_per_distro"][name] = (
                    item["installs_per_distro"].get(name, 0) + count
                )
            for name, count in source["installs_per_day"].items():
                item["installs_per_day"][name] = (
                    item["installs_per_day"].get(name, 0) + count
                )
            for name, count in source["installs_per_country"].items():
                item["installs_per_country"][name] = (
                    item["installs_per_country"].get(name, 0) + count
                )
        item["installs_per_day"] = dict(sorted(item["installs_per_day"].items()))
        rebased[app_id] = item
    quality = models.QualityModeration.by_appids_summarized(
        sqldb, list(frontend & present)
    )
    eol = models.QualityModeration.by_appids_eol_status(sqldb, list(frontend & present))
    icon_count = models.QualityModeration.by_appids_icon_quality_passed_count(
        sqldb, list(frontend & present)
    )
    icon_status = models.QualityModeration.by_appids_icon_status(
        sqldb, list(frontend & present)
    )
    trending, installs = [], []
    for offset in range(0, len(app_ids), 200):
        targets = app_ids[offset : offset + 200]
        batch = _app_batch(sqldb, targets, today)
        published: dict[str, models.AppStatsData] = {}
        for app_id in targets:
            item = batch[app_id]
            if app_id in frontend and item["installs_per_day"]:
                values = [
                    item["installs_per_day"].get(
                        (stable - datetime.timedelta(days=20 - i)).isoformat(), 0
                    )
                    for i in range(21)
                ]
                trending.append(
                    {
                        "id": utils.get_clean_app_id(app_id),
                        "trending": _calculate_trending_score(
                            installs_over_days=values,
                            quality_passed_ratio=_calculate_quality_passed_ratio(
                                quality.get(app_id)
                            ),
                            icon_quality_bonus=icon_count.get(app_id, 0),
                            is_eol=eol.get(app_id, False),
                            icons_passed=icon_status.get(app_id, False),
                        ),
                    }
                )
            if app_id in frontend and app_id in monthly_ids:
                installs.append(
                    {
                        "id": utils.get_clean_app_id(app_id),
                        "installs_last_month": item["installs_last_month"],
                    }
                )
            sqldb.execute(
                text(
                    "UPDATE apps SET installs_last_7_days = :count WHERE app_id = :app_id AND installs_last_7_days IS DISTINCT FROM :count"
                ),
                {"count": item["installs_last_7_days"], "app_id": app_id},
            )
            published[app_id] = rebased.get(app_id, item)
        models.AppStats.bulk_set_stats(sqldb, published)
    _put_global(sqldb, _global_data(sqldb, len(frontend)))
    sqldb.commit()
    search.create_or_update_apps(trending)
    search.create_or_update_apps(installs)
    favorites = models.UserFavoriteApp.get_favorites_count_per_app(sqldb)
    favorites_list = [
        {"id": utils.get_clean_app_id(app_id), "favorites_count": favorites[app_id]}
        for app_id in frontend
        if favorites.get(app_id, 0) > 0
    ]
    if favorites_list:
        search.create_or_update_apps(favorites_list)


_TOP_CHART_LIMIT = 10
_GAMING_APP_CHARTS = ("top_emulators", "top_game_stores", "top_game_utilities")


class _IncompleteYearStats(Exception):
    """A required daily source is unavailable; retry without publishing."""


class ReviewSnapshotUnavailable(Exception):
    pass


def _review_version_for_year(year: int) -> int:
    return 4 if year >= FIRST_FAVORITES_YEAR else 3


def _year_in_review_has_full_year(data: dict[str, JSONValue], year: int) -> bool:
    snapshot = data.get("_snapshot")
    return isinstance(snapshot, dict) and snapshot.get("through") == f"{year}-12-31"


def _year_in_review_is_finalized(
    data: dict[str, JSONValue],
    year: int,
    *,
    version: int | None = None,
) -> bool:
    return _year_in_review_has_full_year(data, year) and (
        _year_in_review_snapshot_version(data)
        == (version or _review_version_for_year(year))
    )


def _year_in_review_snapshot_version(data: dict[str, JSONValue]) -> int:
    snapshot = data.get("_snapshot")
    version = snapshot.get("version") if isinstance(snapshot, dict) else None
    return version if isinstance(version, int) else 0


def generate_and_store_year_in_review_stats():
    current_year = utils.utcnow().year
    first_year = FIRST_STATS_DATE.year

    for year in range(first_year, current_year + 1):
        previous = None
        if year < current_year:
            previous = _load_year_in_review_base(year, primary=True)
            if previous and _year_in_review_is_finalized(previous, year):
                continue

        try:
            asyncio.run(_rebuild_and_store_review(year, previous))
        except Exception:
            logger.exception("Failed to build year-in-review stats for %s", year)
            continue


def _normalize_year_date_range(year: int) -> tuple[datetime.date, datetime.date] | None:
    sdate = datetime.date(year, 1, 1)
    edate = datetime.date(year, 12, 31)
    today = utils.utcnow().date()

    # Match the stable daily horizon used by the statistics aggregates. In
    # particular, December 31 cannot finalize the year until January 2 UTC.
    edate = min(edate, today - datetime.timedelta(days=2))
    sdate = max(sdate, FIRST_STATS_DATE)
    if sdate > edate:
        return None

    return (sdate, edate)


def _require_complete_year(sdate: datetime.date, edate: datetime.date) -> None:
    known = stats_db.known_dates(sdate, edate)
    for offset in range((edate - sdate).days + 1):
        date = sdate + datetime.timedelta(days=offset)
        if date not in known and date not in KNOWN_STATS_GAPS:
            raise _IncompleteYearStats(f"Missing year-in-review daily stats for {date}")
    with stats_get_db("writer") as sqldb:
        stale = sqldb.execute(
            text("""
            SELECT date FROM stats_daily
            WHERE date BETWEEN :start AND :end
              AND fetched_at < (date + 2)::timestamp AT TIME ZONE 'UTC'
            ORDER BY date LIMIT 1
        """),
            {"start": sdate, "end": edate},
        ).scalar_one_or_none()
    if stale is not None:
        raise _IncompleteYearStats(f"Unstable year-in-review daily stats for {stale}")


def _annual_data(sdate: datetime.date, edate: datetime.date):
    _require_complete_year(sdate, edate)
    apps, arches, countries = defaultdict(int), defaultdict(int), defaultdict(int)
    with stats_get_db("writer") as sqldb:
        rows = sqldb.execute(
            text("""
            SELECT split_part(ref, '/', 1), architecture, sum(downloads - updates)
            FROM stats_daily_ref WHERE date BETWEEN :start AND :end AND downloads > updates
            GROUP BY split_part(ref, '/', 1), architecture
        """),
            {"start": sdate, "end": edate},
        ).yield_per(1000)
        for app_id, arch, count in rows:
            count = int(count)
            apps[app_id] += count
            arches[arch] += count
        updates = sqldb.execute(
            text("""
            SELECT coalesce(sum((data->>'updates')::bigint), 0) FROM stats_daily
            WHERE date BETWEEN :start AND :end
        """),
            {"start": sdate, "end": edate},
        ).scalar_one()
        for start, end in _date_windows(sdate, edate):
            rows = sqldb.execute(
                text("""
                SELECT country.key, sum(greatest((country.value->>0)::bigint - (country.value->>1)::bigint, 0))
                FROM stats_daily d
                CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(d.data->'ref_by_country') = 'object' THEN d.data->'ref_by_country' ELSE '{}'::jsonb END) refs
                CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(refs.value) = 'object' THEN refs.value ELSE '{}'::jsonb END) country
                WHERE d.date BETWEEN :start AND :end GROUP BY country.key
            """),
                {"start": start, "end": end},
            ).yield_per(1000)
            for country, count in rows:
                countries[country] += int(count or 0)
    return dict(apps), dict(arches), dict(countries), int(updates)


def _first_seen():
    with stats_get_db("writer") as sqldb:
        return {
            app_id: date
            for app_id, date in sqldb.execute(
                text(
                    "SELECT split_part(ref, '/', 1), min(date) FROM stats_daily_ref "
                    "WHERE date <= :stable GROUP BY split_part(ref, '/', 1)"
                ),
                {"stable": utils.utcnow().date() - datetime.timedelta(days=2)},
            )
        }


def _get_country_downloads_for_year(
    year: int, through: datetime.date | None = None
) -> dict[str, int]:
    date_range = _normalize_year_date_range(year)
    if not date_range:
        return {}
    start, end = date_range
    return _annual_data(start, min(end, through) if through else end)[2]


def _get_category_downloads_for_year(
    year: int, db_type: Literal["writer", "replica"] = "replica"
) -> dict[str, int]:
    app_downloads = _get_app_downloads_for_year(year)
    result = defaultdict(int)
    with database.get_db(db_type) as sqldb:
        rows = (
            sqldb.query(models.App.app_id, models.App.main_category)
            .filter(
                models.App.type == "desktop-application",
                models.App.app_id.in_(app_downloads),
            )
            .all()
        )
        for app_id, category in rows:
            if category:
                result[category.lower()] += app_downloads[app_id]
    return dict(result)


def _get_app_downloads_for_year(year: int) -> dict[str, int]:
    date_range = _normalize_year_date_range(year)
    return _annual_data(*date_range)[0] if date_range else {}


def _load_year_in_review_base(
    year: int, *, primary: bool = False
) -> dict[str, JSONValue] | None:
    with database.get_db("writer" if primary else "replica") as sqldb:
        stored_stats = models.YearInReviewStats.get_for_year(sqldb, year)
        if stored_stats:
            return stored_stats.data
    return None


def _save_year_in_review_base(
    year: int, base_data: dict[str, JSONValue], previous: dict[str, JSONValue] | None
) -> dict[str, JSONValue]:
    with database.get_db("writer") as sqldb:
        return models.YearInReviewStats.set_for_year(sqldb, year, base_data, previous)


async def _rebuild_and_store_review(year: int, previous: dict[str, JSONValue] | None):
    rebuilt = await _build_year_in_review_base(year, previous)
    if not rebuilt:
        return None
    winner = _save_year_in_review_base(year, rebuilt, previous)
    winner_version = _year_in_review_snapshot_version(winner)
    if winner != previous and 0 < winner_version < _review_version_for_year(year):
        try:
            upgraded = await _build_year_in_review_base(year, winner)
            if upgraded:
                return _save_year_in_review_base(year, upgraded, winner)
        except (_IncompleteYearStats, SQLAlchemyError):
            logger.warning(
                "Could not upgrade the stored year-in-review for %s",
                year,
                exc_info=True,
            )
    return winner


def _build_base_top_list(
    app_ids: list[str], downloads_dict: dict[str, int]
) -> list[JSONValue]:
    return [
        {
            "app_id": app_id,
            "downloads": downloads_dict.get(app_id, 0),
        }
        for app_id in app_ids
    ]


def _rank_top_chart(
    downloads: dict[str, int],
    limit: int = _TOP_CHART_LIMIT,
) -> list[JSONValue]:
    ids = sorted(downloads, key=lambda app_id: (-downloads[app_id], app_id))
    return _build_base_top_list(ids[:limit], downloads)


def _merge_archived_charts(*archived_charts: JSONValue) -> list[JSONValue]:
    totals: dict[str, int] = {}
    for chart in archived_charts:
        if isinstance(chart, list):
            for row in chart:
                if is_json_object(row):
                    app_id, count = row.get("app_id"), row.get("downloads")
                    if isinstance(app_id, str) and isinstance(count, int):
                        totals[app_id] = count
    # Stable sorting preserves published ties, using source order across charts.
    ids = sorted(totals, key=totals.__getitem__, reverse=True)
    return _build_base_top_list(ids[:_TOP_CHART_LIMIT], totals)


def _archived_top_apps(
    data: dict[str, JSONValue], version: JSONValue
) -> tuple[list[JSONValue], int]:
    charts = {key: data.get(key) for key in ("top_apps", *_GAMING_APP_CHARTS)}
    merged = _merge_archived_charts(*charts.values())
    limit = _TOP_CHART_LIMIT
    for key, chart in charts.items():
        capacity = _TOP_CHART_LIMIT if key == "top_apps" and version == 2 else 3
        if not isinstance(chart, list):
            # An unrecorded chart could contain the overall leader.
            return [], 0
        if len(chart) >= capacity:
            # An omitted entry could rank immediately after this chart's last
            # published entry, including when the download counts are tied.
            last = chart[-1]
            if is_json_object(last):
                for rank, row in enumerate(merged, 1):
                    if is_json_object(row) and row["app_id"] == last.get("app_id"):
                        limit = min(limit, rank)
                        break
    return merged[:limit], limit


async def _build_year_in_review_base(
    year: int, previous: dict[str, JSONValue] | None = None
) -> dict[str, JSONValue] | None:
    date_range = _normalize_year_date_range(year)
    if date_range is None:
        return None
    sdate, edate = date_range
    catalog_db: Literal["writer", "replica"] = (
        "writer" if edate == datetime.date(year, 12, 31) else "replica"
    )
    final_archive = (
        previous if previous and _year_in_review_has_full_year(previous, year) else {}
    )
    upgrade_favorites = (
        year >= FIRST_FAVORITES_YEAR
        and _year_in_review_snapshot_version(final_archive) == 3
    )
    keep_favorites = has_published_favorites(year, final_archive)
    snapshot: dict[str, JSONValue] = {
        "version": _review_version_for_year(year),
        "through": edate.isoformat(),
    }
    if upgrade_favorites and keep_favorites:
        return {**final_archive, "_snapshot": snapshot}

    (
        app_downloads,
        arch_downloads,
        country_downloads,
        total_updates,
    ) = await asyncio.to_thread(_annual_data, sdate, edate)

    def _favorite_charts():
        favorite = models.UserFavoriteApp
        with database.get_db(catalog_db) as db:
            app_ids = {
                app_id
                for (app_id,) in db.query(models.App.app_id).filter(
                    models.App.type.in_(("desktop-application", "console-application"))
                )
            }
            downloads = {
                app: app_downloads[app]
                for app in app_ids
                if app_downloads.get(app, 0) > 0
            }
            rows = db.query(favorite.app_id, favorite.account).filter(
                favorite.created >= sdate,
                favorite.created < edate + datetime.timedelta(days=1),
            )
            saves = [(app, account) for app, account in rows if app in app_ids]
        return favorite_charts(downloads, saves)

    favorites: dict[str, JSONValue]
    if year < FIRST_FAVORITES_YEAR:
        favorites = {}
    elif keep_favorites:
        favorites = {
            key: final_archive[key] for key in ("favorite_standouts", "favorite_pairs")
        }
    else:
        standouts, pairs = await asyncio.to_thread(_favorite_charts)
        favorites = {"favorite_standouts": standouts, "favorite_pairs": pairs}
    if upgrade_favorites:
        return {**final_archive, **favorites, "_snapshot": snapshot}
    country_downloads = {
        country: count for country, count in country_downloads.items() if count > 0
    }
    total_downloads = sum(app_downloads.values())

    loop = asyncio.get_running_loop()

    def _categorize_gaming_app(
        app, gaming_app_ids, emulator_app_ids, game_store_app_ids, game_utility_app_ids
    ):
        app_subcategories = {s.lower() for s in (app.sub_categories or [])}

        if "emulator" in app_subcategories:
            emulator_app_ids.add(app.app_id)
        elif app_subcategories & {"launcherstore", "packagemanager"}:
            game_store_app_ids.add(app.app_id)
        elif app_subcategories & {"utility", "network", "gametool"}:
            game_utility_app_ids.add(app.app_id)
        else:
            gaming_app_ids.add(app.app_id)

    def _fetch_app_data():
        desktop_app_ids = set()
        gaming_app_ids = set()
        emulator_app_ids = set()
        game_store_app_ids = set()
        game_utility_app_ids = set()
        non_game_app_ids = set()
        app_main_category = {}

        with database.get_db(catalog_db) as sqldb:
            all_apps = (
                sqldb.query(models.App)
                .filter(models.App.type == "desktop-application")
                .all()
            )

            for app in all_apps:
                desktop_app_ids.add(app.app_id)

                is_game = app.main_category and app.main_category.lower() == "game"

                if is_game:
                    _categorize_gaming_app(
                        app,
                        gaming_app_ids,
                        emulator_app_ids,
                        game_store_app_ids,
                        game_utility_app_ids,
                    )
                else:
                    non_game_app_ids.add(app.app_id)

                if app.main_category:
                    app_main_category[app.app_id] = app.main_category

        return (
            desktop_app_ids,
            gaming_app_ids,
            emulator_app_ids,
            game_store_app_ids,
            game_utility_app_ids,
            non_game_app_ids,
            app_main_category,
        )

    (
        desktop_app_ids,
        gaming_app_ids,
        emulator_app_ids,
        game_store_app_ids,
        game_utility_app_ids,
        non_game_app_ids,
        app_main_category,
    ) = await loop.run_in_executor(None, _fetch_app_data)

    # Manual overrides for well-known gaming apps whose subcategories don't map cleanly
    for app_id in ("net.lutris.Lutris",):
        if app_id in desktop_app_ids:
            game_store_app_ids.add(app_id)
            gaming_app_ids.discard(app_id)
            game_utility_app_ids.discard(app_id)
            emulator_app_ids.discard(app_id)
            non_game_app_ids.discard(app_id)

    for app_id in (
        "org.scummvm.ScummVM",
        "org.prismlauncher.PrismLauncher",
        "com.moonlight_stream.Moonlight",
        "org.polymc.PolyMC",
    ):
        if app_id in desktop_app_ids:
            game_utility_app_ids.add(app_id)
            gaming_app_ids.discard(app_id)
            game_store_app_ids.discard(app_id)
            emulator_app_ids.discard(app_id)
            non_game_app_ids.discard(app_id)

    def _filter_downloads_by_ids(id_set: set[str]) -> dict[str, int]:
        return {
            app_id: downloads
            for app_id, downloads in app_downloads.items()
            if app_id in id_set
        }

    non_game_app_downloads = _filter_downloads_by_ids(non_game_app_ids)
    gaming_app_downloads = _filter_downloads_by_ids(gaming_app_ids)
    emulator_app_downloads = _filter_downloads_by_ids(emulator_app_ids)
    game_store_app_downloads = _filter_downloads_by_ids(game_store_app_ids)
    game_utility_app_downloads = _filter_downloads_by_ids(game_utility_app_ids)

    def _get_top_app_ids(downloads_dict: dict[str, int], count: int) -> list[str]:
        return sorted(downloads_dict, key=downloads_dict.__getitem__, reverse=True)[
            :count
        ]

    previous_version = _year_in_review_snapshot_version(previous) if previous else None
    published = (
        previous
        if previous
        and edate == datetime.date(year, 12, 31)
        and (
            _year_in_review_is_finalized(previous, year, version=1)
            or _year_in_review_is_finalized(previous, year, version=2)
        )
        and isinstance(previous.get("top_apps"), list)
        and isinstance(previous.get("top_games"), list)
        else {}
    )
    published_ids = {
        entry["app_id"]
        for key in ("top_apps", "top_games", *_GAMING_APP_CHARTS)
        if isinstance(rows := published.get(key), list)
        for entry in rows
        if isinstance(entry, dict) and isinstance(entry.get("app_id"), str)
    }

    def expanded_chart(key: str, downloads: dict[str, int]) -> list[JSONValue]:
        old = published.get(key)
        prefix: list[JSONValue] = old.copy() if isinstance(old, list) else []
        if isinstance(old, list) and (
            (previous_version == 2 and key == "top_apps")
            or len(old) < 3
            or len(old) >= _TOP_CHART_LIMIT
        ):
            return prefix
        cutoff = (
            prefix[-1].get("downloads")
            if prefix and isinstance(prefix[-1], dict)
            else None
        )
        candidates = {
            app_id: count
            for app_id, count in downloads.items()
            if app_id not in published_ids
            and (not isinstance(cutoff, int) or count <= cutoff)
        }
        prefix.extend(_rank_top_chart(candidates, limit=_TOP_CHART_LIMIT - len(prefix)))
        return prefix

    top_games = expanded_chart("top_games", gaming_app_downloads)
    gaming_support_downloads = (
        emulator_app_downloads | game_store_app_downloads | game_utility_app_downloads
    )
    if published:

        def unpublished_cutoff(key: str) -> int | None:
            rows = published.get(key)
            if not isinstance(rows, list):
                return None
            # V2 could have expanded a v1 chart when some apps were delisted.
            # Only its original three places can rule out historical membership.
            if len(rows) >= 3:
                third = rows[2]
                if is_json_object(third) and isinstance(
                    count := third.get("downloads"), int
                ):
                    return count
                return None
            return -1

        game_cutoff = unpublished_cutoff("top_games")
        app_cutoffs = [unpublished_cutoff(k) for k in ("top_apps", *_GAMING_APP_CHARTS)]
        app_cutoff = max((n for n in app_cutoffs if n is not None), default=-1)
        historical_apps: dict[str, int] = {}
        historical_games: dict[str, int] = {}
        for app_id, count in app_downloads.items():
            if (
                app_id not in desktop_app_ids
                or app_id in published_ids
                or game_cutoff is None
            ):
                continue
            if game_cutoff < count <= app_cutoff:
                historical_apps[app_id] = count
            elif None not in app_cutoffs and app_cutoff < count <= game_cutoff:
                historical_games[app_id] = count
        if historical_games:
            top_games = expanded_chart(
                "top_games", gaming_app_downloads | historical_games
            )
        # Keep archived entries even if an app was removed or recategorized.
        return {
            **published,
            **favorites,
            "_snapshot": snapshot,
            "top_apps": _merge_archived_charts(
                expanded_chart("top_apps", non_game_app_downloads),
                expanded_chart("top_emulators", emulator_app_downloads),
                expanded_chart("top_game_stores", game_store_app_downloads),
                expanded_chart("top_game_utilities", game_utility_app_downloads),
                _rank_top_chart(historical_apps),
            ),
            "top_games": top_games,
        }

    top_emulator_ids = _get_top_app_ids(emulator_app_downloads, 3)
    top_game_store_ids = _get_top_app_ids(game_store_app_downloads, 3)
    top_game_utility_ids = _get_top_app_ids(game_utility_app_downloads, 3)

    frontend_app_ids, first_seen = await asyncio.gather(
        loop.run_in_executor(None, database.get_all_appids_for_frontend, catalog_db),
        loop.run_in_executor(None, _first_seen),
    )
    new_apps_count = sum(
        1
        for app_id, date in first_seen.items()
        if app_id in frontend_app_ids and sdate <= date <= edate
    )
    total_apps = sum(
        1
        for app_id, date in first_seen.items()
        if app_id in frontend_app_ids and date <= edate
    )

    def _calculate_yoy_growth(
        prev_downloads_dict, current_downloads_dict, min_threshold
    ):
        growth_dict = {}
        for app_id, current_downloads in current_downloads_dict.items():
            prev_downloads = prev_downloads_dict.get(app_id, 0)
            if prev_downloads >= min_threshold:
                growth = current_downloads - prev_downloads
                if growth > 0:
                    growth_dict[app_id] = {
                        "growth": growth,
                        "growth_percentage": int((growth / prev_downloads) * 100),
                    }
        return growth_dict

    new_apps_downloads = {
        app_id: app_downloads[app_id]
        for app_id, date in first_seen.items()
        if app_id in desktop_app_ids
        and sdate <= date <= edate
        and app_id in app_downloads
    }

    def _get_sort_value(value: int | Mapping[str, int], sort_key: str) -> int:
        if isinstance(value, int):
            return value
        return value.get(sort_key, 0)

    def _build_category_list(
        data_dict: Mapping[str, int | Mapping[str, int]],
        value_key: str,
        sort_key: str,
    ) -> list[dict[str, JSONValue]]:
        category_data: dict[str, dict[str, int | Mapping[str, int]]] = defaultdict(dict)
        for app_id, value in data_dict.items():
            if app_id in app_main_category:
                category_data[app_main_category[app_id]][app_id] = value

        result: list[dict[str, JSONValue]] = []
        for category_name, apps in category_data.items():
            if not apps:
                continue

            top_app_id = max(
                apps.items(), key=lambda x: _get_sort_value(x[1], sort_key)
            )[0]
            top_value = apps[top_app_id]

            try:
                category_enum = schemas.MainCategory(category_name)
            except ValueError:
                continue

            item: dict[str, JSONValue] = {
                "category": category_enum.value,
                "app_id": top_app_id,
            }

            if isinstance(top_value, Mapping):
                item.update(top_value)
            else:
                item[value_key] = top_value

            result.append(item)

        def sort_value(item: dict[str, JSONValue]) -> int:
            value = item.get(sort_key)
            if isinstance(value, int):
                return value
            if isinstance(value, Mapping):
                nested_value = value.get(sort_key)
                if isinstance(nested_value, int):
                    return nested_value
            return 0

        return sorted(result, key=sort_value, reverse=True)

    popular_apps_by_category = _build_category_list(
        app_downloads, "downloads", "downloads"
    )

    biggest_growth_by_category = []
    most_improved_by_category = []
    total_downloads_change = 0
    total_downloads_change_percentage = 0.0
    if year > 2018:
        prev_year_app_downloads = await loop.run_in_executor(
            None, _get_app_downloads_for_year, year - 1
        )
        if _normalize_year_date_range(year - 1):
            prev_downloads = sum(prev_year_app_downloads.values())
            total_downloads_change = total_downloads - prev_downloads
            if prev_downloads:
                total_downloads_change_percentage = round(
                    total_downloads_change / prev_downloads * 100, 1
                )

        if prev_year_app_downloads and app_downloads:
            app_yoy_growth = _calculate_yoy_growth(
                prev_year_app_downloads, app_downloads, MEANINGFUL_DOWNLOADS_THRESHOLD
            )
            biggest_growth_by_category = _build_category_list(
                app_yoy_growth, "growth", "growth"
            )

        if prev_year_app_downloads and app_downloads:
            app_yoy_growth = _calculate_yoy_growth(
                prev_year_app_downloads, app_downloads, HIGH_DOWNLOADS_THRESHOLD
            )
            most_improved_by_category = _build_category_list(
                app_yoy_growth, "growth_percentage", "growth_percentage"
            )
    newcomers_by_category = []
    if new_apps_downloads:
        newcomers_by_category = _build_category_list(
            new_apps_downloads, "downloads", "downloads"
        )

    top_countries = []
    if country_downloads:
        sorted_countries = sorted(
            country_downloads.items(), key=lambda x: x[1], reverse=True
        )[:5]
        for country_code, downloads in sorted_countries:
            top_countries.append(
                {
                    "country_code": country_code,
                    "downloads": downloads,
                }
            )

    fastest_growing_regions = []
    if year > 2018:  # Need previous year data
        prev_year_countries = await loop.run_in_executor(
            None, _get_country_downloads_for_year, year - 1
        )

        if prev_year_countries and country_downloads:
            country_growth = []
            for country_code, downloads in country_downloads.items():
                prev_downloads = prev_year_countries.get(country_code, 0)
                if prev_downloads >= MEANINGFUL_DOWNLOADS_THRESHOLD:
                    growth = downloads - prev_downloads
                    growth_pct = int((growth / prev_downloads) * 100)
                    if growth > 0:
                        country_growth.append(
                            {
                                "country_code": country_code,
                                "downloads": downloads,
                                "previous_year_downloads": prev_downloads,
                                "growth": growth,
                                "growth_percentage": growth_pct,
                            }
                        )

            fastest_growing_regions = sorted(
                country_growth, key=lambda x: x["growth_percentage"], reverse=True
            )[:5]

    geographic_stats = {
        "top_countries": top_countries,
        "total_countries": len(country_downloads),
        "fastest_growing_regions": fastest_growing_regions,
    }

    def _fetch_quality_apps():
        with database.get_db(catalog_db) as sqldb:
            if config.settings.env == "development":
                return list(non_game_app_ids)
            else:
                quality_apps = models.QualityModeration.by_appids_summarized(
                    sqldb, list(non_game_app_ids)
                )
                return [
                    app_id for app_id, status in quality_apps.items() if status.passes
                ]

    hidden_gems = []
    passing_apps = await loop.run_in_executor(None, _fetch_quality_apps)

    if passing_apps and app_downloads:
        non_game_downloads_list = [
            app_downloads[app_id]
            for app_id in non_game_app_ids
            if app_id in app_downloads and app_downloads[app_id] > 0
        ]
        if non_game_downloads_list:
            sorted_downloads = sorted(non_game_downloads_list)
            median_downloads = sorted_downloads[len(sorted_downloads) // 2]
            threshold_idx = int(len(sorted_downloads) * 0.3)
            low_threshold = (
                sorted_downloads[threshold_idx]
                if threshold_idx < len(sorted_downloads)
                else median_downloads
            )
            low_threshold = max(low_threshold, MINIMUM_GEM_THRESHOLD)

            gems_candidates = []
            for app_id in passing_apps:
                downloads = app_downloads.get(app_id, 0)
                if downloads >= MINIMAL_USAGE_THRESHOLD and downloads < low_threshold:
                    gems_candidates.append(
                        {
                            "app_id": app_id,
                            "downloads": downloads,
                        }
                    )

            hidden_gems = sorted(
                gems_candidates, key=lambda x: x["downloads"], reverse=True
            )[:5]

    trending_categories = []
    if year > 2018:
        prev_category_downloads = await loop.run_in_executor(
            None, _get_category_downloads_for_year, year - 1, catalog_db
        )
        current_category_downloads = defaultdict(int)

        for app_id, downloads in app_downloads.items():
            category = app_main_category.get(app_id)
            if category:
                current_category_downloads[category.lower()] += downloads

        for category, current_downloads in current_category_downloads.items():
            prev_downloads = prev_category_downloads.get(category, 0)
            if prev_downloads > MEANINGFUL_DOWNLOADS_THRESHOLD:
                growth = current_downloads - prev_downloads
                growth_pct = growth / prev_downloads * 100
                if growth > 0:
                    trending_categories.append(
                        {
                            "category": category,
                            "current_year_downloads": current_downloads,
                            "previous_year_downloads": prev_downloads,
                            "growth": growth,
                            "growth_percentage": round(growth_pct, 1),
                        }
                    )

        trending_categories = sorted(
            trending_categories, key=lambda x: x["growth_percentage"], reverse=True
        )[:3]

    platform_stats = []
    if arch_downloads:
        total_arch_downloads = sum(arch_downloads.values())
        if total_arch_downloads > 0:
            sorted_archs = sorted(
                arch_downloads.items(), key=lambda x: x[1], reverse=True
            )
            for arch, downloads in sorted_archs:
                platform_stats.append(
                    {
                        "architecture": arch,
                        "downloads": downloads,
                        "percentage": round(
                            (downloads / total_arch_downloads) * 100, 2
                        ),
                    }
                )

    base_result = {
        **favorites,
        "_snapshot": snapshot,
        "year": year,
        "total_downloads": total_downloads,
        "new_apps_count": new_apps_count,
        "total_apps": total_apps,
        "updates_count": total_updates,
        "total_downloads_change": total_downloads_change,
        "total_downloads_change_percentage": total_downloads_change_percentage,
        "top_apps": _rank_top_chart(non_game_app_downloads | gaming_support_downloads),
        "top_games": top_games,
        "top_emulators": _build_base_top_list(top_emulator_ids, emulator_app_downloads),
        "top_game_stores": _build_base_top_list(
            top_game_store_ids, game_store_app_downloads
        ),
        "top_game_utilities": _build_base_top_list(
            top_game_utility_ids, game_utility_app_downloads
        ),
        "popular_apps_by_category": popular_apps_by_category,
        "biggest_growth_by_category": biggest_growth_by_category,
        "newcomers_by_category": newcomers_by_category,
        "most_improved_by_category": most_improved_by_category,
        "geographic_stats": geographic_stats,
        "hidden_gems": hidden_gems,
        "trending_categories": trending_categories,
        "platform_stats": platform_stats,
    }

    if not is_json_object(base_result):
        raise TypeError("Year-in-review statistics must be a JSON object")
    return base_result


async def _add_translations_to_year_in_review(
    base_data: dict[str, JSONValue], locale: str
) -> dict[str, JSONValue]:
    loop = asyncio.get_running_loop()

    def _get_items(
        key: str, source: dict[str, JSONValue] = base_data
    ) -> list[dict[str, JSONValue]]:
        value = source.get(key)
        if not isinstance(value, list):
            return []
        return [item for item in value if is_json_object(item)]

    flat_charts = {
        key: _get_items(key)
        for key in (
            "top_apps",
            "top_games",
            "top_emulators",
            "top_game_stores",
            "top_game_utilities",
            "popular_apps_by_category",
            "biggest_growth_by_category",
            "newcomers_by_category",
            "most_improved_by_category",
            "hidden_gems",
        )
    }

    year = base_data.get("year")
    favorite_pairs = []
    if (
        isinstance(year, int)
        and year >= FIRST_FAVORITES_YEAR
        and has_published_favorites(year, base_data)
    ):
        flat_charts["favorite_standouts"] = _get_items("favorite_standouts")
        favorite_pairs = _get_items("favorite_pairs")

    def _collect_app_ids() -> set[str]:
        items = [item for chart in flat_charts.values() for item in chart]
        for pair in favorite_pairs:
            items.extend(_get_items("apps", pair))
        return {
            app_id for item in items if isinstance(app_id := item.get("app_id"), str)
        }

    def _fetch_translations_for_apps(app_ids: set[str]):
        app_names: dict[str, str] = {}
        app_icons: dict[str, str] = {}
        app_summaries: dict[str, str] = {}
        with database.get_db() as sqldb:
            redirects = {
                old_id: target
                for target, old_ids in models.AppEolRebase.get_all_rebases(
                    sqldb
                ).items()
                for old_id in old_ids
            }
            destinations = {}
            for app_id in app_ids:
                target = app_id
                seen = set()
                while target in redirects and target not in seen:
                    seen.add(target)
                    target = redirects[target]
                if target not in seen:
                    destinations[app_id] = target

            available = set()
            apps = (
                sqldb.query(models.App)
                .filter(models.App.app_id.in_(app_ids.union(destinations.values())))
                .all()
            )
            for app in apps:
                translated_appstream = app.get_translated_appstream(locale)
                if (translated_appstream and app.summary) or models.App.get_eol_data(
                    sqldb, app.app_id, "stable", app=app
                ):
                    available.add(app.app_id)
                if app.app_id not in app_ids:
                    continue
                if translated_appstream:
                    name = translated_appstream.get("name")
                    if isinstance(name, str):
                        app_names[app.app_id] = name
                    icon = translated_appstream.get("icon")
                    if isinstance(icon, str):
                        app_icons[app.app_id] = icon
                    summary = translated_appstream.get("summary")
                    if isinstance(summary, str):
                        app_summaries[app.app_id] = summary

        unavailable = [
            app_id for app_id in app_ids if destinations.get(app_id) not in available
        ]
        return app_names, app_icons, app_summaries, sorted(unavailable)

    app_names, app_icons, app_summaries, unavailable = await loop.run_in_executor(
        None, _fetch_translations_for_apps, _collect_app_ids()
    )

    def _apply_translations(
        items: list[dict[str, JSONValue]],
    ) -> list[JSONValue]:
        translated_items: list[JSONValue] = []
        for item in items:
            app_id = item["app_id"]
            if not isinstance(app_id, str):
                continue
            # Historical apps may no longer have metadata. Keep the API's string
            # contract; the frontend omits empty icons and summaries.
            translated_items.append(
                {
                    **item,
                    "name": app_names.get(app_id) or app_id,
                    "icon": app_icons.get(app_id, ""),
                    "summary": app_summaries.get(app_id, ""),
                }
            )
        return translated_items

    result = copy.deepcopy(base_data)
    for key, items in flat_charts.items():
        result[key] = _apply_translations(items)
    if "favorite_standouts" in flat_charts:
        result["favorite_pairs"] = [
            {**pair, "apps": _apply_translations(_get_items("apps", pair))}
            for pair in favorite_pairs
        ]
    else:
        result.pop("favorite_standouts", None)
        result.pop("favorite_pairs", None)
    result["unavailable_app_ids"] = [*unavailable]
    snapshot = result.pop("_snapshot", None)
    if isinstance(snapshot, dict):
        result["through"] = snapshot.get("through")

    return result


async def get_year_stats(year: int, locale: str = "en"):
    base_data = _load_year_in_review_base(year)
    past_year = year < utils.utcnow().year
    if base_data is None or not (
        _year_in_review_is_finalized(base_data, year)
        if past_year
        else _year_in_review_snapshot_version(base_data)
        == _review_version_for_year(year)
    ):
        storage_error = None
        try:
            rebuilt = await _rebuild_and_store_review(year, base_data)
        except (_IncompleteYearStats, SQLAlchemyError) as exc:
            if isinstance(exc, SQLAlchemyError):
                storage_error = exc
            logger.warning(
                "Could not rebuild year-in-review stats for %s", year, exc_info=True
            )
            try:
                rebuilt = _load_year_in_review_base(year, primary=True)
            except SQLAlchemyError as read_error:
                storage_error = read_error
                rebuilt = None
        base_data = rebuilt or base_data
        if base_data is None or (
            past_year
            and not 1
            <= _year_in_review_snapshot_version(base_data)
            <= _review_version_for_year(year)
        ):
            if storage_error:
                raise ReviewSnapshotUnavailable from storage_error
            return None

    if base_data is None:
        return None
    if not past_year:
        snapshot = base_data.get("_snapshot")
        if not isinstance(snapshot, dict) or not isinstance(
            snapshot.get("through"), str
        ):
            raise ReviewSnapshotUnavailable

    version = _year_in_review_snapshot_version(base_data)
    limit = _TOP_CHART_LIMIT
    if version < 3:
        top_apps, limit = _archived_top_apps(base_data, version)
        base_data = {**base_data, "top_apps": top_apps}
    result = await _add_translations_to_year_in_review(base_data, locale)
    result["top_chart_limit"] = limit
    games = base_data.get("top_games")
    result["top_games_chart_limit"] = (
        0
        if not isinstance(games, list)
        else 3
        if version < 2 and len(games) >= 3
        else _TOP_CHART_LIMIT
    )
    population = get_country_population(year)
    geographic_stats = result.get("geographic_stats")
    if population is not None and is_json_object(geographic_stats):
        try:
            through = result.get("through")
            countries = await asyncio.to_thread(
                _get_country_downloads_for_year,
                year,
                datetime.date.fromisoformat(through)
                if isinstance(through, str)
                else None,
            )
        except (_IncompleteYearStats, *database.STORAGE_UNAVAILABLE_ERRORS):
            logger.warning(
                "Country stats unavailable for year-in-review %s; skipping population ranking",
                year,
            )
            return result
        ranked: list[dict[str, JSONValue]] = [
            {
                "country_code": country,
                "downloads": downloads,
                "downloads_per_100000": downloads / count * 100_000,
            }
            for country, downloads in countries.items()
            if downloads > 0
            and (count := population.populations.get(country.upper(), 0)) > 0
        ]
        ranked.sort(
            key=lambda country: cast("float", country["downloads_per_100000"]),
            reverse=True,
        )
        result["geographic_stats"] = {
            **geographic_stats,
            "top_countries_per_capita": cast("list[JSONValue]", ranked[:5]),
            "population_year": population.year,
            "population_revision": population.revision,
        }
    return result

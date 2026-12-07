import asyncio
import datetime
from contextlib import contextmanager
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from sqlalchemy import delete, text
from sqlalchemy.exc import TimeoutError as DatabaseTimeoutError

from app import models, stats, stats_db


@pytest.fixture
def annual_stats(monkeypatch, stats_database):
    clock = SimpleNamespace(now=datetime.datetime(2018, 12, 31, tzinfo=datetime.UTC))
    monkeypatch.setattr(stats.utils, "utcnow", lambda: clock.now)
    monkeypatch.setattr(stats, "FIRST_STATS_DATE", datetime.date(2018, 12, 29))

    @contextmanager
    def empty_db(*args):
        db = MagicMock()
        db.query.return_value.filter.return_value.all.return_value = []
        yield db

    monkeypatch.setattr(stats.database, "get_db", empty_db)
    monkeypatch.setattr(
        stats.database, "get_all_appids_for_frontend", lambda role: set()
    )
    records = {}
    monkeypatch.setattr(
        models.YearInReviewStats,
        "get_for_year",
        lambda db, year: (
            SimpleNamespace(data=records[year]) if year in records else None
        ),
    )

    def store(db, year, data, previous):
        records[year] = data
        return data

    monkeypatch.setattr(models.YearInReviewStats, "set_for_year", store)

    def put(day, payload=None):
        stats_db.save_day(
            day,
            payload
            if payload is not None
            else {"updates": 7, "refs": {}, "ref_by_country": {}},
            datetime.datetime.combine(
                day + datetime.timedelta(days=2), datetime.time(), datetime.UTC
            ),
        )

    for day in range(29, 32):
        put(datetime.date(2018, 12, day))
    return clock, put, records, stats_database


def test_stale_writer_returns_the_first_final_snapshot(stats_database):
    def publish(through, favorite, version=3, previous=None):
        data = {
            "_snapshot": {"through": through, "version": version},
            "favorite_standouts": [favorite],
            "favorite_pairs": [] if version == 3 else ["new pair"],
        }
        with stats_database() as db:
            return models.YearInReviewStats.set_for_year(db, 2026, data, previous)

    preview = publish("2026-12-18", "preview")
    assert publish("2026-12-17", "older") == preview
    final = publish("2026-12-31", "winner")
    assert final["favorite_standouts"] == ["winner"]
    assert publish("2026-12-31", "late finalizer") == final
    assert publish("2026-12-30", "late preview") == final
    assert publish("2026-12-30", "upgraded preview", version=4) == final
    assert publish("2026-12-31", "stale archive", version=4, previous=preview) == final
    upgraded = publish("2026-12-31", "recalculated", version=4, previous=final)
    assert upgraded == {**final, "_snapshot": {"version": 4, "through": "2026-12-31"}}


def test_upgrade_rebuilds_from_the_primary_archive_on_conflict(monkeypatch):
    preview = {"_snapshot": {"version": 2, "through": "2026-12-30"}}
    archive = {
        "_snapshot": {"version": 2, "through": "2026-12-31"},
        "top_apps": ["archived"],
    }
    upgraded = {**archive, "_snapshot": {"version": 3, "through": "2026-12-31"}}
    build = AsyncMock(side_effect=[{"top_apps": ["live"]}, upgraded])
    store = MagicMock(side_effect=[archive, upgraded])
    monkeypatch.setattr(stats, "_build_year_in_review_base", build)
    monkeypatch.setattr(stats, "_save_year_in_review_base", store)
    assert asyncio.run(stats._rebuild_and_store_review(2026, preview)) == upgraded
    build.assert_awaited_with(2026, archive)
    store.assert_called_with(2026, upgraded, archive)


def test_backfill_replaces_2025_placeholders_only_once(stats_database):
    archived = {
        "_snapshot": {"through": "2025-12-31", "version": 3},
        "favorite_pairs": [],
        "favorite_standouts": [],
    }
    backfilled = {
        **archived,
        "_snapshot": {"through": "2025-12-31", "version": 4},
        "favorite_pairs": [
            {"apps": [{"app_id": "a"}, {"app_id": "b"}], "shared_accounts": 30}
        ],
    }
    with stats_database() as db:
        store = models.YearInReviewStats.set_for_year
        store(db, 2025, archived, None)
        assert store(db, 2025, backfilled, archived) == backfilled
        assert (
            store(db, 2025, {**backfilled, "favorite_pairs": []}, archived)
            == backfilled
        )


def test_published_v3_favorites_upgrade_without_daily_stats(monkeypatch):
    archive = {
        "_snapshot": {"version": 3, "through": "2026-12-31"},
        "top_apps": [{"app_id": "archived", "downloads": 7}],
        "favorite_pairs": [],
        "favorite_standouts": [],
    }
    monkeypatch.setattr(
        stats.utils,
        "utcnow",
        lambda: datetime.datetime(2027, 1, 2, tzinfo=datetime.UTC),
    )
    monkeypatch.setattr(
        stats, "_annual_data", MagicMock(side_effect=stats._IncompleteYearStats)
    )
    assert asyncio.run(stats._build_year_in_review_base(2026, archive)) == {
        **archive,
        "_snapshot": {"version": 4, "through": "2026-12-31"},
    }


@pytest.mark.parametrize("failure", ["build", "save"])
def test_upgrade_outage_keeps_confirmed_archive(monkeypatch, failure):
    archive = {"_snapshot": {"version": 3, "through": "2026-12-31"}}
    build = AsyncMock(
        side_effect=[
            {"year": 2026},
            DatabaseTimeoutError() if failure == "build" else {"year": 2026},
        ]
    )
    store = MagicMock(side_effect=[archive, DatabaseTimeoutError()])
    monkeypatch.setattr(stats, "_build_year_in_review_base", build)
    monkeypatch.setattr(stats, "_save_year_in_review_base", store)
    assert asyncio.run(stats._rebuild_and_store_review(2026, None)) == archive


def test_rollover_finalizes_only_after_december_31_is_stable(annual_stats, monkeypatch):
    clock, _, records, _ = annual_stats
    stats.generate_and_store_year_in_review_stats()
    assert records[2018]["updates_count"] == 7
    clock.now = datetime.datetime(2019, 1, 1, tzinfo=datetime.UTC)
    stats.generate_and_store_year_in_review_stats()
    assert records[2018]["updates_count"] == 14
    clock.now = datetime.datetime(2019, 1, 2, tzinfo=datetime.UTC)
    stats.generate_and_store_year_in_review_stats()
    assert records[2018]["updates_count"] == 21
    monkeypatch.setattr(
        stats,
        "_build_year_in_review_base",
        MagicMock(side_effect=AssertionError("Finalized year rebuilt")),
    )
    stats.generate_and_store_year_in_review_stats()


def test_missing_day_preserves_snapshot_and_retries(annual_stats):
    clock, put, records, writer = annual_stats
    clock.now = datetime.datetime(2019, 1, 2, tzinfo=datetime.UTC)
    records[2018] = {"year": 2018, "updates_count": 7}
    old_snapshot = records[2018].copy()
    with writer() as db:
        db.execute(
            delete(models.StatsDaily).where(
                models.StatsDaily.date == datetime.date(2018, 12, 30)
            )
        )
    stats.generate_and_store_year_in_review_stats()
    assert records[2018] == old_snapshot
    assert asyncio.run(stats.get_year_stats(2018)) is None
    put(datetime.date(2018, 12, 30))
    stats.generate_and_store_year_in_review_stats()
    assert records[2018]["updates_count"] == 21


@pytest.mark.parametrize("year", [2025, 2026])
def test_finalized_favorites_survive_removal(annual_stats, monkeypatch, year):
    clock, put, records, writer = annual_stats
    last = datetime.date(year, 12, 31)
    clock.now = datetime.datetime(year + 1, 1, 2, tzinfo=datetime.UTC)
    monkeypatch.setattr(stats, "FIRST_STATS_DATE", last)
    empty_replica = stats.database.get_db
    monkeypatch.setattr(
        stats.database,
        "get_db",
        lambda role="replica": writer() if role == "writer" else empty_replica(),
    )
    monkeypatch.setattr(stats.config.settings, "env", "development")
    with writer() as db:
        for model in (models.App, models.FlathubUser, models.UserFavoriteApp):
            model.__table__.create(db.connection())
        db.execute(
            text(
                "INSERT INTO apps (app_id, type) VALUES ('a','console-application'), ('b','desktop-application'), ('c','console-application')"
            )
        )
        db.execute(text("INSERT INTO flathubuser (id) SELECT generate_series(1,31)"))
        db.execute(
            text("""
            INSERT INTO user_favorite_app (app_id, account, created)
            SELECT app, account, :day FROM (VALUES ('a'), ('b')) apps(app)
            CROSS JOIN generate_series(1,30) account
            UNION ALL SELECT 'c', 31, :day
            UNION ALL SELECT 'c', 1, :next_year
        """),
            {"day": last, "next_year": last + datetime.timedelta(days=1)},
        )
    put(
        last,
        {
            "refs": {
                "a": {"x86_64": [10, 0]},
                "b": {"x86_64": [5, 0]},
                "c": {"x86_64": [20, 0]},
            }
        },
    )
    stats.generate_and_store_year_in_review_stats()
    standouts = [
        {
            "app_id": "b",
            "favorite_rank": 1,
            "download_rank": 3,
            "favorites_chart_size": 3,
            "downloads_chart_size": 3,
        },
        {
            "app_id": "a",
            "favorite_rank": 1,
            "download_rank": 2,
            "favorites_chart_size": 3,
            "downloads_chart_size": 3,
        },
    ]
    assert records[year]["top_apps"] == [{"app_id": "b", "downloads": 5}]
    pairs = [{"apps": [{"app_id": "a"}, {"app_id": "b"}], "shared_accounts": 30}]
    assert records[year]["favorite_standouts"] == standouts
    assert records[year]["favorite_pairs"] == pairs
    records[year]["_snapshot"]["version"] = 3
    if year == 2025:
        records[year].update(favorite_standouts=[], favorite_pairs=[])
    else:
        del records[year]["favorite_standouts"], records[year]["favorite_pairs"]
    records[year]["top_apps"] = [{"app_id": "archived", "downloads": 7}]
    stats.generate_and_store_year_in_review_stats()
    assert records[year]["favorite_pairs"] == pairs
    assert records[year]["favorite_standouts"] == standouts
    assert records[year]["top_apps"] == [{"app_id": "archived", "downloads": 7}]
    with writer() as db:
        db.execute(
            delete(models.UserFavoriteApp).where(models.UserFavoriteApp.app_id == "a")
        )
    if year == 2026:
        records[year]["_snapshot"]["version"] = 2
    stats.generate_and_store_year_in_review_stats()
    assert records[year]["_snapshot"]["version"] == 4
    assert records[year]["favorite_standouts"] == standouts
    assert records[year]["favorite_pairs"] == pairs


def test_missing_day_does_not_create_snapshot(annual_stats):
    clock, _, records, writer = annual_stats
    clock.now = datetime.datetime(2019, 1, 2, tzinfo=datetime.UTC)
    with writer() as db:
        db.execute(delete(models.StatsDaily))
    stats.generate_and_store_year_in_review_stats()
    assert records == {}
    assert asyncio.run(stats.get_year_stats(2018)) is None
    assert records == {}


@pytest.mark.parametrize(
    "emulator_chart", [{}, {"top_emulators": []}], ids=["missing", "empty"]
)
def test_incomplete_rebuild_serves_previous_finalized_snapshot(
    annual_stats, emulator_chart
):
    clock, _, records, writer = annual_stats
    clock.now = datetime.datetime(2019, 1, 2, tzinfo=datetime.UTC)
    launcher = {"app_id": "org.example.Launcher", "downloads": 40}
    apps = [{"app_id": f"org.example.App{i}", "downloads": 30 - i} for i in range(3)]
    records[2018] = {
        "_snapshot": {"version": 1, "through": "2018-12-31"},
        "year": 2018,
        "updates_count": 21,
        "top_apps": apps,
        "top_game_stores": [launcher],
        "top_game_utilities": [],
        **emulator_chart,
    }
    saved = records[2018]
    with writer() as db:
        db.execute(delete(models.StatsDaily))

    result = asyncio.run(stats.get_year_stats(2018))

    assert result["updates_count"] == 21
    expected = [launcher, *apps] if "top_emulators" in emulator_chart else []
    assert result["top_chart_limit"] == len(expected)
    assert [row["app_id"] for row in result["top_apps"]] == [
        row["app_id"] for row in expected
    ]
    assert "_snapshot" not in result
    assert records[2018] is saved
    assert records[2018]["top_apps"] is apps


@pytest.mark.parametrize(
    ("emulator_counts", "expected_ids", "limit"),
    [
        ([105, 75], ["E0", "Z", "A", "C", "L", "D", "E1", "F", "G", "H"], 10),
        ([105, 85, 80], ["E0", "Z", "A", "C", "L", "E1", "D", "E2"], 8),
    ],
)
def test_fallback_reports_provable_ranks_and_preserves_ties(
    annual_stats, emulator_counts, expected_ids, limit
):
    clock, _, records, writer = annual_stats
    clock.now = datetime.datetime(2019, 1, 2, tzinfo=datetime.UTC)
    records[2018] = {
        "_snapshot": {"version": 2, "through": "2018-12-31"},
        "year": 2018,
        "top_apps": [
            {"app_id": app_id, "downloads": count}
            for app_id, count in zip(
                "ZACDFGHIJK", (100, 100, 90, 80, 70, 60, 50, 40, 30, 20)
            )
        ],
        "top_emulators": [
            {"app_id": f"E{i}", "downloads": count}
            for i, count in enumerate(emulator_counts)
        ],
        "top_game_stores": [{"app_id": "L", "downloads": 88}],
        "top_game_utilities": [],
    }
    with writer() as db:
        db.execute(delete(models.StatsDaily))

    result = asyncio.run(stats.get_year_stats(2018))
    assert result["top_chart_limit"] == limit
    assert [row["app_id"] for row in result["top_apps"]] == expected_ids


@pytest.mark.parametrize(
    "snapshot",
    [
        {},
        {"_snapshot": {"version": 1, "through": "2018-12-31"}},
        {"_snapshot": {"version": 2, "through": "2018-12-31"}},
    ],
    ids=["legacy", "top-three", "top-ten"],
)
def test_on_demand_rebuilds_old_snapshot_and_hides_bookkeeping(
    annual_stats, monkeypatch, snapshot
):
    clock, _, records, _ = annual_stats
    clock.now = datetime.datetime(2019, 1, 2, tzinfo=datetime.UTC)
    records[2018] = {"year": 2018, "updates_count": 7, **snapshot}
    result = asyncio.run(stats.get_year_stats(2018))
    assert result["updates_count"] == 21
    assert result["top_chart_limit"] == 10
    assert "_snapshot" not in result
    assert records[2018]["_snapshot"]["through"] == "2018-12-31"
    monkeypatch.setattr(
        stats,
        "_build_year_in_review_base",
        MagicMock(side_effect=AssertionError("Finalized year rebuilt")),
    )
    assert asyncio.run(stats.get_year_stats(2018)) == result


def test_current_year_retries_old_snapshot_until_upgraded(annual_stats, monkeypatch):
    _, put, records, writer = annual_stats
    day = datetime.date(2018, 12, 29)
    records[2018] = {
        "_snapshot": {"version": 1, "through": "2018-12-28"},
        "year": 2018,
        "updates_count": 4,
    }
    with writer() as db:
        db.execute(delete(models.StatsDaily).where(models.StatsDaily.date == day))
    fallback = asyncio.run(stats.get_year_stats(2018))
    assert fallback["top_chart_limit"] == 0
    assert fallback["updates_count"] == 4
    records[2018].pop("_snapshot")
    with pytest.raises(stats.ReviewSnapshotUnavailable):
        asyncio.run(stats.get_year_stats(2018))

    put(day)
    upgraded = asyncio.run(stats.get_year_stats(2018))
    assert upgraded["top_chart_limit"] == 10
    assert upgraded["updates_count"] == 7
    assert records[2018]["_snapshot"] == {"version": 3, "through": day.isoformat()}
    monkeypatch.setattr(
        stats, "_build_year_in_review_base", MagicMock(side_effect=AssertionError)
    )
    assert asyncio.run(stats.get_year_stats(2018)) == upgraded


@pytest.mark.parametrize("version", [1, 2, 3])
def test_rollover_serves_last_published_report_until_daily_data_recovers(
    annual_stats, version
):
    clock, put, records, writer = annual_stats
    day = datetime.date(2018, 12, 30)
    published = asyncio.run(stats.get_year_stats(2018))
    records[2018]["_snapshot"]["version"] = version
    clock.now = datetime.datetime(2019, 1, 1, tzinfo=datetime.UTC)
    with writer() as db:
        db.execute(delete(models.StatsDaily).where(models.StatsDaily.date == day))
    assert asyncio.run(stats.get_year_stats(2018)) == published
    assert not stats._year_in_review_is_finalized(records[2018], 2018)
    clock.now = datetime.datetime(2019, 1, 2, tzinfo=datetime.UTC)
    put(day)
    assert asyncio.run(stats.get_year_stats(2018))["updates_count"] == 21
    assert stats._year_in_review_is_finalized(records[2018], 2018)


@pytest.mark.parametrize("on_demand", [True, False])
def test_rebuild_preserves_published_ranks(annual_stats, monkeypatch, on_demand):
    clock, put, records, _ = annual_stats
    clock.now = datetime.datetime(2019, 1, 2, tzinfo=datetime.UTC)
    downloads = {
        "Alpha": 40,
        "Beta": 60,
        "Gamma": 30,
        "Delta": 10,
        "Epsilon": 50,
        "Zeta": 20,
        "Theta": 8,
        "Eta": 8,
        "Kappa": 7,
        "Lambda": 5,
        "Iota": 7,
    }
    apps = [
        SimpleNamespace(
            app_id=f"org.example.{category}{name}",
            main_category=category,
            sub_categories=[],
        )
        for category in ("Utility", "Game")
        for name in downloads
    ]
    charts = {
        chart: [
            {"app_id": f"org.example.{category}{name}", "downloads": downloads[name]}
            for name in (
                "Beta",
                "Epsilon",
                "Alpha",
                "Gamma",
                "Zeta",
                "Delta",
                "Eta",
                "Theta",
                "Iota",
                "Kappa",
            )
        ]
        for chart, category in (("top_apps", "Utility"), ("top_games", "Game"))
    }
    records[2018] = {
        "_snapshot": {"version": 1, "through": "2018-12-31"},
        **{chart: entries[:3] for chart, entries in charts.items()},
    }
    # The first app disappeared, and the first game is now categorized as a utility.
    apps = [app for app in apps if app.app_id != "org.example.UtilityBeta"]
    next(
        app for app in apps if app.app_id == "org.example.GameBeta"
    ).main_category = "Utility"
    apps.append(
        SimpleNamespace(
            app_id="org.example.Reclassified", main_category="Game", sub_categories=[]
        )
    )

    @contextmanager
    def app_db(*args):
        db = MagicMock()
        db.query.return_value.filter.return_value.all.return_value = apps
        yield db

    monkeypatch.setattr(stats.database, "get_db", app_db)
    monkeypatch.setattr(stats.config.settings, "env", "development")
    put(
        datetime.date(2018, 12, 31),
        {
            "refs": {"org.example.Reclassified": {"x86_64": [100, 0]}}
            | {
                f"org.example.{category}{name}": {"x86_64": [count, 0]}
                for category in ("Utility", "Game")
                for name, count in downloads.items()
            }
        },
    )

    if on_demand:

        async def translate(base, locale):
            return base.copy()

        monkeypatch.setattr(stats, "_add_translations_to_year_in_review", translate)
        asyncio.run(stats.get_year_stats(2018))
    else:
        stats.generate_and_store_year_in_review_stats()

    assert stats._year_in_review_is_finalized(records[2018], 2018)
    for chart, entries in charts.items():
        assert records[2018][chart] == entries


@pytest.mark.parametrize("emulator_category", ["Game", "Utility"])
def test_old_top_ten_merges_archived_tools_and_ranks_unpublished_tools(
    annual_stats, monkeypatch, emulator_category
):
    clock, put, records, _ = annual_stats
    clock.now = datetime.datetime(2019, 1, 2, tzinfo=datetime.UTC)
    editor = {"app_id": "org.example.Editor", "downloads": 20}
    launcher = {"app_id": "org.example.ArchivedLauncher", "downloads": 60}
    game = {"app_id": "org.example.Game", "downloads": 80}
    emulator = {"app_id": "org.example.Emulator", "downloads": 30}
    reclassified = {"app_id": "org.example.Reclassified", "downloads": 100}
    archived = [
        {"app_id": f"org.example.Emulator{name}", "downloads": count}
        for name, count in (("Z", 90), ("A", 90), ("B", 70))
    ]
    records[2018] = {
        "_snapshot": {"version": 2, "through": "2018-12-31"},
        "top_apps": [editor],
        "top_games": [game],
        "top_game_stores": [launcher],
        "top_emulators": archived,
        "updates_count": 123,
    }

    @contextmanager
    def app_db(*args):
        db = MagicMock()
        db.query.return_value.filter.return_value.all.return_value = [
            SimpleNamespace(
                app_id=row["app_id"],
                main_category=emulator_category if row == emulator else "Game",
                sub_categories=["Emulator"],
            )
            for row in (emulator, game, reclassified)
        ]
        yield db

    monkeypatch.setattr(stats.database, "get_db", app_db)
    put(
        datetime.date(2018, 12, 31),
        {
            "refs": {
                row["app_id"]: {"x86_64": [row["downloads"], 0]}
                for row in (game, emulator, reclassified)
            }
        },
    )
    stats.generate_and_store_year_in_review_stats()

    assert records[2018]["top_apps"] == [*archived, launcher, emulator, editor]
    assert records[2018]["top_games"] == [game]
    assert records[2018]["updates_count"] == 123


@pytest.mark.parametrize(("version", "currently_game"), [(1, False), (2, True)])
def test_unlisted_game_below_the_original_games_cutoff(
    annual_stats, monkeypatch, version, currently_game
):
    clock, put, records, _ = annual_stats
    clock.now = datetime.datetime(2019, 1, 2, tzinfo=datetime.UTC)
    games = [{"app_id": f"game{i}", "downloads": 100 - i * 10} for i in range(3)]
    returning_game = {"app_id": "returning", "downloads": 60}
    fifth_game = {"app_id": "fifth", "downloads": 50}
    records[2018] = {
        "_snapshot": {"version": version, "through": "2018-12-31"},
        "top_games": games,
        "top_apps": [],
        "top_emulators": (
            [{"app_id": f"emu{i}", "downloads": 72 - i} for i in range(3)]
            if version == 2
            else []
        ),
        "top_game_stores": [],
        "top_game_utilities": [],
    }

    @contextmanager
    def app_db(*args):
        db = MagicMock()
        db.query.return_value.filter.return_value.all.return_value = [
            SimpleNamespace(
                app_id=row["app_id"],
                main_category="Game" if currently_game else "Utility",
                sub_categories=[],
            )
            for row in (returning_game, fifth_game)
        ]
        yield db

    monkeypatch.setattr(stats.database, "get_db", app_db)
    put(
        datetime.date(2018, 12, 31),
        {
            "refs": {
                row["app_id"]: {"x86_64": [row["downloads"], 0]}
                for row in (returning_game, fifth_game)
            }
        },
    )
    stats.generate_and_store_year_in_review_stats()
    assert returning_game not in records[2018]["top_apps"]
    assert records[2018]["top_games"] == [*games, returning_game, fifth_game]


@pytest.mark.parametrize(
    "helper",
    [
        stats._get_app_downloads_for_year,
        stats._get_country_downloads_for_year,
        stats._get_category_downloads_for_year,
    ],
)
def test_comparison_helpers_reject_missing_daily_data(annual_stats, helper):
    clock, _, _, writer = annual_stats
    clock.now = datetime.datetime(2019, 1, 2, tzinfo=datetime.UTC)
    with writer() as db:
        db.execute(
            delete(models.StatsDaily).where(
                models.StatsDaily.date == datetime.date(2018, 12, 30)
            )
        )
    with pytest.raises(stats._IncompleteYearStats):
        helper(2018)


def test_missing_comparison_data_prevents_publication(annual_stats):
    clock, put, records, writer = annual_stats
    clock.now = datetime.datetime(2019, 1, 3, tzinfo=datetime.UTC)
    with writer() as db:
        db.execute(delete(models.StatsDaily))
    put(datetime.date(2019, 1, 1))
    stats.generate_and_store_year_in_review_stats()
    assert records == {}
    assert asyncio.run(stats.get_year_stats(2019)) is None


@pytest.mark.parametrize(
    ("start", "end"),
    [
        (datetime.date(2018, 6, 18), datetime.date(2018, 6, 20)),
        (datetime.date(2018, 11, 19), datetime.date(2018, 11, 28)),
        (datetime.date(2018, 12, 8), datetime.date(2018, 12, 11)),
    ],
)
def test_annual_updates_include_both_sides_of_known_gap(stats_database, start, end):
    fetched = datetime.datetime(2019, 1, 1, tzinfo=datetime.UTC)
    stats_db.save_day(start, {"updates": 7, "refs": {}}, fetched)
    stats_db.save_day(end, {"updates": 11, "refs": {}}, fetched)

    assert stats._annual_data(start, end)[3] == 18


def test_2018_and_2019_reports_use_available_data_across_december_gap(
    annual_stats, monkeypatch
):
    clock, put, _, _ = annual_stats
    clock.now = datetime.datetime(2019, 1, 3, tzinfo=datetime.UTC)
    monkeypatch.setattr(stats, "FIRST_STATS_DATE", datetime.date(2018, 12, 8))
    put(datetime.date(2018, 12, 8), {"refs": {"app": {"x86_64": [5, 0]}}})
    # December 9 and 10 are missing; the fixture already covers December 29-31.
    for day in range(11, 29):
        put(datetime.date(2018, 12, day))
    put(datetime.date(2019, 1, 1), {"refs": {"app": {"x86_64": [9, 0]}}})

    review_2018 = asyncio.run(stats.get_year_stats(2018))
    review_2019 = asyncio.run(stats.get_year_stats(2019))
    assert review_2018["total_downloads"] == 5
    assert review_2019["total_downloads"] == 9
    assert review_2019["total_downloads_change"] == 4


def test_known_historical_gap_uses_data_when_available(stats_database):
    day = datetime.date(2018, 6, 19)
    stats_db.save_day(
        day,
        {"updates": 7, "refs": {}},
        datetime.datetime(2018, 6, 22, tzinfo=datetime.UTC),
    )

    assert stats._annual_data(day, day)[3] == 7


@pytest.mark.parametrize("day", [18, 20])
def test_other_historical_gaps_still_raise(stats_database, day):
    date = datetime.date(2018, 6, day)

    with pytest.raises(stats._IncompleteYearStats, match=date.isoformat()):
        stats._annual_data(date, date)


def test_zero_activity_is_complete_data(annual_stats):
    clock, put, records, _ = annual_stats
    clock.now = datetime.datetime(2019, 1, 2, tzinfo=datetime.UTC)
    for day in range(29, 32):
        put(
            datetime.date(2018, 12, day),
            {"refs": {}, "updates": 0, "ref_by_country": {}},
        )
    stats.generate_and_store_year_in_review_stats()
    assert records[2018]["total_downloads"] == 0
    assert records[2018]["updates_count"] == 0
    assert stats._year_in_review_is_finalized(records[2018], 2018)


def test_leap_day_and_first_available_date_are_included(annual_stats, monkeypatch):
    clock, put, _, _ = annual_stats
    clock.now = datetime.datetime(2020, 3, 2, tzinfo=datetime.UTC)
    monkeypatch.setattr(stats, "FIRST_STATS_DATE", datetime.date(2020, 2, 28))
    put(datetime.date(2020, 2, 28))
    put(datetime.date(2020, 2, 29))
    assert stats._normalize_year_date_range(2019) is None
    result = asyncio.run(stats._build_year_in_review_base(2020))
    assert result["updates_count"] == 14

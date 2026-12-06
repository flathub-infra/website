import datetime

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Path, Response
from pydantic import BaseModel, Field
from pydantic.experimental.missing_sentinel import MISSING

from .. import cache, stats
from ..database import STORAGE_UNAVAILABLE_ERRORS, get_db
from ..login_info import LoginStatusDep
from ..year_in_review_favorites import MAX_STANDOUT_FAVORITE_RANK, MIN_SHARED_ACCOUNTS


async def _handle_review_storage_errors():
    try:
        yield
    except (stats.ReviewSnapshotUnavailable, *STORAGE_UNAVAILABLE_ERRORS) as exc:
        raise HTTPException(
            status_code=503,
            detail="Year statistics temporarily unavailable",
            headers={"Retry-After": "60"},
        ) from exc


router = APIRouter(
    prefix="/year-in-review",
    tags=["year-in-review"],
    dependencies=[Depends(_handle_review_storage_errors, scope="function")],
)


def register_to_app(app: FastAPI):
    app.include_router(router)


class YearInReviewMostPopularApp(BaseModel):
    app_id: str
    name: str
    icon: str
    summary: str
    downloads: int


class YearInReviewCategoryApp(BaseModel):
    category: str
    app_id: str
    name: str
    icon: str
    summary: str
    downloads: int


class YearInReviewCategoryGrowthApp(BaseModel):
    category: str
    app_id: str
    name: str
    icon: str
    summary: str
    growth: int
    growth_percentage: int


class YearInReviewCountry(BaseModel):
    country_code: str
    downloads: int


class YearInReviewCountryPerCapita(YearInReviewCountry):
    downloads_per_100000: float


class YearInReviewCountryGrowth(BaseModel):
    country_code: str
    downloads: int
    previous_year_downloads: int
    growth: int
    growth_percentage: int


class YearInReviewGeographicStats(BaseModel):
    top_countries: list[YearInReviewCountry] = []
    top_countries_per_capita: list[YearInReviewCountryPerCapita] | None = None
    population_year: int | None = None
    population_revision: str | None = None
    total_countries: int = 0
    fastest_growing_regions: list[YearInReviewCountryGrowth] = []


class HiddenGem(BaseModel):
    app_id: str
    name: str
    icon: str
    summary: str
    downloads: int


class TrendingCategory(BaseModel):
    category: str
    current_year_downloads: int
    previous_year_downloads: int
    growth: int
    growth_percentage: float


class PlatformStats(BaseModel):
    architecture: str
    downloads: int
    percentage: float


class YearInReviewApp(BaseModel):
    app_id: str
    name: str
    icon: str
    summary: str


class ReviewFavoriteStandout(YearInReviewApp):
    favorite_rank: int = Field(ge=1, le=MAX_STANDOUT_FAVORITE_RANK)
    download_rank: int
    favorites_chart_size: int
    downloads_chart_size: int


class ReviewFavoritePair(BaseModel):
    apps: tuple[YearInReviewApp, YearInReviewApp]
    shared_accounts: int = Field(ge=MIN_SHARED_ACCOUNTS)


class YearInReviewResult(BaseModel):
    through: datetime.date | None = None
    favorite_standouts: list[ReviewFavoriteStandout] | MISSING = Field(
        default=MISSING,
        min_length=0,
        max_length=3,
        description="Apps in the top 100 by favorites with the largest positive gap between their favorites and download percentile ranks.",
    )
    favorite_pairs: list[ReviewFavoritePair] | MISSING = Field(
        default=MISSING, min_length=0, max_length=3
    )
    unavailable_app_ids: list[str] = []
    year: int
    total_downloads: int
    new_apps_count: int
    total_apps: int
    updates_count: int
    total_downloads_change: int
    total_downloads_change_percentage: float
    top_chart_limit: int = 3
    top_games_chart_limit: int = 3
    top_apps: list[YearInReviewMostPopularApp]
    top_games: list[YearInReviewMostPopularApp]
    top_emulators: list[YearInReviewMostPopularApp]
    top_game_stores: list[YearInReviewMostPopularApp]
    top_game_utilities: list[YearInReviewMostPopularApp]
    popular_apps_by_category: list[YearInReviewCategoryApp]
    biggest_growth_by_category: list[YearInReviewCategoryGrowthApp]
    newcomers_by_category: list[YearInReviewCategoryApp]
    most_improved_by_category: list[YearInReviewCategoryGrowthApp]
    geographic_stats: YearInReviewGeographicStats | None = None
    hidden_gems: list[HiddenGem] = []
    trending_categories: list[TrendingCategory] = []
    platform_stats: list[PlatformStats] = []


# The cache key includes the function name. Bypass entries from older chart versions.
@cache.cached(ttl=86400)  # 1 day cache
async def _get_year_in_review_v5_cached(
    response: Response,
    year: int,
    locale: str = "en",
) -> YearInReviewResult:
    value = await stats.get_year_stats(year, locale)
    if value:
        response.status_code = 200
        return YearInReviewResult.model_validate(value)

    raise HTTPException(status_code=404, detail="Year statistics not available")


@router.get(
    "/{year}",
    status_code=200,
    description="The 2025 favorites charts count favorites added in 2025 that were still saved at backfill. Later removals do not change these charts.",
    responses={
        200: {"description": "Year in review statistics"},
        404: {"description": "Year statistics not available"},
        503: {"description": "Year statistics temporarily unavailable"},
    },
)
@cache.private
async def get_year_in_review(
    response: Response,
    year: int = Path(
        ge=2018,
        examples=[2025],
        description="Year to get statistics for",
    ),
    locale: str = "en",
    *,
    login: LoginStatusDep,
) -> YearInReviewResult:
    now = datetime.datetime.now(datetime.UTC)
    current_year = now.year
    current_month = now.month
    current_day = now.day

    is_late_december = current_month == 12 and current_day >= 15
    max_year = current_year if is_late_december else current_year - 1

    is_admin = False
    if login.state.logged_in() and login.user:
        with get_db("replica") as db:
            user = db.session.merge(login.user)
            is_admin = "quality-moderation" in user.permissions()

    if year > max_year and not (is_admin and year == current_year):
        raise HTTPException(
            status_code=422, detail=f"Year must be between 2018 and {max_year}"
        )

    return await _get_year_in_review_v5_cached(response, year, locale)

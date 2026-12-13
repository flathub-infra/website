"use client"

import { useLocale, useTranslations } from "next-intl"
import { toast } from "@/components/ui/toast"
import { Link } from "src/i18n/navigation"
import { useState, useMemo, useCallback, useEffect } from "react"
import { formatDownloadChange } from "src/formatDownloadChange"
import { yearInReviewSpiral } from "src/yearInReviewSpiral"
import {
  ArrowDown,
  ArrowUp,
  Check,
  Crown,
  Download,
  Info,
  Layers,
  Percent,
  RefreshCw,
  Share2,
  Sprout,
  Star,
  TrendingUp,
  Trophy,
} from "lucide-react"
import clsx from "clsx"
import { cn } from "@/lib/utils"
import LogoImage from "../LogoImage"
import { Button } from "@/components/ui/button"
import {
  appCardBase,
  Card,
  CardHeader,
  CardTitle,
  CardContent,
} from "@/components/ui/card"
import type {
  YearInReviewMostPopularApp,
  YearInReviewCategoryApp,
  YearInReviewCategoryGrowthApp,
  YearInReviewGeographicStats,
  PlatformStats,
  HiddenGem,
  TrendingCategory,
} from "../../codegen"
import { MainCategory } from "../../codegen"
import { categoryToName, stringToCategory } from "../../types/Category"
import PopulationSource from "src/components/charts/PopulationSource"
import PopulationToggle from "src/components/charts/PopulationToggle"
import ReactCountryFlag from "react-country-flag"
import styles from "./YearInReview.module.css"

const printCard = "print:bg-white print:shadow-none"
const reviewCard = `${appCardBase} ${printCard}`

const categoryOrder: MainCategory[] = [
  MainCategory.office,
  MainCategory.graphics,
  MainCategory.audiovideo,
  MainCategory.education,
  MainCategory.game,
  MainCategory.network,
  MainCategory.development,
  MainCategory.science,
  MainCategory.healthfitness,
  MainCategory.system,
  MainCategory.utility,
]

interface YearInReviewProps {
  year: number
  through?: string | null
  totalDownloads: number
  newAppsCount: number
  totalApps: number
  updatesCount: number
  totalDownloadsChange: number
  totalDownloadsChangePercentage: number
  hasPreviousYear?: boolean
  shareUrl?: string
  topApps: YearInReviewMostPopularApp[]
  topGames: YearInReviewMostPopularApp[]
  previousCharts?: {
    limits: Record<"top-apps" | "top-games", number>
    "top-apps": string[]
    "top-games": string[]
  }
  popularAppsByCategory?: YearInReviewCategoryApp[]
  biggestGrowthByCategory?: YearInReviewCategoryGrowthApp[]
  newcomersByCategory?: YearInReviewCategoryApp[]
  unavailableAppIds?: string[]
  mostImprovedByCategory?: YearInReviewCategoryGrowthApp[]
  geographicStats?: YearInReviewGeographicStats
  hiddenGems?: HiddenGem[]
  trendingCategories?: TrendingCategory[]
  platformStats?: PlatformStats[]
  hasGeographicData?: boolean
}

interface Award {
  type: "popular" | "growth" | "newcomer" | "improved"
  data: YearInReviewCategoryApp | YearInReviewCategoryGrowthApp
}

interface CategoryAppWinner {
  app_id: string
  name: string
  icon: string | null
  summary: string | null
  awards: Award[]
}

export function YearStatsGrid({
  year,
  totalDownloads,
  change,
  delta,
  hasPreviousYear,
  totalApps,
  updatesCount,
}: {
  year: number
  totalDownloads: number
  change: number
  delta: number
  hasPreviousYear: boolean
  totalApps: number
  updatesCount: number
}) {
  const t = useTranslations()
  const locale = useLocale()
  const comparison = formatDownloadChange(locale, delta, change)
  const compact = new Intl.NumberFormat(locale, {
    notation: "compact",
    maximumFractionDigits: 1,
  })
  const metrics = [
    ["total-downloads", compact.format(totalDownloads), Download],
    ["total-apps", totalApps.toLocaleString(locale), Layers],
    ["app-updates", compact.format(updatesCount), RefreshCw],
  ] as const
  return (
    <dl className="grid grid-cols-3 divide-x divide-(--line) py-6.5 max-sm:py-4">
      {metrics.map(([key, value, Icon]) => (
        <div key={key} className={clsx(styles.metric, "min-w-0 wrap-anywhere")}>
          <dt
            className={clsx(
              styles.metricLabel,
              "flex items-center gap-2 font-semibold text-(color:--subtle) max-sm:block max-sm:hyphens-auto",
            )}
          >
            <Icon
              className="shrink-0 max-sm:mb-1"
              size={17}
              aria-hidden="true"
            />
            {t(`year-in-review.${key}`)}
          </dt>
          <dd className={clsx(styles.metricValue, "mt-2")}>
            {value}
            {key === "total-downloads" &&
              hasPreviousYear &&
              comparison !== null && (
                <small
                  className={clsx(
                    styles.detail,
                    "mt-1.5 block leading-snug font-medium tracking-normal text-(color:--subtle)",
                  )}
                >
                  {t("year-in-review.downloads-vs-previous-year", {
                    year: year - 1,
                  })}
                  : {comparison}
                </small>
              )}
          </dd>
        </div>
      ))}
    </dl>
  )
}

export function TopAppsSection({
  year,
  topApps,
  topGames,
  previousCharts,
}: {
  year: number
  topApps: YearInReviewMostPopularApp[]
  topGames: YearInReviewMostPopularApp[]
  previousCharts?: YearInReviewProps["previousCharts"]
}) {
  const t = useTranslations()
  const locale = useLocale()

  function rankChange(
    chart: "top-apps" | "top-games",
    id: string,
    index: number,
  ) {
    if (!previousCharts) {
      return null
    }
    const prior = previousCharts[chart].indexOf(id)
    if (index === 0 && prior === 0) {
      const label = t("year-in-review.returning-champion", { year: year - 1 })
      return (
        <span
          title={label}
          className="text-flathub-status-yellow dark:text-flathub-status-yellow-dark"
        >
          <Crown size={16} aria-hidden />
          <span className="sr-only">{label}</span>
        </span>
      )
    }
    const outsideTopTen = prior < 0
    if (
      prior === index ||
      (outsideTopTen && previousCharts.limits[chart] < 10)
    ) {
      return null
    }
    const movedUp = prior > index
    const Icon = outsideTopTen ? Star : movedUp ? ArrowUp : ArrowDown
    const label = outsideTopTen
      ? t("year-in-review.outside-previous-top-ten")
      : t("year-in-review.previous-rank", { rank: prior + 1, year: year - 1 })
    return (
      <span
        title={label}
        className={clsx(
          styles.caption,
          "inline-flex items-center justify-center gap-0.5 rounded px-1 py-0.5 leading-none font-bold tabular-nums",
          outsideTopTen
            ? "bg-flathub-celestial-blue/15 text-flathub-celestial-blue-dark dark:text-flathub-celestial-blue-light"
            : movedUp
              ? "bg-flathub-status-green/20 text-foreground dark:text-flathub-status-green-dark"
              : "bg-flathub-status-yellow/25 text-foreground dark:text-flathub-status-yellow-dark",
        )}
      >
        <Icon size={12} strokeWidth={2.5} aria-hidden />
        {!outsideTopTen && (
          <span aria-hidden>
            {Math.abs(prior - index).toLocaleString(locale)}
          </span>
        )}
        <span className="sr-only">{label}</span>
      </span>
    )
  }

  const charts = [
    [topApps, "top-apps"],
    [topGames, "top-games"],
  ] as const
  if (!charts.some(([apps]) => apps?.length)) {
    return null
  }

  return (
    <div className="grid gap-7 md:grid-cols-2">
      {charts.map(
        ([apps, key]) =>
          apps?.length > 0 && (
            <section key={key} className={`${reviewCard} overflow-hidden`}>
              <h2
                className={clsx(
                  styles.rankingTitle,
                  "border-b border-(--line) px-5.5 py-4.5 dark:bg-muted/30 print:bg-white",
                )}
              >
                {t(`year-in-review.${key}`)}
              </h2>
              <ol className="divide-y divide-(--line)">
                {apps.slice(0, 5).map((app, index) => (
                  <li key={app.app_id}>
                    <Link
                      className={clsx(
                        styles.ranking,
                        "grid items-center gap-3 px-5 py-4 text-inherit hover:bg-accent max-sm:gap-2 max-sm:px-3",
                      )}
                      href={`/apps/${app.app_id}`}
                    >
                      <span className="flex flex-col items-center gap-1 text-sm font-semibold tabular-nums text-(color:--subtle)">
                        {(index + 1).toLocaleString(locale, {
                          minimumIntegerDigits: 2,
                        })}
                        {rankChange(key, app.app_id, index)}
                      </span>
                      <div>
                        {app.icon && (
                          <LogoImage
                            iconUrl={app.icon}
                            appName={app.name}
                            size={64}
                          />
                        )}
                      </div>
                      <div>
                        <strong
                          className={clsx(styles.appName, "wrap-anywhere")}
                        >
                          {app.name}
                        </strong>
                        <small
                          className={clsx(
                            styles.detail,
                            "block truncate text-(color:--subtle)",
                          )}
                        >
                          {app.summary}
                        </small>
                      </div>
                      <div className="text-end font-semibold">
                        {new Intl.NumberFormat(locale, {
                          notation: "compact",
                          maximumFractionDigits: 1,
                        }).format(app.downloads)}
                        <small
                          className={clsx(
                            styles.caption,
                            "block font-normal text-(color:--subtle)",
                          )}
                        >
                          {t("downloads")}
                        </small>
                      </div>
                    </Link>
                  </li>
                ))}
              </ol>
            </section>
          ),
      )}
    </div>
  )
}

export function GeographicInsightsSection({
  geographicStats,
}: {
  geographicStats: YearInReviewGeographicStats
}) {
  const t = useTranslations()
  const locale = useLocale()
  const regionDisplay = useMemo(
    () => new Intl.DisplayNames([locale || "en"], { type: "region" }),
    [locale],
  )
  const [normalizePopulation, setNormalizePopulation] = useState(false)
  const hasPopulation =
    geographicStats?.top_countries_per_capita != null &&
    geographicStats.population_year != null &&
    geographicStats.population_revision != null
  const perCapita = normalizePopulation && hasPopulation
  const topCountries = perCapita
    ? geographicStats.top_countries_per_capita!
    : (geographicStats?.top_countries ?? [])

  if (!geographicStats) {
    return null
  }

  return (
    <Card className={cn("gap-3", printCard)}>
      <CardHeader className="px-4 sm:px-6">
        <CardTitle className="text-xl font-black flex items-center gap-2">
          <h2 className="flex items-center gap-2">
            <span>{t("year-in-review.geographic-insights")}</span>
          </h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-0 px-4 sm:px-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-baseline gap-2 text-sm text-foreground/70">
            <span className="text-2xl font-bold tabular-nums text-foreground">
              {new Intl.NumberFormat(locale).format(
                geographicStats.total_countries,
              )}
            </span>
            <span>{t("year-in-review.countries-reached")}</span>
          </div>
          <PopulationToggle
            inline
            checked={perCapita}
            onCheckedChange={setNormalizePopulation}
            disabled={!hasPopulation}
          />
        </div>

        {/* Share the heading, column labels, and five ranked rows on desktop. */}
        <div
          className={clsx(
            styles.countryLists,
            "grid gap-7 lg:grid-cols-2 lg:gap-x-10 lg:gap-y-0",
          )}
        >
          {/* Fastest Growing Regions */}
          {geographicStats.fastest_growing_regions &&
            geographicStats.fastest_growing_regions.length > 0 && (
              <div className="order-2 min-w-0 lg:row-span-full lg:grid lg:grid-rows-subgrid">
                <h3 className="mb-3 text-sm font-semibold">
                  {t("year-in-review.fastest-growing-regions")}
                </h3>
                <div className="flex items-center justify-between gap-4 border-b border-border/60 pb-2 text-xs text-foreground/70">
                  <span>{t("country-downloads.country")}</span>
                  <span className="text-end">
                    {t("year-in-review.annual-growth")}
                  </span>
                </div>
                <div
                  className="lg:row-span-5 lg:grid lg:grid-rows-subgrid"
                  role="list"
                  aria-label={t("year-in-review.fastest-growing-regions")}
                >
                  {geographicStats.fastest_growing_regions.map(
                    (region, idx) => {
                      const countryName =
                        regionDisplay.of(region.country_code) ||
                        region.country_code
                      return (
                        <div
                          key={region.country_code}
                          role="listitem"
                          className="flex items-center gap-3 border-b border-border/50 py-3.5 last:border-0"
                        >
                          <span className="w-3 text-xs tabular-nums text-foreground/70">
                            {idx + 1}.
                          </span>
                          <ReactCountryFlag
                            countryCode={region.country_code}
                            aria-hidden="true"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="text-sm">{countryName}</div>
                          </div>
                          <div
                            className={clsx(
                              styles.growth,
                              "ms-auto text-end text-sm font-semibold tabular-nums",
                            )}
                          >
                            {new Intl.NumberFormat(locale, {
                              style: "percent",
                              signDisplay: "always",
                            }).format(region.growth_percentage / 100)}
                            <small className="block text-end font-normal text-(color:--subtle)">
                              {t("year-in-review.more-downloads", {
                                count: region.growth,
                              })}
                            </small>
                          </div>
                        </div>
                      )
                    },
                  )}
                </div>
              </div>
            )}

          {/* Top Countries */}
          {geographicStats.top_countries && (
            <div className="order-1 min-w-0 lg:row-span-full lg:grid lg:grid-rows-subgrid">
              <h3 className="mb-3 text-sm font-semibold">
                {t("year-in-review.top-countries")}
              </h3>
              <div className="flex items-center justify-between gap-4 border-b border-border/60 pb-2 text-xs text-foreground/70">
                <span>{t("country-downloads.country")}</span>
                <span className="text-end">
                  {t(
                    perCapita
                      ? "country-downloads.per-100000"
                      : "country-downloads.total-downloads",
                  )}
                </span>
              </div>
              <div
                className="lg:row-span-5 lg:grid lg:grid-rows-subgrid"
                role="list"
                aria-label={t("year-in-review.top-countries")}
              >
                {topCountries.slice(0, 5).map((country, idx) => {
                  const countryName =
                    regionDisplay.of(country.country_code) ||
                    country.country_code
                  return (
                    <div
                      key={country.country_code}
                      role="listitem"
                      className={clsx(
                        styles.country,
                        "grid items-center gap-2 border-b border-border/50 py-3.5 last:border-0",
                      )}
                    >
                      <span className="text-xs tabular-nums text-foreground/70">
                        {idx + 1}.
                      </span>
                      <div className="flex min-w-0 items-center gap-2">
                        <ReactCountryFlag
                          countryCode={country.country_code}
                          aria-hidden="true"
                        />
                        <div className="min-w-0 text-sm">{countryName}</div>
                      </div>
                      <div className="text-end text-base font-semibold tabular-nums">
                        {perCapita &&
                        "downloads_per_100000" in country &&
                        typeof country.downloads_per_100000 === "number" ? (
                          <>
                            <div>
                              {new Intl.NumberFormat(locale, {
                                maximumFractionDigits: 2,
                              }).format(country.downloads_per_100000)}
                              <span className="sr-only">
                                {" "}
                                {t("country-downloads.per-100000")}
                              </span>
                            </div>
                            <div className="mt-0.5 text-xs font-normal text-foreground/70">
                              {t("country-downloads.x-total", {
                                x: new Intl.NumberFormat(locale).format(
                                  country.downloads,
                                ),
                              })}
                            </div>
                          </>
                        ) : (
                          new Intl.NumberFormat(locale, {
                            notation: "compact",
                            maximumFractionDigits: 1,
                          }).format(country.downloads)
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
        <div className="mt-5 flex flex-wrap items-start justify-between gap-x-6 gap-y-2 border-t border-border/60 pt-3">
          <p className="m-0 text-xs text-foreground/70">
            {t("country-downloads.summary")}
          </p>
          {perCapita && (
            <PopulationSource
              year={geographicStats.population_year!}
              revision={geographicStats.population_revision!}
            >
              <p>{t("year-in-review.per-capita-description")}</p>
            </PopulationSource>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

export function CategoryHighlightsSection({
  categoriesData,
}: {
  categoriesData: {
    category: string
    category_name: string
    winners: CategoryAppWinner[]
  }[]
}) {
  const t = useTranslations()
  const locale = useLocale()

  const [picked, setPicked] = useState("")
  if (!categoriesData || categoriesData.length === 0) {
    return null
  }

  const labels = {
    popular: "most-popular",
    growth: "biggest-growth",
    newcomer: "newcomer-of-year",
    improved: "most-improved",
  } as const
  const active = (
    categoriesData.find((cat) => cat.category === picked) ?? categoriesData[0]
  ).category
  const awardIcons = {
    popular: Trophy,
    growth: TrendingUp,
    improved: Percent,
    newcomer: Sprout,
  }
  const definitions = [
    ["popular", "most-popular-description"],
    ["growth", "biggest-growth-description"],
    ["newcomer", "newcomer-description"],
    ["improved", "most-improved-description"],
  ] as const
  const compact = new Intl.NumberFormat(locale, {
    notation: "compact",
    maximumFractionDigits: 1,
  })
  const percent = new Intl.NumberFormat(locale, {
    style: "percent",
    signDisplay: "always",
  })
  const pickerButton =
    "cursor-pointer rounded-md px-3 py-1.75 text-start aria-[pressed=false]:hover:bg-foreground/5 aria-pressed:bg-secondary aria-pressed:text-secondary-foreground aria-pressed:font-semibold"
  const awardLabel =
    "flex items-center gap-1.5 [&_svg]:shrink-0 [&_svg]:text-(color:--chart-1)"
  return (
    <section className={clsx(reportPanel, styles.highlights, "print:bg-none")}>
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4.5">
        <h2 className={styles.highlightsTitle}>
          {t("year-in-review.category-highlights")}
        </h2>
        <select
          className="w-full rounded-md bg-(--paper) px-3 py-2 font-semibold sm:w-auto sm:max-w-full lg:hidden print:hidden"
          aria-label={t("year-in-review.category-highlights")}
          value={active}
          onChange={(event) => setPicked(event.target.value)}
        >
          {categoriesData.map((cat) => (
            <option key={cat.category} value={cat.category}>
              {cat.category_name}
            </option>
          ))}
        </select>
      </div>
      <div className={clsx(styles.categories, "lg:grid lg:gap-6 print:block")}>
        <div
          className="hidden flex-col gap-0.5 py-3.5 pe-4 lg:flex print:hidden"
          role="group"
          aria-label={t("year-in-review.category-highlights")}
        >
          {categoriesData.map((cat) => (
            <button
              className={pickerButton}
              type="button"
              key={cat.category}
              aria-pressed={cat.category === active}
              onClick={() => setPicked(cat.category)}
            >
              {cat.category_name}
            </button>
          ))}
        </div>
        <div>
          {categoriesData.map((cat) => {
            const headliner = cat.winners.find((app) =>
              app.awards.some((award) => award.type === "popular"),
            )
            const lineup = headliner
              ? [headliner, ...cat.winners.filter((app) => app !== headliner)]
              : cat.winners
            return (
              <section
                key={cat.category}
                className={clsx(
                  styles.category,
                  "data-[inactive=true]:hidden print:data-[inactive=true]:block",
                )}
                data-inactive={active !== cat.category}
              >
                <h3
                  className={clsx(
                    styles.categoryTitle,
                    "hidden font-bold wrap-anywhere print:block print:break-after-avoid",
                  )}
                >
                  {cat.category_name}
                </h3>
                <ul className="grid gap-x-8 gap-y-7 md:grid-cols-2 md:gap-y-10">
                  {lineup.map((app) => (
                    <li key={app.app_id} className="print:break-inside-avoid">
                      <Link
                        className={clsx(
                          styles.winner,
                          "group grid items-start gap-4 text-inherit hover:no-underline",
                        )}
                        href={`/apps/${app.app_id}`}
                      >
                        {app.icon && (
                          <LogoImage
                            iconUrl={app.icon}
                            appName={app.name}
                            size={64}
                          />
                        )}
                        <div className="col-start-2 wrap-anywhere">
                          <bdi className="block text-xl leading-tight font-bold group-hover:text-(color:--chart-1) group-focus-visible:text-(color:--chart-1) md:text-2xl">
                            {app.name}
                          </bdi>
                          <small className="block text-sm text-(color:--subtle)">
                            {app.summary}
                          </small>
                          <dl className="mt-2.5 flex flex-wrap gap-x-6.5 gap-y-2">
                            {app.awards.map((award) => {
                              const data = award.data
                              const Icon = awardIcons[award.type]
                              const value =
                                award.type === "growth" && "growth" in data
                                  ? t("year-in-review.more-downloads", {
                                      count: data.growth,
                                    })
                                  : "growth_percentage" in data
                                    ? t("year-in-review.x-growth-formatted", {
                                        percentage: percent.format(
                                          data.growth_percentage / 100,
                                        ),
                                      })
                                    : t("x-downloads", {
                                        x: compact.format(data.downloads),
                                        count: compact.format(data.downloads),
                                      })
                              return (
                                <div key={award.type}>
                                  <dt
                                    className={clsx(
                                      awardLabel,
                                      styles.detail,
                                      "font-medium text-(color:--subtle)",
                                    )}
                                  >
                                    <Icon size={16} aria-hidden="true" />
                                    {t(`year-in-review.${labels[award.type]}`)}
                                  </dt>
                                  <dd className="font-semibold tabular-nums">
                                    {value}
                                  </dd>
                                </div>
                              )
                            })}
                          </dl>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}
        </div>
      </div>
      <section className="border-t border-(--divider) pt-4.5 text-(color:--subtle)">
        <h3 className="font-semibold text-card-foreground print:text-black">
          {t("year-in-review.award-guide")}
        </h3>
        <dl className="mt-4 grid items-start gap-x-6 gap-y-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          {definitions.map(([type, description]) => {
            const Icon = awardIcons[type]
            return (
              <div
                key={type}
                className={clsx(styles.definition, "grid gap-x-1.5")}
              >
                <dt className="col-span-2 grid grid-cols-subgrid items-center font-semibold text-card-foreground">
                  <Icon
                    size={16}
                    className="text-(color:--chart-1)"
                    aria-hidden="true"
                  />
                  {t(`year-in-review.${labels[type]}`)}
                </dt>
                <dd className="col-start-2 mt-1">
                  {t(`year-in-review.${description}`)}
                </dd>
              </div>
            )
          })}
        </dl>
      </section>
    </section>
  )
}

export function HiddenGemsSection({ hiddenGems }: { hiddenGems: HiddenGem[] }) {
  const t = useTranslations()
  const locale = useLocale()

  if (!hiddenGems || hiddenGems.length === 0) {
    return null
  }

  return (
    <section
      className={clsx(
        styles.gems,
        "rounded-xl shadow-md",
        printCard,
        "print:text-black",
      )}
    >
      <h2 className={styles.gemsTitle}>{t("year-in-review.hidden-gems")}</h2>
      <p className={clsx(styles.description, "mt-2 mb-6")}>
        {t("year-in-review.hidden-gems-description")}
      </p>
      <ul className={clsx(styles.gemList, "grid gap-5 max-md:gap-0")}>
        {hiddenGems.map((app) => (
          <li className="min-w-0" key={app.app_id}>
            <Link
              href={`/apps/${app.app_id}`}
              className={clsx(
                styles.gem,
                "group flex h-full flex-col items-start gap-2.5 text-inherit max-md:grid max-md:items-center max-md:gap-x-4 max-md:gap-y-0.5 max-md:border-t max-md:border-current/20 max-md:py-3 max-md:data-[has-icon=false]:grid-cols-1 max-md:data-[has-icon=true]:[&>:first-child]:row-span-2 [&_img]:size-19 max-md:[&_img]:size-13.5",
              )}
              data-has-icon={Boolean(app.icon)}
            >
              {app.icon && (
                <LogoImage iconUrl={app.icon} appName={app.name} size={96} />
              )}
              <div>
                <bdi className="text-xl font-bold tracking-tight group-hover:underline max-md:text-lg">
                  {app.name}
                </bdi>
                <small className="block text-sm">{app.summary}</small>
              </div>
              <small
                className={clsx(
                  "mt-auto block text-xs",
                  app.icon && "max-md:col-start-2",
                )}
              >
                {t("x-downloads", {
                  x: new Intl.NumberFormat(locale, {
                    notation: "compact",
                    maximumFractionDigits: 1,
                  }).format(app.downloads),
                })}
              </small>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

const reportPanel = `${reviewCard} min-w-0 ${styles.panel}`
const platformColor = (index: number) => `var(--chart-${(index % 10) + 1})`
export function PlatformDiversitySection({
  platformStats,
}: {
  platformStats: PlatformStats[]
}) {
  const t = useTranslations()
  const locale = useLocale()

  if (!platformStats || platformStats.length === 0) {
    return null
  }

  return (
    <section
      className={clsx(reportPanel, styles.platforms, "md:grid md:gap-x-8")}
    >
      <h2 className={clsx(styles.panelTitle, "md:row-span-2 md:self-center")}>
        {t("year-in-review.platform-downloads")}
      </h2>
      <div
        aria-hidden="true"
        className="mt-4 flex h-3 overflow-hidden rounded-sm bg-muted md:mt-0"
      >
        {platformStats.map((platform, index) => (
          <span
            key={platform.architecture}
            className={clsx(
              styles.segment,
              "w-(--share) bg-(--platform-color)",
            )}
            style={
              {
                "--share": `${platform.percentage}%`,
                "--platform-color": platformColor(index),
              } as React.CSSProperties
            }
          />
        ))}
      </div>
      <ul className="mt-3 flex flex-wrap justify-between gap-4 tabular-nums">
        {platformStats.map((platform, index) => (
          <li
            key={platform.architecture}
            className="group last:not-only:text-end"
          >
            <div className="flex flex-wrap items-baseline gap-x-1.5">
              <span
                aria-hidden="true"
                className={clsx(
                  styles.marker,
                  "size-2 self-center rounded-xs bg-(--platform-color)",
                )}
                style={
                  {
                    "--platform-color": platformColor(index),
                  } as React.CSSProperties
                }
              />
              <bdi aria-hidden="true">{platform.architecture}</bdi>
              <strong
                role="meter"
                aria-label={platform.architecture}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={platform.percentage}
              >
                {new Intl.NumberFormat(locale, {
                  style: "percent",
                  minimumFractionDigits: 1,
                  maximumFractionDigits: 1,
                }).format(platform.percentage / 100)}
              </strong>
            </div>
            <small className="text-sm text-(color:--subtle)">
              {t("x-downloads", {
                x: new Intl.NumberFormat(locale, {
                  notation: "compact",
                  maximumFractionDigits: 1,
                }).format(platform.downloads),
              })}
            </small>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function TrendingCategoriesSection({
  trendingCategories,
  biggestGrowthByCategory,
  unavailableAppIds,
  getCategoryDisplayName,
  year,
}: {
  trendingCategories: TrendingCategory[]
  biggestGrowthByCategory?: YearInReviewCategoryGrowthApp[]
  unavailableAppIds?: string[]
  getCategoryDisplayName: (c: string) => string
  year: number
}) {
  const t = useTranslations()
  const locale = useLocale()

  if (!trendingCategories || trendingCategories.length === 0) {
    return null
  }

  const rows = trendingCategories.map((cat) => ({
    cat,
    leader: biggestGrowthByCategory?.find(
      (app) => app.category === cat.category && app.growth > 0,
    ),
  }))
  const compact = new Intl.NumberFormat(locale, {
    notation: "compact",
    maximumFractionDigits: 1,
  })
  const percent = new Intl.NumberFormat(locale, {
    style: "percent",
    signDisplay: "always",
    maximumFractionDigits: 0,
  })
  return (
    <section className={reportPanel}>
      <h2 className={styles.panelTitle}>
        {t("year-in-review.trending-categories")}
      </h2>
      <p
        className={clsx(
          styles.trendDescription,
          "mt-1 mb-4 text-sm text-(color:--subtle)",
        )}
      >
        {t("year-in-review.trending-categories-description")}
      </p>
      <ul className={clsx(styles.trends, "grid gap-x-8")}>
        {rows.map(({ cat, leader }) => {
          return (
            <li
              key={cat.category}
              className="min-w-0 border-t border-(--line) py-4 last:pb-0 lg:row-span-4 lg:grid lg:grid-rows-subgrid lg:pb-0"
            >
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-base leading-tight font-semibold">
                  {getCategoryDisplayName(cat.category)}
                </h3>
                <strong className="text-xl leading-none tracking-tight text-(color:--chart-1) tabular-nums">
                  {percent.format(cat.growth_percentage / 100)}
                </strong>
              </div>
              <div
                aria-hidden="true"
                className="mt-3 flex h-3 overflow-hidden rounded-sm"
              >
                <span
                  className={clsx(
                    styles.baseline,
                    "grow-(--downloads) bg-muted-foreground",
                  )}
                  style={
                    {
                      "--downloads": cat.previous_year_downloads,
                    } as React.CSSProperties
                  }
                />
                <span
                  className={clsx(styles.increase, "grow-(--downloads)")}
                  style={{ "--downloads": cat.growth } as React.CSSProperties}
                />
              </div>
              <div className="mt-1.5 flex justify-between gap-3 text-sm text-(color:--subtle) tabular-nums">
                {[
                  [year - 1, cat.previous_year_downloads],
                  [year, cat.current_year_downloads],
                ].map(([label, downloads]) => (
                  <span
                    key={label}
                    role="meter"
                    aria-label={String(label)}
                    aria-valuemin={0}
                    aria-valuemax={cat.current_year_downloads}
                    aria-valuenow={downloads}
                    aria-valuetext={t("x-downloads", {
                      x: downloads.toLocaleString(locale),
                    })}
                  >
                    {label} · {compact.format(downloads)}
                  </span>
                ))}
              </div>
              {leader && (
                <p className="mt-3 mb-0! text-sm leading-snug text-(color:--subtle)">
                  {t.rich("year-in-review.category-gain", {
                    app: leader.name,
                    count: leader.growth,
                    link: (text) =>
                      unavailableAppIds?.includes(leader.app_id) ? (
                        <bdi>{text}</bdi>
                      ) : (
                        <Link
                          href={`/apps/${leader.app_id}`}
                          className="font-semibold underline"
                        >
                          {text}
                        </Link>
                      ),
                  })}
                </p>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function ShareReview({ url }: { url: string }) {
  const t = useTranslations()
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle")
  const Icon = status === "copied" ? Check : Share2

  useEffect(() => {
    if (status !== "copied") {
      return
    }
    const timer = setTimeout(() => setStatus("idle"), 3000)
    return () => clearTimeout(timer)
  }, [status])

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url)
      setStatus("copied")
      toast.success(t("copy-success"), { id: "year-in-review-share" })
    } catch {
      setStatus("failed")
    }
  }

  return (
    <>
      <Button
        type="button"
        variant={null}
        className="min-h-11 max-w-full rounded-full bg-current/10 px-3 font-semibold whitespace-normal hover:bg-current/15 active:bg-current/20 @max-[17.25rem]:size-11 print:hidden"
        title={t("share")}
        onClick={copyLink}
      >
        <Icon size={18} data-icon="inline-start" aria-hidden />
        <span className="@max-[17.25rem]:sr-only">{t("share")}</span>
      </Button>
      <div
        role="status"
        className={
          status === "failed"
            ? "order-last w-full text-sm print:hidden"
            : "sr-only"
        }
      >
        {status === "failed" && (
          <>
            {t("copy-failed")}
            <code
              dir="ltr"
              className="mt-2 block w-fit max-w-full cursor-text rounded-lg bg-current/10 px-3 py-2 wrap-anywhere select-all"
            >
              {url}
            </code>
          </>
        )}
      </div>
    </>
  )
}

export function YearInReview({
  year,
  through,
  totalDownloads,
  newAppsCount,
  totalApps,
  updatesCount,
  totalDownloadsChange,
  totalDownloadsChangePercentage,
  hasPreviousYear = true,
  shareUrl,
  previousCharts,
  topApps,
  topGames,
  biggestGrowthByCategory,
  newcomersByCategory,
  unavailableAppIds,
  mostImprovedByCategory,
  popularAppsByCategory,
  geographicStats,
  hiddenGems,
  trendingCategories,
  platformStats,
  hasGeographicData = true,
}: YearInReviewProps) {
  const t = useTranslations()
  const locale = useLocale()

  const seeds = useMemo(() => yearInReviewSpiral(newAppsCount), [newAppsCount])
  const arrivals = newcomersByCategory
    ?.filter(
      (app, index, all) =>
        all.findIndex((entry) => entry.app_id === app.app_id) === index,
    )
    .slice(0, 3)
  const getCategoryDisplayName = useCallback(
    (category: string): string => {
      const mainCategory = stringToCategory(category)
      return mainCategory ? categoryToName(mainCategory, t) : category
    },
    [t],
  )

  const filteredPlatformStats = useMemo(() => {
    if (!platformStats) {
      return undefined
    }
    return platformStats.filter((stat) => stat.percentage > 0.1)
  }, [platformStats])

  const categoriesData = useMemo(() => {
    const categoryMap = new Map<string, CategoryAppWinner[]>()

    const addWinner = (
      category: string,
      app: YearInReviewCategoryApp | YearInReviewCategoryGrowthApp,
      awardType: Award["type"],
    ) => {
      if (!categoryMap.has(category)) {
        categoryMap.set(category, [])
      }
      const winners = categoryMap.get(category)!
      const existingWinner = winners.find((w) => w.app_id === app.app_id)

      if (existingWinner) {
        existingWinner.awards.push({ type: awardType, data: app })
      } else {
        winners.push({
          app_id: app.app_id,
          name: app.name,
          icon: app.icon,
          summary: app.summary,
          awards: [{ type: awardType, data: app }],
        })
      }
    }

    popularAppsByCategory?.forEach((app) =>
      addWinner(app.category, app, "popular"),
    )
    biggestGrowthByCategory?.forEach((app) =>
      addWinner(app.category, app, "growth"),
    )
    newcomersByCategory?.forEach((app) =>
      addWinner(app.category, app, "newcomer"),
    )
    mostImprovedByCategory?.forEach((app) =>
      addWinner(app.category, app, "improved"),
    )

    return Array.from(categoryMap.entries())
      .map(([category, winners]) => ({
        category,
        category_name: getCategoryDisplayName(category),
        winners,
      }))
      .sort((a, b) => {
        const aCat = stringToCategory(a.category)
        const bCat = stringToCategory(b.category)

        const aIndex =
          aCat && categoryOrder.includes(aCat)
            ? categoryOrder.indexOf(aCat)
            : categoryOrder.length + 1
        const bIndex =
          bCat && categoryOrder.includes(bCat)
            ? categoryOrder.indexOf(bCat)
            : categoryOrder.length + 1

        if (aIndex === bIndex) {
          return a.category.localeCompare(b.category)
        }
        return aIndex - bIndex
      })
  }, [
    popularAppsByCategory,
    biggestGrowthByCategory,
    newcomersByCategory,
    mostImprovedByCategory,
    getCategoryDisplayName,
  ])

  return (
    <div
      className={clsx(
        styles.review,
        "text-card-foreground dark:scheme-dark print:scheme-light print:text-black [&_:is(a,button,select,summary):focus-visible]:outline-2 [&_:is(a,button,select,summary):focus-visible]:outline-ring [&_:is(a,button,select,summary):focus-visible]:-outline-offset-3",
      )}
    >
      <div>
        <section className={`${reviewCard} mb-10 overflow-hidden`}>
          <header
            className={clsx(styles.hero, "print:bg-none print:text-black")}
          >
            <div className="@container flex flex-wrap items-center gap-x-3 gap-y-4">
              <h1 className={clsx(styles.title, "text-balance wrap-anywhere")}>
                {t("year-in-review.title", { year })}
              </h1>
              {shareUrl && <ShareReview url={shareUrl} />}
              <div className="w-full">
                <div className={clsx(styles.intro, "text-pretty")}>
                  {t("year-in-review.description")}
                </div>
                {through && through < `${year}-12-31` && (
                  <p className="mt-4 flex items-center gap-2 text-sm font-semibold">
                    <Info className="size-4 shrink-0" aria-hidden />
                    <time dateTime={through}>
                      {t("year-in-review.data-through", {
                        date: new Intl.DateTimeFormat(locale, {
                          dateStyle: "long",
                          timeZone: "UTC",
                        }).format(new Date(through)),
                      })}
                    </time>
                  </p>
                )}
              </div>
            </div>
          </header>
          <YearStatsGrid
            year={year}
            totalDownloads={totalDownloads}
            delta={totalDownloadsChange}
            change={totalDownloadsChangePercentage}
            hasPreviousYear={
              hasPreviousYear && totalDownloads - totalDownloadsChange > 0
            }
            totalApps={totalApps}
            updatesCount={updatesCount}
          />
        </section>

        {/* Popular Apps Section */}
        <section className="mb-24">
          <TopAppsSection
            year={year}
            previousCharts={previousCharts}
            topApps={topApps}
            topGames={topGames}
          />
        </section>

        <div className={clsx(styles.sections, "grid")}>
          <section
            className={clsx(
              reviewCard,
              styles.arrivals,
              "grid items-center py-5 max-md:gap-4",
            )}
          >
            <div className="min-w-0 only:col-span-full">
              <h2
                className={clsx(
                  styles.arrivalsTitle,
                  "text-start leading-tight font-semibold",
                )}
              >
                {t("year-in-review.arrivals", { count: newAppsCount, year })}
              </h2>
              {newAppsCount > 0 && !!arrivals?.length && (
                <>
                  <p className="mt-2 text-sm text-(color:--subtle)">
                    {t("year-in-review.meet-arrivals")}
                  </p>
                  <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
                    {arrivals.map((app) => {
                      const content = (
                        <span className="inline-flex items-center gap-2 py-1 font-semibold">
                          {app.icon && (
                            <LogoImage
                              iconUrl={app.icon}
                              appName={app.name}
                              size={24}
                            />
                          )}
                          <bdi className="wrap-anywhere">{app.name}</bdi>
                        </span>
                      )
                      return (
                        <li key={app.app_id}>
                          {unavailableAppIds?.includes(app.app_id) ? (
                            content
                          ) : (
                            <Link
                              href={`/apps/${app.app_id}`}
                              className="hover:underline"
                            >
                              {content}
                            </Link>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                </>
              )}
            </div>
            {newAppsCount > 0 && (
              <svg
                className="col-start-1 row-start-1 max-h-63.75 w-full max-sm:max-h-43"
                aria-hidden="true"
                viewBox="-102 -99 204 207"
              >
                <defs>
                  <linearGradient
                    className={styles.spectrum}
                    id={`review-spectrum-${year}`}
                    gradientUnits="userSpaceOnUse"
                    x1="-70"
                    y1="-70"
                    x2="70"
                    y2="70"
                  >
                    <stop />
                    <stop offset=".5" />
                    <stop offset="1" />
                  </linearGradient>
                </defs>
                {seeds.map((seed, i) => (
                  <circle
                    key={i}
                    cx={seed.x}
                    cy={seed.y}
                    r={Math.min(9, 72 / Math.sqrt(newAppsCount))}
                    fill={`url(#review-spectrum-${year})`}
                  />
                ))}
              </svg>
            )}
          </section>
          {!!hiddenGems?.length && (
            <HiddenGemsSection hiddenGems={hiddenGems} />
          )}
          {!!categoriesData.length && (
            <CategoryHighlightsSection categoriesData={categoriesData} />
          )}
          {hasGeographicData && geographicStats && (
            <GeographicInsightsSection geographicStats={geographicStats} />
          )}
          <div className="grid gap-5">
            {!!trendingCategories?.length && (
              <TrendingCategoriesSection
                unavailableAppIds={unavailableAppIds}
                biggestGrowthByCategory={biggestGrowthByCategory}
                trendingCategories={trendingCategories}
                getCategoryDisplayName={getCategoryDisplayName}
                year={year}
              />
            )}
            <PlatformDiversitySection platformStats={filteredPlatformStats} />
          </div>
        </div>
      </div>
    </div>
  )
}

"use client"

import { pageContent, pageTitle } from "src/components/page-styles"
import {
  CloudDownload,
  CalendarIcon,
  ListIcon,
  BadgeCheck,
  MonitorCheck,
} from "lucide-react"
import ListBox from "../../../src/components/application/ListBox"
import { tryParseCategory } from "../../../src/types/Category"
import { useUserContext } from "../../../src/context/user-info"
import { Permission, StatsResult } from "../../../src/codegen/model"
import {
  useGetQualityModerationStatsByCategoryQualityModerationStatsByCategoryGet,
  useGetQualityModerationStatsQualityModerationFailedByGuidelineGet,
} from "../../../src/codegen"
import { barX, defineChart, lineY, stack } from "@tanstack/charts"
import { crosshair } from "@tanstack/charts/crosshair"
import { createCategoryDistributionChart } from "src/components/charts/category-distribution"
import { rectangleFocusStates } from "src/components/charts/rectangle-focus"
import {
  compareVersions,
  formatRuntimeLabel,
} from "src/components/charts/statistics-chart-utils"
import { scaleBand } from "@tanstack/charts/scales/band"
import { scaleLinear } from "@tanstack/charts/scales/linear"
import { scaleOrdinal } from "@tanstack/charts/scales/ordinal"
import { tooltip } from "@tanstack/charts/tooltip"
import { primaryStroke } from "../../../src/chartComponents"
import { useMemo, useState, type JSX } from "react"
import { ChartLegendItems, TanstackChart } from "src/components/charts/chart"
import clsx from "clsx"
import { useLocale, useTranslations } from "next-intl"
import { useRouter } from "src/i18n/navigation"
import { getIntlLocale } from "src/localize"
import CountryStatistics from "src/components/charts/CountryStatistics"
export { FlathubWorldMap } from "src/components/charts/CountryStatistics"

interface StatisticsClientProps {
  stats: StatsResult
  runtimes: { [key: string]: number }
  locale: string
  countryNames: Record<string, string>
}

const GUIDELINE_CHART_COLORS = {
  passed: "oklch(var(--flathub-status-green))",
  not_passed: "oklch(var(--flathub-status-red))",
  unrated: "oklch(var(--flathub-sonic-silver))",
}

export const DownloadsPerCountry = ({
  stats,
  countryNames,
}: {
  stats: StatsResult
  countryNames: Record<string, string>
}) => (
  <div className="mt-12">
    <CountryStatistics stats={stats} countryNames={countryNames} />
  </div>
)

const TimeSeriesChart = ({
  title,
  description,
  data,
  monthly = false,
}: {
  title: string
  description?: string
  data: { date: string; value: number }[]
  monthly?: boolean
}) => {
  const t = useTranslations()
  const locale = useLocale()

  const { monthFormat, dateFormat } = useMemo(() => {
    const intlLocale = getIntlLocale(locale)
    return {
      monthFormat: new Intl.DateTimeFormat(intlLocale, {
        calendar: "gregory",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }),
      dateFormat: new Intl.DateTimeFormat(intlLocale, {
        calendar: "gregory",
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }),
    }
  }, [locale])
  const dateValue = (date: string, formatter: Intl.DateTimeFormat) =>
    formatter.format(new Date(`${date}T00:00:00Z`))

  const stroke = primaryStroke
  const definition = useMemo(
    () =>
      defineChart({
        marks: [
          lineY(data, {
            x: "date",
            y: "value",
            stroke,
            strokeWidth: 3,
          }),
          crosshair({ x: { label: true }, y: false }),
        ],
        scales: {
          x: {
            scale: () => scaleBand<string>().padding(0.2),
            axis: {
              ticks: {
                size: 0,
                spacing: 104,
                format: (date) => dateValue(date, monthFormat),
              },
            },
          },
          y: {
            scale: scaleLinear,
            nice: true,
            grid: true,
            axis: {
              ticks: {
                format: (value) => value.toLocaleString(locale),
              },
            },
          },
        },
        focus: "nearest-x",
        maxFocusDistance: Number.POSITIVE_INFINITY,
        tooltip: {
          use: tooltip,
          format: (point) =>
            `${dateValue(point.datum.date, monthly ? monthFormat : dateFormat)}: ${Number(point.yValue).toLocaleString(locale)}`,
        },
      }),
    [data, dateFormat, locale, monthFormat, monthly, stroke],
  )

  return (
    <>
      <h2 className="mb-6 mt-12 text-2xl font-bold">{title}</h2>
      {description && <p className="mb-6">{description}</p>}
      <div className="rounded-xl bg-flathub-white p-4 shadow-md dark:bg-flathub-arsenic">
        <TanstackChart
          definition={definition}
          ariaLabel={title}
          ariaDescription={t("chart-description", { chart: title })}
          className="h-[clamp(18rem,42vw,30rem)] w-full"
        />
      </div>
    </>
  )
}

const DownloadsOverTime = ({ stats }: { stats: StatsResult }) => {
  const t = useTranslations()

  const data = useMemo(() => {
    const points = Object.entries(stats.downloads_per_day ?? {})
      .map(([date, value]) => ({ date, value }))
      .sort((a, b) => a.date.localeCompare(b.date))
    // Remove current day, which is incomplete.
    points.pop()
    return points
  }, [stats.downloads_per_day])

  return <TimeSeriesChart title={t("downloads-over-time")} data={data} />
}

const AverageUpdatesPerDay = ({ stats }: { stats: StatsResult }) => {
  const t = useTranslations()
  const [currentMonth] = useState(() => new Date().toISOString().slice(0, 7))

  const data = useMemo(() => {
    const months = new Map<string, { total: number; days: number }>()
    for (const [date, updates] of Object.entries(stats.updates_per_day ?? {})) {
      const month = date.slice(0, 7)
      const { total, days } = months.get(month) ?? { total: 0, days: 0 }
      months.set(month, { total: total + updates, days: days + 1 })
    }
    months.delete(currentMonth)
    return [...months]
      .map(([month, { total, days }]) => ({
        date: `${month}-01`,
        value: Math.round(total / days),
      }))
      .sort((a, b) => a.date.localeCompare(b.date))
  }, [currentMonth, stats.updates_per_day])

  return (
    <TimeSeriesChart
      title={t("average-updates-per-day")}
      description={t("average-updates-per-day-description")}
      data={data}
      monthly
    />
  )
}

const FailedByGuideline = () => {
  const t = useTranslations()
  const locale = useLocale()
  const user = useUserContext()

  const query =
    useGetQualityModerationStatsQualityModerationFailedByGuidelineGet({
      axios: { withCredentials: true },
      query: {
        enabled: !!user.info?.permissions.some(
          (a) => a === Permission["quality-moderation"],
        ),
      },
    })

  const data = useMemo(
    () =>
      (query.data?.data ?? []).map((row) => ({
        ...row,
        guideline_id: t(`quality-guideline.${row.guideline_id}`),
      })),
    [query.data?.data, t],
  )
  const definition = useMemo(
    () =>
      defineChart({
        focusRing: false,
        marks: [
          barX(data, {
            x: "not_passed",
            states: rectangleFocusStates,
            y: "guideline_id",
            fill: "oklch(var(--flathub-celestial-blue))",
          }),
        ],
        scales: {
          x: { scale: scaleLinear, nice: true, grid: true },
          y: { scale: () => scaleBand<string>().padding(0.15) },
        },
        tooltip: {
          use: tooltip,
          anchor: "pointer",
          offset: 12,
          format: (point) => Number(point.xValue).toLocaleString(locale),
        },
      }),
    [data, locale],
  )

  return (
    <>
      {query.data?.data && (
        <>
          <h2 className="mb-6 mt-12 text-2xl font-bold">Failed by guideline</h2>
          <div className="rounded-xl bg-flathub-white p-4 shadow-md dark:bg-flathub-arsenic">
            <TanstackChart
              definition={definition}
              ariaLabel="Failed by guideline"
              ariaDescription={t("chart-description", {
                chart: "Failed by guideline",
              })}
              height={Math.max(320, Math.min(720, data.length * 56))}
              className="min-h-0 w-full"
            />
          </div>
        </>
      )}
    </>
  )
}

const GuidelineStatsByCategory = () => {
  const t = useTranslations()
  const locale = useLocale()
  const user = useUserContext()

  const query =
    useGetQualityModerationStatsByCategoryQualityModerationStatsByCategoryGet({
      axios: { withCredentials: true },
      query: {
        enabled: !!user.info?.permissions.some(
          (a) => a === Permission["quality-moderation"],
        ),
      },
    })

  const data = useMemo(
    () =>
      (query.data?.data ?? []).flatMap((row) => {
        const category = t(`quality-guideline.${row.category}`)
        return (["passed", "not_passed", "unrated"] as const).map((series) => ({
          category,
          series: t(
            `quality-guideline.${series === "unrated" ? "pending" : series === "not_passed" ? "not-passed" : "passed"}`,
          ),
          value: row[series],
          color: GUIDELINE_CHART_COLORS[series],
        }))
      }),
    [query.data?.data, t],
  )
  const definition = useMemo(
    () =>
      defineChart({
        focusRing: false,
        marks: [
          barX(data, {
            x: "value",
            y: "category",
            states: rectangleFocusStates,
            z: "series",
            fill: (row) => row.color,
            layout: stack(),
          }),
        ],
        scales: {
          x: {
            scale: scaleLinear,
            nice: true,
            grid: true,
            axis: {
              ticks: { format: (value) => value.toLocaleString(locale) },
            },
          },
          y: { scale: () => scaleBand<string>().padding(0.2) },
        },
        tooltip: {
          use: tooltip,
          anchor: "pointer",
          offset: 12,
          content: (points) => ({
            title: points[0]?.datum.category,
            rows: points.map((point) => ({
              label: point.groupLabel,
              value: Number(point.datum.value).toLocaleString(locale),
              color: point.color,
            })),
          }),
        },
      }),
    [data, locale],
  )

  return (
    <>
      {query.data?.data && (
        <>
          <h2 className="mb-6 mt-12 text-2xl font-bold">
            {t("quality-guideline.stats-by-category")}
          </h2>
          <div className="rounded-xl bg-flathub-white p-4 shadow-md dark:bg-flathub-arsenic">
            <div className="w-full">
              <TanstackChart
                definition={definition}
                ariaLabel={t("quality-guideline.stats-by-category")}
                ariaDescription={t("chart-description", {
                  chart: t("quality-guideline.stats-by-category"),
                })}
                height={Math.max(
                  320,
                  Math.min(720, (query.data?.data.length ?? 0) * 56),
                )}
              />
              <ChartLegendItems
                items={[
                  {
                    label: t("quality-guideline.passed"),
                    color: GUIDELINE_CHART_COLORS.passed,
                  },
                  {
                    label: t("quality-guideline.not-passed"),
                    color: GUIDELINE_CHART_COLORS.not_passed,
                  },
                  {
                    label: t("quality-guideline.pending"),
                    color: GUIDELINE_CHART_COLORS.unrated,
                  },
                ]}
              />
            </div>
          </div>
        </>
      )}
    </>
  )
}

const CategoryDistribution = ({ stats }: { stats: StatsResult }) => {
  const t = useTranslations()
  const locale = useLocale()

  const category_data = useMemo(
    () =>
      stats.category_totals.map((category) => ({
        id: category.category,
        name: tryParseCategory(category.category, t) ?? category.category,
        value: category.count,
      })),
    [stats.category_totals, t],
  )
  const definition = useMemo(
    () => createCategoryDistributionChart(category_data, locale, CHART_COLORS),
    [category_data, locale],
  )

  return (
    <>
      <h2 className="mb-6 mt-12 text-2xl font-bold">
        {t("category-distribution")}
      </h2>
      <div className="rounded-xl bg-flathub-white p-4 shadow-md dark:bg-flathub-arsenic">
        <TanstackChart
          definition={definition}
          ariaLabel={t("category-distribution")}
          ariaDescription={t("chart-description", {
            chart: t("category-distribution"),
          })}
          className="h-[clamp(20rem,48vw,32rem)] w-full"
        />
      </div>
    </>
  )
}

const RuntimeChart = ({ runtimes }: { runtimes: Record<string, number> }) => {
  const t = useTranslations()
  const locale = useLocale()
  const router = useRouter()

  const data = useMemo(
    () =>
      Object.entries(runtimes).map(([runtime, value]) => ({
        runtime,
        label: formatRuntimeLabel(runtime),
        value,
      })),
    [runtimes],
  )
  const definition = useMemo(
    () =>
      defineChart({
        focusRing: false,
        marks: [
          barX(data, {
            x: "value",
            y: "label",
            states: rectangleFocusStates,
            fill: "oklch(63.85% 0.1314 251.94)",
          }),
        ],
        scales: {
          x: {
            scale: scaleLinear,
            nice: true,
            grid: true,
            axis: {
              ticks: { format: (value) => value.toLocaleString(locale) },
            },
          },
          y: { scale: () => scaleBand<string>().padding(0.15) },
        },
        tooltip: {
          use: tooltip,
          anchor: "pointer",
          offset: 12,
          content: (points) => ({
            title: points[0]?.datum.runtime,
            rows: points.map((point) => ({
              label: t("count"),
              value: Number(point.xValue).toLocaleString(locale),
              color: point.color,
            })),
          }),
        },
      }),
    [data, locale, t],
  )

  return (
    <>
      <h2 className="mb-6 mt-12 text-2xl font-bold">
        {t("runtime-distribution")}
      </h2>
      <div className=" rounded-xl bg-flathub-white p-4 shadow-md dark:bg-flathub-arsenic">
        <TanstackChart
          definition={definition}
          ariaLabel={t("runtime-distribution")}
          ariaDescription={t("chart-description", {
            chart: t("runtime-distribution"),
          })}
          height={Math.max(360, Math.min(960, data.length * 30))}
          className="min-h-0 w-full"
          onSelect={(point) => {
            const runtime = (point?.datum as (typeof data)[number] | undefined)
              ?.runtime
            if (runtime) {
              router.push(`/apps/search?runtime=${encodeURIComponent(runtime)}`)
            }
          }}
        />
      </div>
    </>
  )
}

const CHART_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--chart-6)",
  "var(--chart-7)",
  "var(--chart-8)",
  "var(--chart-9)",
  "var(--chart-10)",
]

const HIDDEN_OS = new Set([
  "org.gnome.Platform",
  "org.gnome.Sdk",
  "org.freedesktop.Platform",
  "org.freedesktop.Sdk",
  "org.kde.Platform",
  "org.kde.Sdk",
])

function formatOsLabel(raw: string): string {
  // raw format is "name;version" e.g. "fedora;44", "bazzite;44", "arch;unknown"
  const [name, version] = raw.split(";")
  const display = name.charAt(0).toUpperCase() + name.slice(1)
  if (!version || version === "unknown") {
    return display
  }
  return `${display} ${version}`
}

function toPercentageData(
  raw: { [key: string]: number },
  topN = 15,
  labelFn: (k: string) => string = (k) => k,
) {
  const total = Object.values(raw).reduce((s, v) => s + v, 0)
  if (total === 0) {
    return []
  }
  const sorted = Object.entries(raw)
    .map(([name, value]) => ({
      name: labelFn(name),
      value: Math.round((value / total) * 1000) / 10,
    }))
    .sort((a, b) => b.value - a.value)

  if (sorted.length <= topN) {
    return sorted
  }

  const top = sorted.slice(0, topN)
  const otherValue = sorted.slice(topN).reduce((s, e) => s + e.value, 0)
  top.push({ name: "Other", value: Math.round(otherValue * 10) / 10 })
  return top
}

function PercentageDistributionChart({
  data,
  title,
  shareLabel,
}: {
  data: { name: string; value: number }[]
  title: string
  shareLabel: string
}) {
  const t = useTranslations()
  const definition = useMemo(
    () =>
      defineChart({
        focusRing: false,
        marks: [
          barX(data, {
            x: "value",
            y: "name",
            states: rectangleFocusStates,
            fill: primaryStroke,
            radius: 2,
          }),
        ],
        scales: {
          x: {
            scale: () => scaleLinear().domain([0, 100]),
            grid: true,
            axis: { ticks: { format: (value) => `${value}%` } },
          },
          y: {
            scale: () => scaleBand<string>().padding(0.2),
            axis: { tickLabels: { fontSize: 12 } },
          },
        },
        tooltip: {
          use: tooltip,
          anchor: "pointer",
          offset: 12,
          content: (points) => ({
            title: points[0]?.datum.name,
            rows: points.map((point) => ({
              label: shareLabel,
              value: `${point.datum.value}%`,
              color: point.color,
            })),
          }),
        },
      }),
    [data, shareLabel],
  )

  return (
    <>
      <TanstackChart
        definition={definition}
        ariaLabel={title}
        ariaDescription={t("chart-description", { chart: title })}
        height={Math.max(300, data.length * 40)}
        className="w-full"
      />
    </>
  )
}

const OsVersionsChart = ({ stats }: { stats: StatsResult }) => {
  const t = useTranslations()

  const osVersions = { ...(stats.os_versions ?? {}) }
  let hiddenCount = 0

  for (const [name, count] of Object.entries(osVersions)) {
    const [os] = name.split(";", 1)

    if (HIDDEN_OS.has(os)) {
      hiddenCount += count
      delete osVersions[name]
    }
  }

  const data = toPercentageData(osVersions, 10, formatOsLabel)

  if (hiddenCount > 0) {
    const grandTotal = Object.values(stats.os_versions ?? {}).reduce(
      (sum, v) => sum + v,
      0,
    )
    const hiddenPct = Math.round((hiddenCount / grandTotal) * 1000) / 10

    const otherEntry = data.find((d) => d.name === "Other")
    if (otherEntry) {
      otherEntry.value = Math.round((otherEntry.value + hiddenPct) * 10) / 10
    } else {
      data.push({ name: "Other", value: hiddenPct })
    }
  }

  if (data.length === 0) {
    return null
  }

  return (
    <>
      <h2 className="mb-6 mt-12 text-2xl font-bold">
        {t("os-version-distribution")}
      </h2>
      <div className="rounded-xl bg-flathub-white p-4 shadow-md dark:bg-flathub-arsenic">
        <PercentageDistributionChart
          data={data}
          title={t("os-version-distribution")}
          shareLabel={t("share")}
        />
      </div>
    </>
  )
}

const FlatpakVersionsChart = ({ stats }: { stats: StatsResult }) => {
  const t = useTranslations()

  const data = toPercentageData(stats.flatpak_versions ?? {}, 10)
  if (data.length === 0) {
    return null
  }

  return (
    <>
      <h2 className="mb-6 mt-12 text-2xl font-bold">
        {t("flatpak-version-distribution")}
      </h2>
      <div className="rounded-xl bg-flathub-white p-4 shadow-md dark:bg-flathub-arsenic">
        <PercentageDistributionChart
          data={data}
          title={t("flatpak-version-distribution")}
          shareLabel={t("share")}
        />
      </div>
    </>
  )
}

const OsFlatpakVersionsChart = ({ stats }: { stats: StatsResult }) => {
  const t = useTranslations()

  const raw = stats.os_flatpak_versions ?? {}

  // Keep only top 10 OS versions by total count, collapse the rest into "Other"
  const TOP_OS = 10
  const allEntries = Object.entries(raw).map(([osVer, fp]) => ({
    osVer,
    total: Object.values(fp).reduce((s, v) => s + v, 0),
    fp,
  }))

  const hiddenEntries = allEntries.filter(({ osVer }) =>
    HIDDEN_OS.has(osVer.split(";", 1)[0]),
  )
  const visibleEntries = allEntries
    .filter(({ osVer }) => !HIDDEN_OS.has(osVer.split(";", 1)[0]))
    .sort((a, b) => b.total - a.total)

  const topEntries = visibleEntries.slice(0, TOP_OS)
  const otherEntries = [...visibleEntries.slice(TOP_OS), ...hiddenEntries]

  if (otherEntries.length > 0) {
    const otherFp: Record<string, number> = {}
    for (const { fp } of otherEntries) {
      for (const [ver, count] of Object.entries(fp)) {
        otherFp[ver] = (otherFp[ver] ?? 0) + count
      }
    }
    const otherTotal = otherEntries.reduce((s, e) => s + e.total, 0)
    topEntries.push({ osVer: "Other", total: otherTotal, fp: otherFp })
  }

  // All flatpak versions across kept rows
  const fpVersions = Array.from(
    new Set(topEntries.flatMap(({ fp }) => Object.keys(fp))),
  ).sort(compareVersions)
  // Grand total for computing each OS row's share of overall installs
  const grandTotal = allEntries.reduce((s, e) => s + e.total, 0)

  // Normalize each row to 100% of its own OS installs so bars show
  // Flatpak version distribution *within* each OS
  const data = topEntries.map(({ osVer, total, fp }) => {
    const rowTotal = total
    const row: Record<string, string | number> = {
      name: osVer === "Other" ? "Other" : formatOsLabel(osVer),
      _share:
        grandTotal > 0 ? Math.round((rowTotal / grandTotal) * 1000) / 10 : 0,
    }
    const shares = fpVersions.map((fpVer) =>
      rowTotal > 0 ? Math.round(((fp[fpVer] ?? 0) / rowTotal) * 1000) / 10 : 0,
    )
    if (rowTotal > 0 && shares.length > 0) {
      // Independent one-decimal rounding can make a stack slightly over or under 100%.
      const largestShareIndex = shares.reduce(
        (largestIndex, share, index) =>
          share > shares[largestIndex] ? index : largestIndex,
        0,
      )
      const roundingError =
        Math.round((100 - shares.reduce((sum, share) => sum + share, 0)) * 10) /
        10
      shares[largestShareIndex] += roundingError
    }
    fpVersions.forEach((fpVer, index) => {
      row[fpVer] = shares[index]
    })
    return row
  })

  const seriesData = data.flatMap((row) =>
    fpVersions.map((version) => ({
      name: String(row.name),
      shareOfInstalls: Number(row._share),
      version,
      value: Number(row[version]),
    })),
  )
  const definition = useMemo(
    () =>
      defineChart({
        focusRing: false,
        marks: [
          barX(seriesData, {
            x: "value",
            y: "name",
            states: rectangleFocusStates,
            color: "version",
            layout: stack({ order: fpVersions }),
          }),
        ],
        scales: {
          x: {
            scale: () => scaleLinear().domain([0, 100]),
            grid: true,
            axis: { ticks: { format: (value) => `${value}%` } },
          },
          y: { scale: () => scaleBand<string>().padding(0.2) },
        },
        color: {
          scale: scaleOrdinal<string, string>()
            .domain(fpVersions)
            .range(
              fpVersions.map(
                (_, index) => CHART_COLORS[index % CHART_COLORS.length],
              ),
            ),
        },
        tooltip: {
          use: tooltip,
          anchor: "pointer",
          offset: 12,
          content: (points) => {
            const rowName = points[0]?.datum.name ?? ""
            const share = points[0]?.datum.shareOfInstalls
            return {
              title: `${rowName}${share == null ? "" : ` (${share}% of installs)`}`,
              rows: points.map((point) => ({
                label: point.datum.version,
                value: `${point.datum.value}%`,
                color: point.color,
              })),
            }
          },
        },
      }),
    [fpVersions, seriesData],
  )

  if (data.length === 0) {
    return null
  }

  return (
    <>
      <h2 className="mb-6 mt-12 text-2xl font-bold">
        {t("os-flatpak-version-distribution")}
      </h2>
      <div className="rounded-xl bg-flathub-white p-4 shadow-md dark:bg-flathub-arsenic">
        <TanstackChart
          definition={definition}
          ariaLabel={t("os-flatpak-version-distribution")}
          ariaDescription={t("chart-description", {
            chart: t("os-flatpak-version-distribution"),
          })}
          height={Math.max(320, data.length * 42)}
          className="w-full"
        />
        <ChartLegendItems
          items={fpVersions.map((label, index) => ({
            label,
            color: CHART_COLORS[index % CHART_COLORS.length],
          }))}
        />
      </div>
    </>
  )
}

const StatisticsClient = ({
  stats,
  runtimes,
  locale,
  countryNames,
}: StatisticsClientProps): JSX.Element => {
  const t = useTranslations()

  return (
    <div className={`${pageContent} mt-12`}>
      <h1 className={pageTitle}>{t("statistics")}</h1>
      <div className="flex flex-wrap gap-3 md:gap-2 lg:flex-nowrap lg:gap-3">
        <ListBox
          items={[
            {
              icon: <CloudDownload className="size-6" />,
              header: t("count-downloads"),
              content: {
                type: "text",
                text: stats.totals.downloads?.toLocaleString(locale),
              },
            },
          ]}
        />
        <ListBox
          items={[
            {
              icon: <ListIcon className="size-6" />,
              header: t("count-desktop-apps"),
              content: {
                type: "text",
                text: stats.totals.number_of_apps?.toLocaleString(locale),
              },
            },
          ]}
        />
        <ListBox
          items={[
            {
              icon: <BadgeCheck className="size-6" />,
              header: t("count-verified-desktop-apps"),
              content: {
                type: "text",
                text: stats.totals.verified_apps?.toLocaleString(locale),
              },
            },
          ]}
        />
        {stats.active_installations != null && (
          <ListBox
            items={[
              {
                icon: <MonitorCheck className="size-6" />,
                header: t("estimated-active-installations"),
                content: {
                  type: "text",
                  text: (
                    Math.floor(stats.active_installations / 100_000) * 100_000
                  ).toLocaleString(locale),
                },
              },
            ]}
          />
        )}
        <ListBox
          items={[
            {
              icon: <CalendarIcon className="size-6" />,
              header: t("since"),
              content: {
                type: "text",
                text: new Date(2018, 3, 29).toLocaleDateString(locale),
              },
            },
          ]}
        />
      </div>
      {stats.active_installations != null && (
        <p className="mt-4 text-sm">
          {t.rich("estimated-active-installations-description", {
            link: (chunk) => (
              <a href="https://cassidyjames.com/flathub-active-users/">
                {chunk}
              </a>
            ),
          })}
        </p>
      )}

      <DownloadsPerCountry stats={stats} countryNames={countryNames} />
      <DownloadsOverTime stats={stats} />
      <AverageUpdatesPerDay stats={stats} />
      <CategoryDistribution stats={stats} />
      <OsVersionsChart stats={stats} />
      <FlatpakVersionsChart stats={stats} />
      <OsFlatpakVersionsChart stats={stats} />
      <RuntimeChart runtimes={runtimes} />
      <GuidelineStatsByCategory />
      <FailedByGuideline />
    </div>
  )
}

export default StatisticsClient

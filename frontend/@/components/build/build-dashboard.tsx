import { useMemo, useState } from "react"
import { keepPreviousData } from "@tanstack/react-query"
import {
  useListPipelinesApiPipelinesGet,
  type ListPipelinesApiPipelinesGetParams,
} from "src/codegen-pipeline"
import { BuildTable } from "./build-table"
import { BuildRequestNotice } from "./build-request-notice"
import { Button } from "@/components/ui/button"
import { appCardBase } from "@/components/ui/card"
import { Activity, Clock, CheckCircle2 } from "lucide-react"
import { cn } from "@/lib/utils"
import type { PipelineRepoWithAll } from "./build-repo-filter"
import type { PipelineStatusWithAll } from "./build-status-filter"

const PAGE_SIZE = 50
const categoryMessageClass = `${appCardBase} px-6 py-8 text-center text-sm text-muted-foreground`
type StatusGroup = "in-progress" | "awaiting-publishing" | "completed"
const groups: StatusGroup[] = [
  "in-progress",
  "awaiting-publishing",
  "completed",
]
const labels: Record<StatusGroup, string> = {
  "in-progress": "In progress",
  "awaiting-publishing": "Awaiting publish",
  completed: "Completed",
}
const icons: Record<StatusGroup, React.ReactNode> = {
  "in-progress": <Activity className="h-5 w-5" />,
  "awaiting-publishing": <Clock className="h-5 w-5" />,
  completed: <CheckCircle2 className="h-5 w-5" />,
}
const colors: Record<StatusGroup, string> = {
  "in-progress":
    "text-build-running-foreground dark:text-build-running-foreground-dark",
  "awaiting-publishing":
    "text-build-waiting-foreground dark:text-build-waiting-foreground-dark",
  completed:
    "text-build-success-foreground dark:text-build-success-foreground-dark",
}

interface DashboardFilters {
  appId?: string
  repoFilter: PipelineRepoWithAll
  statusFilter: PipelineStatusWithAll
  dateFrom?: string
  dateTo?: string
}

function DashboardGroup({
  group,
  filters,
}: {
  group: StatusGroup
  filters: DashboardFilters
}) {
  const [offset, setOffset] = useState(0)
  const [displayOffset, setDisplayOffset] = useState(0)
  const filterKey = useMemo(() => JSON.stringify(filters), [filters])
  const [lastFilterKey, setLastFilterKey] = useState(filterKey)
  if (lastFilterKey !== filterKey) {
    setLastFilterKey(filterKey)
    setOffset(0)
    setDisplayOffset(0)
  }
  const params: ListPipelinesApiPipelinesGetParams = {
    type: "build",
    group,
    limit: PAGE_SIZE,
    offset,
    app_id: filters.appId,
    app_id_match: "contains",
    target_repo: filters.repoFilter === "all" ? undefined : filters.repoFilter,
    status: filters.statusFilter === "all" ? undefined : filters.statusFilter,
    date_from: filters.dateFrom,
    date_to: filters.dateTo,
  }
  const query = useListPipelinesApiPipelinesGet(params, {
    query: {
      refetchInterval: 30000,
      retry: false,
      placeholderData: keepPreviousData,
    },
  })
  const pipelines = query.data?.data
  if (
    !query.isPlaceholderData &&
    pipelines &&
    offset > 0 &&
    pipelines.length === 0
  ) {
    setOffset(offset - PAGE_SIZE)
  }
  if (
    !query.isPlaceholderData &&
    pipelines &&
    pipelines.length > 0 &&
    displayOffset !== offset
  ) {
    setDisplayOffset(offset)
  }
  return (
    <section className="flex flex-col gap-4" aria-label={labels[group]}>
      <div className="flex flex-wrap items-center justify-between gap-3 py-2">
        <div className="flex flex-wrap items-center gap-3">
          <div className={cn("flex items-center", colors[group])}>
            {icons[group]}
          </div>
          <h2 className="text-lg font-semibold">{labels[group]}</h2>
        </div>
      </div>
      {query.isRefetchError && pipelines && (
        <BuildRequestNotice
          isFetching={query.isFetching}
          onRetry={() => query.refetch()}
        >
          Refresh failed; showing the last loaded page.
        </BuildRequestNotice>
      )}
      {query.isError && !pipelines && (
        <BuildRequestNotice
          kind="initial"
          isFetching={query.isFetching}
          onRetry={() => query.refetch()}
        >
          Could not load {labels[group].toLowerCase()} builds.
        </BuildRequestNotice>
      )}
      <div>
        {query.isPending && (
          <p className={categoryMessageClass}>Loading builds...</p>
        )}
        {pipelines &&
          (pipelines.length ? (
            <BuildTable pipelines={pipelines} />
          ) : (
            <p className={categoryMessageClass}>
              {offset > 0
                ? "No builds on this page"
                : "No builds in this category"}
            </p>
          ))}
        {pipelines && (offset > 0 || pipelines.length >= PAGE_SIZE) && (
          <div className="flex items-center justify-end gap-2 mt-3">
            <Button
              variant="secondary"
              disabled={
                offset === 0 || query.isFetching || query.isPlaceholderData
              }
              onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
            >
              Previous
            </Button>
            <span className="text-sm text-muted-foreground">
              Page {displayOffset / PAGE_SIZE + 1}
            </span>
            <Button
              variant="secondary"
              disabled={
                pipelines.length < PAGE_SIZE ||
                query.isFetching ||
                query.isPlaceholderData
              }
              onClick={() => setOffset(offset + PAGE_SIZE)}
            >
              Next
            </Button>
          </div>
        )}
      </div>
    </section>
  )
}

export function BuildDashboard(filters: DashboardFilters) {
  const showCompleted =
    (filters.statusFilter === "committed" && filters.repoFilter === "test") ||
    (filters.statusFilter !== "all" &&
      [
        "published",
        "failed",
        "cancelled",
        "superseded",
        "succeeded",
        "expired",
      ].includes(filters.statusFilter))
  return (
    <div className="flex min-w-0 flex-col gap-8">
      <div className="flex justify-end">
        <span className="text-xs text-muted-foreground">
          Refreshes every 30 seconds
        </span>
      </div>
      {groups
        .filter((group) => group !== "completed" || showCompleted)
        .map((group) => (
          <DashboardGroup key={group} group={group} filters={filters} />
        ))}
    </div>
  )
}

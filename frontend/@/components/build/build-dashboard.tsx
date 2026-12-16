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
import { Activity, ChevronDown, Clock, CheckCircle2 } from "lucide-react"
import { cn } from "@/lib/utils"
import type { PipelineRepoWithAll } from "./build-repo-filter"
import type { PipelineStatusWithAll } from "./build-status-filter"

const PAGE_SIZE = 50
const COMPLETED_PAGE_SIZE = 10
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
    "text-flathub-celestial-blue-dark dark:text-flathub-celestial-blue-light",
  "awaiting-publishing":
    "text-flathub-status-yellow dark:text-flathub-status-yellow-dark",
  completed: "text-flathub-status-green dark:text-flathub-status-green-dark",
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
  const collapsible = group === "completed"
  const pageSize = collapsible ? COMPLETED_PAGE_SIZE : PAGE_SIZE
  const [open, setOpen] = useState(filters.statusFilter !== "all")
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
    limit: pageSize,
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
      enabled: !collapsible || open,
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
    setOffset(offset - pageSize)
  }
  if (
    !query.isPlaceholderData &&
    pipelines &&
    pipelines.length > 0 &&
    displayOffset !== offset
  ) {
    setDisplayOffset(offset)
  }
  const title = (
    <>
      <div className={cn("flex items-center", colors[group])}>
        {icons[group]}
      </div>
      <h2 className="text-lg font-semibold">{labels[group]}</h2>
    </>
  )
  const body = (
    <>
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
        {pipelines && (offset > 0 || pipelines.length >= pageSize) && (
          <div className="flex items-center justify-end gap-2 mt-3">
            <Button
              variant="secondary"
              disabled={
                offset === 0 || query.isFetching || query.isPlaceholderData
              }
              onClick={() => setOffset(Math.max(0, offset - pageSize))}
            >
              Previous
            </Button>
            <span className="text-sm text-muted-foreground">
              Page {displayOffset / pageSize + 1}
            </span>
            <Button
              variant="secondary"
              disabled={
                pipelines.length < pageSize ||
                query.isFetching ||
                query.isPlaceholderData
              }
              onClick={() => setOffset(offset + pageSize)}
            >
              Next
            </Button>
          </div>
        )}
      </div>
    </>
  )
  return (
    <section className="flex flex-col gap-4" aria-label={labels[group]}>
      {collapsible ? (
        <details
          className="group"
          open={open}
          onToggle={(e) => setOpen(e.currentTarget.open)}
        >
          <summary className="flex cursor-pointer items-center gap-3 py-2 focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
            {title}
            <ChevronDown
              aria-hidden="true"
              className="size-4 shrink-0 text-muted-foreground group-open:rotate-180"
            />
          </summary>
          <div className="mt-4 flex flex-col gap-4">{body}</div>
        </details>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3 py-2">{title}</div>
          {body}
        </>
      )}
    </section>
  )
}

export function BuildDashboard(filters: DashboardFilters) {
  return (
    <div className="flex min-w-0 flex-col gap-8">
      <div className="flex justify-end">
        <span className="text-xs text-muted-foreground">
          Refreshes every 30 seconds
        </span>
      </div>
      {groups.map((group) => (
        <DashboardGroup
          key={`${group}:${filters.statusFilter === "all"}`}
          group={group}
          filters={filters}
        />
      ))}
    </div>
  )
}

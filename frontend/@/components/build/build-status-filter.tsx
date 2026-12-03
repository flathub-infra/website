"use client"

import { BuildFilterMenu } from "./build-filter-menu"
import type { PipelineStatus } from "src/codegen-pipeline"

export type PipelineStatusWithAll = PipelineStatus | "all"

export const statuses: PipelineStatusWithAll[] = [
  "all",
  "pending",
  "running",
  "succeeded",
  "committed",
  "publishing",
  "published",
  "failed",
  "cancelled",
  "superseded",
  "expired",
]

const statusLabels: Record<PipelineStatusWithAll, string> = {
  all: "All statuses",
  pending: "Pending",
  running: "Building",
  succeeded: "Committing",
  committed: "Committed",
  publishing: "Publishing",
  published: "Published",
  failed: "Failed",
  cancelled: "Cancelled",
  superseded: "Superseded",
  expired: "Expired",
}

export function isPipelineStatusWithAll(
  value: string,
): value is PipelineStatusWithAll {
  return statuses.some((status) => status === value)
}

export function BuildStatusFilter({
  selectedStatus,
  setSelectedStatus,
  className,
}: {
  selectedStatus: PipelineStatusWithAll
  setSelectedStatus: (status: PipelineStatusWithAll) => void
  className?: string
}) {
  return (
    <BuildFilterMenu
      label="Status"
      options={statuses}
      labels={statusLabels}
      value={selectedStatus}
      onChange={setSelectedStatus}
      className={className}
    />
  )
}

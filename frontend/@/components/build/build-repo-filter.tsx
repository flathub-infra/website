"use client"

import { BuildFilterMenu } from "./build-filter-menu"
export type PipelineRepoWithAll = "all" | "stable" | "test" | "beta"

const repos: PipelineRepoWithAll[] = ["all", "stable", "test", "beta"]

const repoLabels: Record<PipelineRepoWithAll, string> = {
  all: "All repositories",
  stable: "Stable",
  test: "Test",
  beta: "Beta",
}

const repoColors = {
  stable: "bg-green-700 dark:bg-green-300",
  test: "bg-blue-700 dark:bg-blue-300",
  beta: "bg-orange-700 dark:bg-orange-300",
}

export function BuildRepoFilter({
  selectedRepoStatus,
  setSelectedRepoStatus,
  className,
}: {
  selectedRepoStatus: PipelineRepoWithAll
  setSelectedRepoStatus: (status: PipelineRepoWithAll) => void
  className?: string
}) {
  return (
    <BuildFilterMenu
      label="Repository"
      options={repos}
      labels={repoLabels}
      value={selectedRepoStatus}
      onChange={setSelectedRepoStatus}
      className={className}
      dotClassName={
        selectedRepoStatus === "all"
          ? undefined
          : repoColors[selectedRepoStatus]
      }
    />
  )
}

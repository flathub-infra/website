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
  stable: "bg-flathub-status-green dark:bg-flathub-status-green-dark",
  test: "bg-flathub-celestial-blue-dark dark:bg-flathub-celestial-blue-light",
  beta: "bg-flathub-status-orange dark:bg-flathub-status-orange-dark",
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

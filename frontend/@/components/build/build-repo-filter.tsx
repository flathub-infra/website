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
  stable: "bg-build-repo-stable dark:bg-build-repo-stable-dark",
  test: "bg-build-repo-test dark:bg-build-repo-test-dark",
  beta: "bg-build-repo-beta dark:bg-build-repo-beta-dark",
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

"use client"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ChevronDown } from "lucide-react"
import { cn } from "@/lib/utils"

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
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="secondary"
          aria-label={`Repository: ${repoLabels[selectedRepoStatus]}`}
          className={cn(
            "gap-2 bg-current/15 px-3 shadow-none hover:bg-current/20",
            className,
          )}
        >
          {selectedRepoStatus !== "all" && (
            <span
              aria-hidden="true"
              className={cn(
                "size-2 rounded-full",
                repoColors[selectedRepoStatus],
              )}
            />
          )}
          {repoLabels[selectedRepoStatus]}
          <ChevronDown aria-hidden="true" className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>Filter by Repository</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup
          value={selectedRepoStatus}
          onValueChange={(value) => {
            const repo = repos.find((repo) => repo === value)
            if (repo) setSelectedRepoStatus(repo)
          }}
        >
          {repos.map((repo) => (
            <DropdownMenuRadioItem key={repo} value={repo}>
              {repoLabels[repo]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

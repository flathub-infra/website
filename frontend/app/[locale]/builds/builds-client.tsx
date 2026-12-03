"use client"

import { useEffect, useState, Suspense } from "react"
import { useSearchParams, useRouter, usePathname } from "next/navigation"
import { Search, X, CalendarDays, ChevronDown, Repeat2 } from "lucide-react"
import { Link } from "src/i18n/navigation"
import {
  BuildNavigation,
  BuildPageHeader,
} from "@/components/build/build-page-header"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { BuildDashboard } from "../../../@/components/build/build-dashboard"
import {
  BuildRepoFilter,
  PipelineRepoWithAll,
} from "../../../@/components/build/build-repo-filter"
import {
  BuildStatusFilter,
  PipelineStatusWithAll,
  isPipelineStatusWithAll,
} from "../../../@/components/build/build-status-filter"
import { BuildStatusBanner } from "../../../@/components/build/build-status-banner"
import { Input } from "../../../@/components/ui/input"
import { Button } from "../../../@/components/ui/button"
import { appCardBase } from "@/components/ui/card"
import Spinner from "src/components/Spinner"

const repos: Record<PipelineRepoWithAll, true> = {
  all: true,
  stable: true,
  beta: true,
  test: true,
}

function utcDate(value: string): string | undefined {
  if (!value) {
    return undefined
  }
  const date = new Date(`${value}Z`)
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
}

function BuildsContent() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const appId = searchParams.get("appId") || ""
  const repoValue = searchParams.get("repo") || "all"
  const statusValue = searchParams.get("status") || "all"
  const repo = (
    Object.hasOwn(repos, repoValue) ? repoValue : "all"
  ) as PipelineRepoWithAll
  const status = isPipelineStatusWithAll(statusValue) ? statusValue : "all"
  const dateFrom = searchParams.get("dateFrom") || ""
  const dateTo = searchParams.get("dateTo") || ""
  const [searchInput, setSearchInput] = useState(appId)
  const [fromInput, setFromInput] = useState(dateFrom)
  const [toInput, setToInput] = useState(dateTo)
  const [datesExpanded, setDatesExpanded] = useState(
    Boolean(dateFrom || dateTo),
  )
  useEffect(() => setSearchInput(appId), [appId])
  useEffect(() => setFromInput(dateFrom), [dateFrom])
  useEffect(() => setToInput(dateTo), [dateTo])

  const update = (changes: Record<string, string>) => {
    const params = new URLSearchParams(searchParams.toString())
    for (const [key, value] of Object.entries(changes)) {
      if (value && value !== "all") {
        params.set(key, value)
      } else {
        params.delete(key)
      }
    }
    router.push(params.size ? `${pathname}?${params}` : pathname)
  }
  const from = utcDate(fromInput)
  const to = utcDate(toInput)
  const invalidDate = Boolean(
    (fromInput && !from) || (toInput && !to) || (from && to && from > to),
  )
  const invalidUrlDate = Boolean(
    (dateFrom && !utcDate(dateFrom)) ||
    (dateTo && !utcDate(dateTo)) ||
    (dateFrom && dateTo && utcDate(dateFrom)! > utcDate(dateTo)!),
  )
  const hasFilters = Boolean(
    appId ||
    searchInput ||
    repo !== "all" ||
    status !== "all" ||
    dateFrom ||
    dateTo ||
    fromInput ||
    toInput,
  )

  return (
    <div className="build-page">
      <BuildNavigation />
      <BuildPageHeader
        title="Build activity"
        description="Follow builds, inspect results, and track what’s shipping across every repository."
        actions={
          <Button variant="secondary" asChild>
            <Link href="/builds/reproducible">
              <Repeat2 data-icon="inline-start" />
              Reproducibility
            </Link>
          </Button>
        }
      />
      <BuildStatusBanner />
      <section
        className={`${appCardBase} flex flex-col gap-4 p-4 sm:p-5`}
        aria-label="Search and filter builds"
      >
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="sr-only">Search and filter builds</h2>
          <Field className="min-w-48 flex-1">
            <FieldLabel htmlFor="builds-search" className="sr-only">
              Search by app ID
            </FieldLabel>
            <Input
              id="builds-search"
              aria-label="Search by app ID"
              placeholder="Search by app ID"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  update({ appId: searchInput.trim() })
                }
              }}
              className="h-9 flex-1 min-w-48"
            />
          </Field>
          <Button onClick={() => update({ appId: searchInput.trim() })}>
            <Search data-icon="inline-start" />
            Search
          </Button>
          {hasFilters && (
            <Button
              variant="ghost"
              onClick={() => {
                setSearchInput("")
                setFromInput("")
                setToInput("")
                update({
                  appId: "",
                  repo: "",
                  status: "",
                  dateFrom: "",
                  dateTo: "",
                })
              }}
            >
              <X data-icon="inline-start" />
              Reset
            </Button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <BuildRepoFilter
            selectedRepoStatus={repo}
            className="h-9"
            setSelectedRepoStatus={(value) => update({ repo: value })}
          />
          <BuildStatusFilter
            selectedStatus={status}
            className="h-9"
            setSelectedStatus={(value) => update({ status: value })}
          />
          <Button
            variant="ghost"
            aria-expanded={datesExpanded}
            aria-controls="builds-date-range"
            onClick={() => setDatesExpanded((expanded) => !expanded)}
          >
            <CalendarDays aria-hidden="true" data-icon="inline-start" />
            Date range (UTC)
            {(dateFrom || dateTo) && (
              <>
                <span className="size-1.5 rounded-full bg-primary" />
                <span className="sr-only">Filter active</span>
              </>
            )}
            <ChevronDown
              aria-hidden="true"
              data-icon="inline-end"
              className={datesExpanded ? "rotate-180" : undefined}
            />
          </Button>
        </div>
        <div
          id="builds-date-range"
          hidden={!datesExpanded}
          className="space-y-3 dark:rounded-lg dark:bg-flathub-dark-gunmetal dark:p-4"
        >
          <FieldGroup className="flex-wrap gap-3 sm:flex-row sm:items-end">
            <Field className="sm:w-auto">
              <FieldLabel htmlFor="builds-date-from">From (UTC)</FieldLabel>
              <Input
                id="builds-date-from"
                type="datetime-local"
                value={fromInput}
                onChange={(e) => setFromInput(e.target.value)}
                aria-invalid={invalidDate}
                aria-describedby={invalidDate ? "builds-date-error" : undefined}
                className="h-9 sm:w-56"
              />
            </Field>
            <Field className="sm:w-auto">
              <FieldLabel htmlFor="builds-date-to">To (UTC)</FieldLabel>
              <Input
                id="builds-date-to"
                type="datetime-local"
                value={toInput}
                onChange={(e) => setToInput(e.target.value)}
                aria-invalid={invalidDate}
                aria-describedby={invalidDate ? "builds-date-error" : undefined}
                className="h-9 sm:w-56"
              />
            </Field>
            <Button
              variant="secondary"
              disabled={
                invalidDate || (fromInput === dateFrom && toInput === dateTo)
              }
              onClick={() => update({ dateFrom: fromInput, dateTo: toInput })}
            >
              Apply dates
            </Button>
          </FieldGroup>
          {invalidDate && (
            <p
              id="builds-date-error"
              role="alert"
              className="text-sm text-red-700 dark:text-red-300"
            >
              Enter valid UTC dates with From no later than To.
            </p>
          )}
        </div>
      </section>
      {invalidUrlDate ? (
        <div
          role="alert"
          className={`${appCardBase} flex flex-wrap items-center justify-between gap-3 p-5`}
        >
          <p className="text-sm font-medium text-red-700 dark:text-red-300">
            Cannot load builds with an invalid date range.
          </p>
          <Button
            variant="secondary"
            onClick={() => {
              setFromInput("")
              setToInput("")
              update({ dateFrom: "", dateTo: "" })
            }}
          >
            Clear dates
          </Button>
        </div>
      ) : (
        <BuildDashboard
          appId={appId || undefined}
          repoFilter={repo}
          statusFilter={status}
          dateFrom={dateFrom ? utcDate(dateFrom) : undefined}
          dateTo={dateTo ? utcDate(dateTo) : undefined}
        />
      )}
    </div>
  )
}

export default function BuildsClient() {
  return (
    <Suspense fallback={<Spinner size="m" />}>
      <BuildsContent />
    </Suspense>
  )
}

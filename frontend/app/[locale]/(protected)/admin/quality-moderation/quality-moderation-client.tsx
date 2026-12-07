"use client"

import {
  ColumnDef,
  createSortedRowModel,
  rowSortingFeature,
  sortFns,
  tableFeatures,
  useTable,
} from "@tanstack/react-table"
import clsx from "clsx"
import { formatDistanceToNow, parseISO } from "date-fns"
import { AnimatePresence, LayoutGroup, motion } from "framer-motion"
import { useSearchParams } from "next/navigation"
import { Fragment, useMemo, useState } from "react"
import {
  CheckCircleIcon,
  ExclamationTriangleIcon,
} from "@heroicons/react/24/solid"
import { ChevronDownIcon, ChevronUpIcon } from "@heroicons/react/16/solid"
import LogoImage from "src/components/LogoImage"
import MultiToggle from "src/components/MultiToggle"
import Pagination from "src/components/Pagination"
import { useUserContext } from "src/context/user-info"
import {
  GetQualityModerationStatusQualityModerationStatusGetFilter,
  Permission,
  QualityModerationDashboardResponse,
  QualityModerationDashboardRow,
  GetUserinfoAuthUserinfoGet200,
  useGetQualityModerationStatusQualityModerationStatusGet,
  GetAppstreamAppstreamAppIdGet200,
} from "src/codegen"
import AdminLayoutClient from "src/components/AdminLayoutClient"
import { Button } from "@/components/ui/button"
import { appCardBase } from "@/components/ui/card"
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table"
import Spinner from "src/components/Spinner"
import { useLocale } from "next-intl"
import { useRouter, usePathname, Link } from "src/i18n/navigation"

const queueFilters = [
  { value: "todo", label: "To review" },
  { value: "passing", label: "Passing" },
  { value: "all", label: "All" },
] satisfies {
  value: GetQualityModerationStatusQualityModerationStatusGetFilter
  label: string
}[]

const qualityModerationTableFeatures = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns,
})

export default function QualityModerationClient() {
  const user = useUserContext()
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const locale = useLocale()

  const pageSize = 30

  const page = useMemo(
    () => (searchParams.get("page") ? Number(searchParams.get("page")) : 1),
    [searchParams],
  )

  const filteredBy =
    useMemo<GetQualityModerationStatusQualityModerationStatusGetFilter>(
      () =>
        (searchParams.get(
          "filter",
        ) as GetQualityModerationStatusQualityModerationStatusGetFilter) ??
        "todo",
      [searchParams],
    )

  const query = useGetQualityModerationStatusQualityModerationStatusGet(
    {
      page: page,
      page_size: pageSize,
      filter: filteredBy,
    },
    {
      axios: { withCredentials: true },
      query: {
        enabled: !!user.info?.permissions.some(
          (a) => a === Permission["quality-moderation"],
        ),
        placeholderData: (previousData) => previousData,
      },
    },
  )

  const pages = Array.from(
    { length: query.data?.data?.pagination?.total_pages ?? 1 },
    (_, i) => i + 1,
  )

  const updateSearchParams = (newParams: { [key: string]: string }) => {
    const params = new URLSearchParams(searchParams.toString())
    Object.entries(newParams).forEach(([key, value]) => {
      params.set(key, value)
    })
    router.push(`${pathname}?${params.toString()}`)
  }

  return (
    <AdminLayoutClient
      condition={(info: GetUserinfoAuthUserinfoGet200) =>
        info.permissions.some((a) => a === Permission["quality-moderation"])
      }
    >
      <div className="admin-page-content">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          Quality moderation
        </h1>
        <p className="mb-6 mt-2 text-muted-foreground">
          Review app listings against the quality guidelines.
        </p>
        {query.isLoading && <Spinner size="m" />}
        {query.isError && (
          <div role="alert" className="flex flex-col items-start gap-3">
            <p className="mb-0">Could not load the review queue.</p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => query.refetch()}
            >
              Try again
            </Button>
          </div>
        )}
        {query.isSuccess && (
          <>
            <QualityModerationTable
              data={query.data.data}
              filteredBy={filteredBy}
              updateSearchParams={updateSearchParams}
              locale={locale}
            />
            <Pagination currentPage={page} pages={pages} useQueryParams />
          </>
        )}
      </div>
    </AdminLayoutClient>
  )
}

const QualityModerationTable = ({
  data,
  filteredBy,
  updateSearchParams,
  locale,
}: {
  data: QualityModerationDashboardResponse
  filteredBy: GetQualityModerationStatusQualityModerationStatusGetFilter
  updateSearchParams: (params: { [key: string]: string }) => void
  locale: string
}) => {
  const columns: ColumnDef<
    typeof qualityModerationTableFeatures,
    QualityModerationDashboardRow
  >[] = [
    {
      id: "app",
      header: "App",
      cell: ({ row }) => {
        const app = row.original.appstream as GetAppstreamAppstreamAppIdGet200
        return (
          <Link
            className="flex w-56 items-center gap-3 hover:underline"
            href={`/apps/${row.original.id}`}
          >
            <span className="w-10 shrink-0">
              <LogoImage size={64} iconUrl={app.icon} appName={app.name} />
            </span>
            <span>
              <span className="block font-semibold">{app.name}</span>
              <span className="block text-xs text-muted-foreground">
                {app.summary}
              </span>
            </span>
          </Link>
        )
      },
    },
    {
      id: "unrated",
      header: "Unrated",
      accessorFn: (row) => row.quality_moderation_status.unrated,
      cell: ({ row }) => row.original.quality_moderation_status.unrated,
    },
    {
      id: "not_passed",
      header: "Not passed",
      accessorFn: (row) => row.quality_moderation_status.not_passed,
      cell: ({ row }) => row.original.quality_moderation_status.not_passed,
    },
    {
      id: "passed",
      header: "Passed",
      accessorFn: (row) => row.quality_moderation_status.passed,
      cell: ({ row }) => row.original.quality_moderation_status.passed,
    },
    {
      id: "passes",
      header: "Status",
      accessorFn: (row) => row.quality_moderation_status.passes,
      cell: ({ row }) =>
        row.original.quality_moderation_status.passes ? (
          <CheckCircleIcon
            aria-label="Passing"
            role="img"
            className="size-6 text-flathub-celestial-blue"
          />
        ) : (
          <ExclamationTriangleIcon
            aria-label="Not passing"
            role="img"
            className="size-6 text-flathub-electric-red"
          />
        ),
    },
    {
      id: "moderation-last-updated",
      header: "Last reviewed",
      accessorFn: (row) => row.quality_moderation_status.last_updated + "Z",
      cell: ({ row }) => {
        const date = parseISO(
          row.original.quality_moderation_status.last_updated + "Z",
        )
        return (
          <span title={date.toLocaleString(locale)}>
            {formatDistanceToNow(date, {
              addSuffix: true,
            })}
          </span>
        )
      },
    },
    {
      id: "installs-last-7-days",
      header: "Installs in 7 days",
      accessorFn: (row) => row.installs_last_7_days,
    },
    {
      id: "review-requested",
      header: "Requested",
      accessorFn: (row) =>
        row.quality_moderation_status.review_requested_at + "Z",
      cell: ({ row }) => {
        if (!row.original.quality_moderation_status.review_requested_at) {
          return null
        }
        const date = parseISO(
          row.original.quality_moderation_status.review_requested_at + "Z",
        )
        return (
          <span title={date.toLocaleString(locale)}>
            {formatDistanceToNow(date, {
              addSuffix: true,
            })}
          </span>
        )
      },
    },
  ]

  const table = useTable({
    features: qualityModerationTableFeatures,
    data: data?.apps ?? [],
    columns: columns,
    getRowId: (row) => row.id,
  })

  const tableRows = table.getRowModel().rows

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="w-full max-w-xs">
          <MultiToggle
            size="sm"
            variant="secondary"
            items={queueFilters.map(({ value, label }) => ({
              id: value,
              content: label,
              selected: filteredBy === value,
              onClick: () => updateSearchParams({ filter: value, page: "1" }),
            }))}
          />
        </div>
        <span className="text-sm text-muted-foreground">
          {data.pagination.total} apps
        </span>
      </div>
      <div className={clsx(appCardBase, "overflow-hidden")}>
        <Table className="text-start tabular-nums">
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id} className="relative">
                {headerGroup.headers.map((header) => {
                  return (
                    <TableHead
                      key={header.id}
                      colSpan={header.colSpan}
                      className="whitespace-normal bg-muted px-3 py-3 text-xs font-semibold"
                    >
                      {header.isPlaceholder ? null : (
                        <div className="flex w-full">
                          <button
                            type="button"
                            {...{
                              className: clsx(
                                header.column.getCanSort() &&
                                  "cursor-pointer select-none",
                                "flex items-center justify-between gap-1",
                              ),
                              onClick: header.column.getToggleSortingHandler(),
                            }}
                          >
                            <table.FlexRender header={header} />
                            {{
                              asc: <ChevronUpIcon className="size-4" />,
                              desc: <ChevronDownIcon className="size-4" />,
                            }[header.column.getIsSorted() as string] ?? null}
                          </button>
                        </div>
                      )}
                    </TableHead>
                  )
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody className="divide-y divide-flathub-gray-x11 dark:divide-border">
            <LayoutGroup>
              <AnimatePresence>
                {tableRows.length === 0 && (
                  <TableRow className="h-12">
                    <TableCell
                      colSpan={columns.length}
                      className="p-8 text-center"
                    >
                      No apps match this filter.
                    </TableCell>
                  </TableRow>
                )}
                {tableRows.map((row) => {
                  return (
                    <Fragment key={row.id}>
                      <motion.tr
                        layoutId={row.id}
                        key={row.id}
                        transition={{ delay: 0 }}
                        className={clsx("h-12 font-medium")}
                      >
                        {row.getAllCells().map((cell) => {
                          return (
                            <TableCell
                              key={cell.id}
                              className="whitespace-normal px-3 py-3"
                            >
                              <table.FlexRender cell={cell} />
                            </TableCell>
                          )
                        })}
                      </motion.tr>
                    </Fragment>
                  )
                })}
              </AnimatePresence>
            </LayoutGroup>
          </TableBody>
        </Table>
      </div>
    </>
  )
}

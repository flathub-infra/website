"use client"

import { pageContent } from "src/components/page-styles"
import { appCardBase } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  ColumnDef,
  createSortedRowModel,
  rowSortingFeature,
  sortFns,
  tableFeatures,
  useTable,
} from "@tanstack/react-table"
import clsx from "clsx"
import { format } from "date-fns"
import { AnimatePresence, LayoutGroup, motion } from "framer-motion"
import React from "react"
import { useEffect, useMemo, useState } from "react"
import { ChevronDownIcon, ChevronUpIcon } from "@heroicons/react/16/solid"
import {
  FlathubUsersResult,
  Permission,
  GetUserinfoAuthUserinfoGet200,
  UserResult,
  useUsersUsersGet,
} from "src/codegen"
import AdminLayoutClient from "src/components/AdminLayoutClient"
import { ProviderLogo } from "src/components/login/ProviderLogo"
import Pagination from "src/components/Pagination"
import Spinner from "src/components/Spinner"
import { useSearchParams } from "next/navigation"
import { usePathname, useRouter } from "src/i18n/navigation"

const userTableFeatures = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns,
})

export default function UsersClient() {
  const pageSize = 30
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const [filterString, setFilterString] = useState<string>(
    searchParams.get("filterString") || undefined,
  )

  const page = useMemo(
    () => (searchParams.get("page") ? Number(searchParams.get("page")) : 1),
    [searchParams],
  )

  const query = useUsersUsersGet(
    {
      page: page,
      page_size: pageSize,
      filterString: filterString,
    },
    {
      axios: {
        withCredentials: true,
      },
    },
  )

  const data = useMemo(() => query?.data?.data, [query.data?.data])

  useEffect(() => {
    const updateSearchParams = (newParams: { [key: string]: string }) => {
      const params = new URLSearchParams(searchParams.toString())
      Object.entries(newParams).forEach(([key, value]) => {
        if (value) {
          params.set(key, value)
        } else {
          params.delete(key)
        }
      })
      router.push(`${pathname}?${params.toString()}`)
    }

    updateSearchParams({ filterString: filterString || "" })
  }, [filterString, router, pathname, searchParams])

  const pages = Array.from(
    { length: data?.pagination?.total_pages ?? 1 },
    (_, i) => i + 1,
  )

  return (
    <AdminLayoutClient
      condition={(info: GetUserinfoAuthUserinfoGet200) =>
        info.permissions.some((a) => a === Permission["view-users"])
      }
    >
      <div className={pageContent}>
        <div className="space-y-8">
          <h1 className="mt-8 text-4xl font-extrabold">Users</h1>
          <div className="px-4 sm:px-6 lg:px-8">
            {query.isLoading && <Spinner size="m" />}

            {query.isSuccess && (
              <div className="-mx-4 -my-2 sm:-mx-6 lg:-mx-8">
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    setFilterString(
                      new FormData(e.currentTarget).get(
                        "filterString",
                      ) as string,
                    )
                  }}
                >
                  <Input
                    type="text"
                    name="filterString"
                    placeholder="Search"
                    defaultValue={filterString}
                  />
                </form>
                <UserTable data={query.data.data} />
                <Pagination currentPage={page} pages={pages} useQueryParams />
              </div>
            )}
          </div>
        </div>
      </div>
    </AdminLayoutClient>
  )
}

const UserTable = ({ data }: { data: FlathubUsersResult }) => {
  const router = useRouter()

  const columns: ColumnDef<typeof userTableFeatures, UserResult>[] = [
    {
      id: "id",
      header: "Id",
      accessorKey: "id",
    },
    {
      id: "provider",
      header: "Provider",
      accessorFn: (row) => row.default_account.provider,
      cell: ({ row }) => {
        if (!row.original.default_account?.provider) {
          return null
        }
        return <ProviderLogo provider={row.original.default_account.provider} />
      },
    },
    {
      id: "display_name",
      header: "Display Name",
      accessorKey: "display_name",
    },
    {
      id: "username",
      header: "Username",
      accessorFn: (row) => {
        if (!row.default_account?.login) {
          return null
        }
        return row.default_account.login
      },
    },

    {
      id: "email",
      header: "Email",
      accessorFn: (row) => {
        if (!row.default_account?.email) {
          return null
        }
        return row.default_account.email
      },
    },
    {
      id: "status",
      header: "Status",
      accessorFn: (row) => (row.banned ? "Banned" : "Active"),
    },
    {
      id: "last_used",
      header: "Last Used",
      accessorFn: (row) => {
        if (!row.default_account?.last_used) {
          return null
        }
        return format(row.default_account.last_used, "PP")
      },
    },
  ]

  const table = useTable({
    features: userTableFeatures,
    data: data?.users ?? [],
    columns: columns,
    getRowId: (row) => row.id.toString(),
  })

  const tableRows = table.getRowModel().rows

  return (
    <>
      <div className={`${appCardBase} my-4 overflow-x-auto px-4`}>
        <table className="min-w-full divide-y divide-flathub-gray-x11 dark:divide-border">
          <thead>
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id} className="relative">
                {headerGroup.headers.map((header) => {
                  return (
                    <th
                      key={header.id}
                      colSpan={header.colSpan}
                      className="h-20 text-sm font-normal"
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
                    </th>
                  )
                })}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-flathub-gray-x11 dark:divide-border">
            <LayoutGroup>
              <AnimatePresence>
                {tableRows.length === 0 && (
                  <tr className="h-12">
                    <td colSpan={columns.length} className="p-8 text-center">
                      No items
                    </td>
                  </tr>
                )}
                {tableRows.map((row) => {
                  return (
                    <motion.tr
                      layoutId={row.id}
                      key={row.id}
                      transition={{ delay: 0 }}
                      className={clsx(
                        "h-12 font-medium hover:bg-flathub-gainsborow dark:hover:bg-white/5 hover:cursor-pointer",
                      )}
                      onClick={() => {
                        router.push(`/admin/users/${row.original.id}`)
                      }}
                    >
                      {row.getAllCells().map((cell) => {
                        return (
                          <td
                            key={cell.id}
                            className={clsx("whitespace-nowrap py-5 text-sm")}
                          >
                            <table.FlexRender cell={cell} />
                          </td>
                        )
                      })}
                    </motion.tr>
                  )
                })}
              </AnimatePresence>
            </LayoutGroup>
          </tbody>
        </table>
      </div>
      {data && (
        <div>
          <div className="ms-auto w-fit">{data.pagination.total} users</div>
        </div>
      )}
    </>
  )
}

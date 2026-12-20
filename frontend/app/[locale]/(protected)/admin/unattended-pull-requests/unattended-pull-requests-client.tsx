"use client"

import { useQuery } from "@tanstack/react-query"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import AdminLayoutClient from "src/components/AdminLayoutClient"
import Spinner from "src/components/Spinner"
import { Permission } from "src/codegen"
import { getUnattendedPullRequestsAdminUnattendedPullRequestsGet } from "src/codegen/unattended-pull-requests/unattended-pull-requests"
import type { UnattendedPullRequestItem } from "src/codegen/model"
import { useUserContext } from "src/context/user-info"

const DAY = 24 * 60 * 60 * 1000

function utc(value: string) {
  return new Date(`${value}Z`)
}

const relative = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" })

function daysSince(date: Date, now: number) {
  return Math.floor((now - date.valueOf()) / DAY)
}

function UnattendedPullRequestTable({
  items,
  now,
}: {
  items: UnattendedPullRequestItem[]
  now: number
}) {
  if (items.length === 0) {
    return (
      <Alert>
        <AlertTitle>No unattended pull requests</AlertTitle>
        <AlertDescription>
          Every tracked pull request has a response or is younger than 10 days.
        </AlertDescription>
      </Alert>
    )
  }

  return (
    <Table aria-label="Unattended PRs" className="table-fixed">
      <TableHeader className="bg-muted/40">
        <TableRow>
          <TableHead className="w-[55%] ps-4">Pull request</TableHead>
          <TableHead className="hidden sm:table-cell">Author</TableHead>
          <TableHead className="w-28">Waiting</TableHead>
          <TableHead className="hidden w-32 pe-4 md:table-cell">
            Pinged
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item) => {
          const opened = utc(item.opened_at)
          return (
            <TableRow key={`${item.repo}#${item.number}`}>
              <TableCell className="whitespace-normal py-4 ps-4 align-top">
                <a
                  className="break-words font-semibold hover:underline"
                  href={`https://github.com/flathub/${item.repo}/pull/${item.number}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  {item.title}
                </a>
                <span
                  className="block truncate font-mono text-[11px] text-muted-foreground"
                  dir="ltr"
                  translate="no"
                >
                  {item.repo}#{item.number}
                </span>
              </TableCell>
              <TableCell className="hidden whitespace-normal py-4 align-top sm:table-cell">
                <span className="break-all">{item.author}</span>
                {item.author_is_bot ? (
                  <Badge variant="outline" className="ms-2">
                    Bot
                  </Badge>
                ) : null}
              </TableCell>
              <TableCell className="py-4 align-top tabular-nums">
                <span title={opened.toLocaleString()}>
                  {daysSince(opened, now)} days
                </span>
              </TableCell>
              <TableCell className="hidden py-4 pe-4 align-top tabular-nums md:table-cell">
                {item.ping_sent_at ? (
                  <span title={utc(item.ping_sent_at).toLocaleString()}>
                    {relative.format(
                      -daysSince(utc(item.ping_sent_at), now),
                      "day",
                    )}
                  </span>
                ) : (
                  "Not pinged"
                )}
              </TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}

export default function UnattendedPullRequestsClient() {
  const user = useUserContext()
  const allowed =
    user.info?.permissions?.includes(Permission.moderation) ?? false
  const query = useQuery({
    queryKey: ["unattended-pull-requests"],
    queryFn: ({ signal }) =>
      getUnattendedPullRequestsAdminUnattendedPullRequestsGet({
        withCredentials: true,
        signal,
      }),
    enabled: allowed,
  })

  return (
    <AdminLayoutClient
      condition={(info) =>
        info?.permissions?.includes(Permission.moderation) ?? false
      }
    >
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-2 pb-12 pt-4 sm:px-5 lg:px-8">
        <header className="flex flex-col gap-2">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Unattended PRs
          </h1>
          <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
            Pull requests to app repositories with no response from anyone but
            their author for at least 10 days, oldest first.
          </p>
        </header>
        {query.isPending ? (
          <div className="flex justify-center py-12">
            <Spinner size="m" />
          </div>
        ) : query.isError ? (
          <Alert variant="destructive">
            <AlertTitle>Could not load pull requests</AlertTitle>
            <AlertDescription>Refresh the page to try again.</AlertDescription>
          </Alert>
        ) : (
          <UnattendedPullRequestTable
            items={query.data.data}
            now={query.dataUpdatedAt}
          />
        )}
      </div>
    </AdminLayoutClient>
  )
}

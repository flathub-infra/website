"use client"

import { ChevronDown } from "lucide-react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { appCardBase } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { toast } from "@/components/ui/toast"
import AdminLayoutClient from "src/components/AdminLayoutClient"
import Spinner from "src/components/Spinner"
import { Permission } from "src/codegen"
import { inactiveRepositoriesApiInactiveReposTxtGet } from "src/codegen-pipeline"
import {
  dismissUnattendedPullRequestAdminUnattendedPullRequestsRepoNumberDismissPost,
  getInactiveRepositoryIssuesAdminUnattendedPullRequestsInactiveIssuesGet,
  getUnattendedPullRequestsAdminUnattendedPullRequestsGet,
} from "src/codegen/unattended-pull-requests/unattended-pull-requests"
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

function DismissButton({ item }: { item: UnattendedPullRequestItem }) {
  const queryClient = useQueryClient()
  const dismiss = useMutation({
    mutationFn: () =>
      dismissUnattendedPullRequestAdminUnattendedPullRequestsRepoNumberDismissPost(
        item.repo,
        item.number,
        { withCredentials: true },
      ),
    onSuccess: () => {
      queryClient.setQueryData<
        Awaited<
          ReturnType<
            typeof getUnattendedPullRequestsAdminUnattendedPullRequestsGet
          >
        >
      >(["unattended-pull-requests"], (list) => ({
        ...list,
        data: list.data.filter(
          (other) => other.repo !== item.repo || other.number !== item.number,
        ),
      }))
    },
    onError: () => toast.error("Could not dismiss the pull request."),
  })

  return (
    <Button
      variant="secondary"
      size="sm"
      disabled={dismiss.isPending}
      onClick={() => dismiss.mutate()}
      aria-label={`Dismiss ${item.repo}#${item.number}`}
    >
      Dismiss
    </Button>
  )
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
          Every tracked pull request has a response, was dismissed, or is
          younger than 10 days.
        </AlertDescription>
      </Alert>
    )
  }

  return (
    <section className={`${appCardBase} overflow-hidden`}>
      <Table aria-label="Unattended PRs" className="table-fixed">
        <TableHeader className="bg-muted/40">
          <TableRow>
            <TableHead className="w-1/2 ps-5">Pull request</TableHead>
            <TableHead className="hidden sm:table-cell">Author</TableHead>
            <TableHead className="w-28">Waiting</TableHead>
            <TableHead className="hidden w-32 md:table-cell">Pinged</TableHead>
            <TableHead className="w-28 pe-5">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => {
            const opened = utc(item.opened_at)
            return (
              <TableRow key={`${item.repo}#${item.number}`}>
                <TableCell className="whitespace-normal py-4 ps-5 align-top">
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
                <TableCell className="hidden py-4 align-top tabular-nums md:table-cell">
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
                <TableCell className="py-4 pe-5 text-end align-top">
                  <DismissButton item={item} />
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </section>
  )
}

function InactiveRepositories({ enabled }: { enabled: boolean }) {
  const query = useQuery({
    queryKey: ["inactive-repositories"],
    queryFn: ({ signal }) =>
      inactiveRepositoriesApiInactiveReposTxtGet({
        responseType: "text",
        signal,
      }),
    enabled,
  })
  const issues = useQuery({
    queryKey: ["inactive-repository-issues"],
    queryFn: ({ signal }) =>
      getInactiveRepositoryIssuesAdminUnattendedPullRequestsInactiveIssuesGet({
        withCredentials: true,
        signal,
      }),
    enabled,
  })

  const scannedAt = query.data?.headers[
    "x-inactive-repos-snapshot-completed-at"
  ] as string | undefined
  const repos = query.data
    ? (query.data.data as string).split("\n").filter(Boolean)
    : []

  return (
    <details className="group/inactive border-t pt-5">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
        <h2 className="text-xl font-semibold">Inactive repositories</h2>
        <span className="flex items-center gap-2 text-sm tabular-nums text-muted-foreground">
          {query.isSuccess ? repos.length : null}
          <ChevronDown
            className="size-4 transition-transform group-open/inactive:rotate-180 motion-reduce:transition-none"
            aria-hidden
          />
        </span>
      </summary>
      <div className="mt-4 flex flex-col gap-3">
        <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
          Repositories with at least 5 open bot pull requests and no commit in
          21 days. Automatic test builds are paused in these repositories.
          {scannedAt ? (
            <>
              {" "}
              Last scanned{" "}
              <time dateTime={scannedAt}>
                {new Date(scannedAt).toLocaleString()}
              </time>
              .
            </>
          ) : null}
        </p>
        {query.isPending ? (
          <div className="flex justify-center py-12">
            <Spinner size="m" />
          </div>
        ) : query.isError ? (
          <Alert variant="destructive">
            <AlertTitle>Could not load inactive repositories</AlertTitle>
            <AlertDescription>Refresh the page to try again.</AlertDescription>
          </Alert>
        ) : repos.length === 0 ? (
          <Alert>
            <AlertTitle>No inactive repositories</AlertTitle>
          </Alert>
        ) : (
          <Table aria-label="Inactive repositories" className="table-fixed">
            <TableHeader className="bg-muted/40">
              <TableRow>
                <TableHead className="ps-4">Repository</TableHead>
                <TableHead className="w-28 pe-4">Issue</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {repos.map((repo) => (
                <TableRow key={repo}>
                  <TableCell className="truncate ps-4 font-mono text-sm">
                    <a
                      className="hover:underline"
                      href={`https://github.com/flathub/${repo}/pulls`}
                      target="_blank"
                      rel="noreferrer"
                      dir="ltr"
                      translate="no"
                    >
                      {repo}
                    </a>
                  </TableCell>
                  <TableCell className="pe-4 tabular-nums">
                    {issues.data?.data[repo] ? (
                      <a
                        className="hover:underline"
                        href={`https://github.com/flathub/${repo}/issues/${issues.data.data[repo]}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        #{issues.data.data[repo]}
                      </a>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </details>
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
        <InactiveRepositories enabled={allowed} />
      </div>
    </AdminLayoutClient>
  )
}

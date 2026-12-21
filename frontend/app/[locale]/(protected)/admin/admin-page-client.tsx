"use client"

import type { ReactNode } from "react"
import { useTranslations } from "next-intl"
import { ArrowRight } from "lucide-react"
import { Permission, useGetAdminOverviewAdminOverviewGet } from "src/codegen"
import { Badge } from "@/components/ui/badge"
import { appCardBase } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import AdminLayoutClient from "src/components/AdminLayoutClient"
import InlineError from "src/components/InlineError"
import Spinner from "src/components/Spinner"
import { hasAdminDestination } from "src/components/adminNavigation"
import { permissionReviewTheme } from "src/components/moderation/permission-review-styles"
import { useUserContext } from "src/context/user-info"
import { Link } from "src/i18n/navigation"

const relative = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" })

function Age({ value, now }: { value: string; now: number }) {
  const date = new Date(`${value}Z`)
  const hours = Math.floor((now - date.valueOf()) / 3_600_000)
  return (
    <time
      dateTime={value}
      title={date.toLocaleString()}
      className="shrink-0 text-sm text-muted-foreground tabular-nums"
    >
      {hours < 48
        ? relative.format(-hours, "hour")
        : relative.format(-Math.floor(hours / 24), "day")}
    </time>
  )
}

function Section({
  title,
  total,
  href,
  empty,
  children,
}: {
  title: string
  total: number
  href: string
  empty: string
  children: ReactNode
}) {
  return (
    <section className="flex flex-col gap-3">
      <header className="flex items-baseline justify-between gap-4">
        <h2 className="text-xl font-semibold">
          {title}
          <span className="ms-2 text-base font-normal text-muted-foreground tabular-nums">
            {total}
          </span>
        </h2>
        <Link
          href={href}
          className="flex shrink-0 items-center gap-1 text-sm whitespace-nowrap text-primary hover:underline"
        >
          View all
          <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      </header>
      <ul className={cn(appCardBase, "flex flex-col divide-y px-5")}>
        {total ? (
          children
        ) : (
          <li className="py-4 text-sm text-muted-foreground">{empty}</li>
        )}
      </ul>
    </section>
  )
}

const row = "flex items-center gap-3 py-3 text-sm"
const appLink = "min-w-0 truncate font-mono hover:text-primary"

function Overview() {
  const t = useTranslations()
  const query = useGetAdminOverviewAdminOverviewGet({
    axios: { withCredentials: true },
  })

  if (query.isPending) {
    return (
      <div className="flex justify-center py-12">
        <Spinner size="m" />
      </div>
    )
  }
  if (query.isError) {
    return <InlineError error={t(query.error.message)} shown={true} />
  }

  const now = query.dataUpdatedAt
  const {
    moderation,
    pending_reviews: pending,
    unattended_pull_requests: unattended,
  } = query.data.data

  return (
    <>
      <Section
        title="App moderation"
        total={moderation.apps_count}
        href="/admin/moderation"
        empty="No pending moderation requests."
      >
        {moderation.apps.map((app) => (
          <li key={app.appid} className={row}>
            <Link
              href={`/admin/moderation/${app.appid}`}
              className={cn(appLink, "flex-1")}
            >
              {app.appid}
            </Link>
            {app.is_new_submission && <Badge variant="outline">New</Badge>}
            <span className="hidden text-muted-foreground sm:inline">
              {app.request_types.join(", ")}
            </span>
            {app.updated_at && <Age value={app.updated_at} now={now} />}
          </li>
        ))}
      </Section>

      <Section
        title="Permission reviews"
        total={pending.total}
        href="/admin/moderation/permissions"
        empty="No pending reviews."
      >
        {pending.items.map((review) => (
          <li key={review.assessment_id} className={row}>
            <Link
              href={`/admin/moderation/permissions/${review.assessment_id}`}
              className={cn(appLink, "flex-1")}
            >
              {review.app_id}
            </Link>
            {review.pull_request_url && (
              <a
                href={review.pull_request_url}
                className="text-primary tabular-nums hover:underline"
              >
                #{review.pull_request_number}
              </a>
            )}
            <span className="hidden font-mono text-xs text-muted-foreground sm:inline">
              {review.target_git_branch}
            </span>
            <Age value={review.created_at} now={now} />
          </li>
        ))}
      </Section>

      <Section
        title="Unattended PRs"
        total={unattended.total}
        href="/admin/unattended-pull-requests"
        empty="No pull requests waiting 10 days or more."
      >
        {unattended.items.map((item) => (
          <li key={`${item.repo}#${item.number}`} className={row}>
            <a
              href={`https://github.com/flathub/${item.repo}/pull/${item.number}`}
              target="_blank"
              rel="noreferrer"
              className="min-w-0 flex-1 truncate hover:underline"
            >
              {item.title}
            </a>
            <span className="hidden truncate font-mono text-xs text-muted-foreground sm:inline">
              {item.repo}#{item.number}
            </span>
            <Age value={item.opened_at} now={now} />
          </li>
        ))}
      </Section>
    </>
  )
}

export default function AdminPageClient() {
  const user = useUserContext()
  const moderator =
    user.info?.permissions?.includes(Permission.moderation) ?? false

  return (
    <AdminLayoutClient condition={hasAdminDestination}>
      {moderator && (
        <div
          className={cn(
            permissionReviewTheme,
            "mx-auto flex w-11/12 max-w-11/12 flex-col gap-8 py-8 2xl:max-w-page",
          )}
        >
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            Overview
          </h1>
          <Overview />
        </div>
      )}
    </AdminLayoutClient>
  )
}

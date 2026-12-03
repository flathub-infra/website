"use client"

import { useStatusBannerApiApiStatusBannerGet } from "src/codegen-pipeline"
import { appCardBase } from "@/components/ui/card"
import { BuildRequestNotice } from "./build-request-notice"
import { Button } from "@/components/ui/button"

export function BuildStatusBanner() {
  const query = useStatusBannerApiApiStatusBannerGet({
    query: { refetchInterval: 2 * 60 * 60 * 1000 },
  })
  const banner = query.data?.data
  if (query.isError && !banner) {
    return (
      <BuildRequestNotice
        kind={query.isRefetchError ? "refresh" : "initial"}
        isFetching={query.isFetching}
        onRetry={() => query.refetch()}
      >
        {query.isRefetchError
          ? "Could not refresh service status."
          : "Could not load service status."}
      </BuildRequestNotice>
    )
  }
  if (!banner) return null
  return (
    <div role="alert" className={`${appCardBase} space-y-2 p-5`}>
      <h2
        className={`font-semibold ${banner.severity === "error" ? "text-red-700 dark:text-red-300" : ""}`}
      >
        {banner.label}
      </h2>
      <div className="space-y-1 text-sm leading-relaxed">
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span>{banner.summary_status}</span>
          <a
            className="text-primary underline"
            href={banner.status_url}
            target="_blank"
            rel="noopener noreferrer"
          >
            Service status
          </a>
        </p>
        {banner.issues.map((issue) => (
          <p key={issue.permalink}>
            <span>{issue.system}: </span>
            <a
              className="text-primary underline"
              href={issue.permalink}
              target="_blank"
              rel="noopener noreferrer"
            >
              {issue.title}
            </a>
          </p>
        ))}
        {query.isRefetchError && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-muted-foreground">
              Could not refresh service status; showing the last report.
            </p>
            <Button
              variant="secondary"
              disabled={query.isFetching}
              onClick={() => query.refetch()}
            >
              Retry
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}

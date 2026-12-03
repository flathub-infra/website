"use client"

import { useStatusBannerApiApiStatusBannerGet } from "src/codegen-pipeline"
import { appCardBase } from "@/components/ui/card"
import { Button } from "@/components/ui/button"

export function BuildStatusBanner() {
  const query = useStatusBannerApiApiStatusBannerGet({
    query: { refetchInterval: 2 * 60 * 60 * 1000 },
  })
  const banner = query.data?.data
  if (query.isError && !banner) {
    return (
      <div
        role="alert"
        className={`${appCardBase} flex flex-wrap items-center justify-between gap-3 p-5`}
      >
        <p className="text-sm font-medium text-red-700 dark:text-red-300">
          Could not load service status.
        </p>
        <Button
          type="button"
          variant="secondary"
          onClick={() => query.refetch()}
        >
          Retry
        </Button>
      </div>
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
        <p>
          {banner.summary_status}
          {" · "}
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
          <p className="text-muted-foreground">
            Could not refresh service status; showing the last report.
          </p>
        )}
      </div>
    </div>
  )
}

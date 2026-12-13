import { PipelineSummary, type PipelineStatus } from "src/codegen-pipeline"
import {
  appCardBase,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Link } from "src/i18n/navigation"
import {
  CheckCircle,
  XCircle,
  Ban,
  Clock,
  Package,
  ArrowRight,
  Repeat2,
} from "lucide-react"
import { AlertCircle } from "lucide-react"
import { formatDistanceToNow } from "date-fns"
import { UTCDate } from "@date-fns/utc"
import { cn } from "@/lib/utils"
import { getPipelineFailureUrl } from "src/builds/pipeline-links"
import { buildDuration } from "src/builds/pipeline-duration"
import { getDashboardStatusLabel, getPipelineOutcome } from "./build-status"

interface BuildGroupProps {
  title: string
  builds: PipelineSummary[]
  repo: "stable" | "beta" | "test"
  compactEmpty?: boolean
  limit?: number
}
function getStatusIcon(status: PipelineStatus, size = "h-4 w-4") {
  switch (status) {
    case "published":
      return <CheckCircle className={cn(size, "text-flathub-status-green")} />
    case "failed":
      return <XCircle className={cn(size, "text-flathub-status-red")} />
    case "cancelled":
    case "expired":
      return <Ban className={cn(size, "text-muted-foreground")} />
    case "running":
    case "succeeded":
      return (
        <Clock
          className={cn(size, "text-flathub-celestial-blue-dark animate-pulse")}
        />
      )
    case "committed":
      return <Package className={cn(size, "text-flathub-status-green")} />
    case "superseded":
      return <AlertCircle className={cn(size, "text-flathub-status-yellow")} />
    default:
      return null
  }
}

function getStatusColor(
  status: PipelineStatus,
): "default" | "secondary" | "destructive" | "outline" {
  switch (status) {
    case "published":
    case "committed":
      return "default"
    case "running":
    case "succeeded":
      return "secondary"
    case "failed":
      return "destructive"
    default:
      return "outline"
  }
}

export function BuildGroup({
  title,
  builds,
  repo,
  compactEmpty = false,
  limit = 10,
}: BuildGroupProps) {
  const displayBuilds = builds.slice(0, limit)
  if (compactEmpty && builds.length === 0) {
    return (
      <p className={`${appCardBase} px-4 py-3 text-sm text-muted-foreground`}>
        No {repo} builds in the last {limit} fetched builds
      </p>
    )
  }

  if (builds.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
        </CardHeader>
        <CardContent className="text-center py-8 text-muted-foreground">
          No {repo} builds found
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>{title}</CardTitle>
          {builds.length > limit && (
            <span className="text-sm text-muted-foreground">
              Showing {displayBuilds.length} of {builds.length}
            </span>
          )}
        </div>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="build-data-table">
            <thead>
              <tr>
                <th className="px-4 py-3 text-start font-semibold">Status</th>
                <th className="px-4 py-3 text-start font-semibold">Commit</th>
                <th className="px-4 py-3 text-start font-semibold">Started</th>
                <th className="px-4 py-3 text-start font-semibold">Duration</th>
                {repo === "stable" && (
                  <th className="px-4 py-3 text-start font-semibold">
                    Reproducibility
                  </th>
                )}
                <th className="px-4 py-3 text-end font-semibold">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {displayBuilds.map((build) => (
                <tr key={build.id}>
                  <td className="px-4 py-3">
                    {(() => {
                      const target =
                        build.status === "failed"
                          ? getPipelineFailureUrl(build)
                          : build.status === "publishing" &&
                              build.update_repo_job_id != null
                            ? `https://hub.flathub.org/status/${build.update_repo_job_id}`
                            : ["committed", "succeeded"].includes(
                                  build.status,
                                ) && build.commit_job_id != null
                              ? `https://hub.flathub.org/status/${build.commit_job_id}`
                              : null
                      const badge = (
                        <>
                          <Badge variant={getStatusColor(build.status)}>
                            {getDashboardStatusLabel(build.status)}
                          </Badge>
                        </>
                      )
                      return (
                        <div className="flex items-start gap-2">
                          {getStatusIcon(build.status)}
                          <div>
                            {target ? (
                              <a href={target} target="_blank" rel="noreferrer">
                                {badge}
                              </a>
                            ) : (
                              badge
                            )}
                            {getPipelineOutcome(build) && (
                              <p className="mt-1 text-xs text-muted-foreground">
                                {getPipelineOutcome(build)}
                              </p>
                            )}
                          </div>
                        </div>
                      )
                    })()}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {build.source_repo && (build.pr_number || build.sha) ? (
                      <a
                        href={`https://github.com/${build.source_repo}/${build.pr_number ? `pull/${build.pr_number}` : `commit/${build.sha}`}`}
                        target="_blank"
                        rel="noreferrer"
                        className="hover:underline"
                      >
                        {build.pr_number
                          ? `PR #${build.pr_number}`
                          : build.sha?.slice(0, 7)}
                      </a>
                    ) : (
                      <span>-</span>
                    )}
                  </td>
                  <td
                    className="px-4 py-3 text-xs text-muted-foreground"
                    title={
                      build.started_at
                        ? new UTCDate(build.started_at).toISOString()
                        : undefined
                    }
                  >
                    {build.started_at ? (
                      build.log_url ? (
                        <a
                          href={build.log_url}
                          target="_blank"
                          rel="noreferrer"
                          className="hover:underline"
                        >
                          {formatDistanceToNow(new UTCDate(build.started_at), {
                            addSuffix: true,
                          })}
                        </a>
                      ) : (
                        formatDistanceToNow(new UTCDate(build.started_at), {
                          addSuffix: true,
                        })
                      )
                    ) : build.status === "pending" ? (
                      "Pending"
                    ) : (
                      "-"
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs">{buildDuration(build)}</td>
                  {repo === "stable" && (
                    <td className="px-4 py-3 text-xs">
                      {(() => {
                        const badge = (
                          <Badge variant="secondary" className="gap-1">
                            <Repeat2 className="h-3 w-3" />
                            {build.reprocheck_status_code === "0"
                              ? "Reproducible"
                              : build.reprocheck_status_code === "42"
                                ? "Unreproducible"
                                : build.reprocheck_status_code === "1"
                                  ? "Failed to rebuild"
                                  : build.repro_pipeline_id
                                    ? "Unknown"
                                    : "No reprocheck"}
                          </Badge>
                        )
                        return build.repro_pipeline_id ? (
                          <Link href={`/builds/${build.repro_pipeline_id}`}>
                            {badge}
                          </Link>
                        ) : (
                          badge
                        )
                      })()}
                    </td>
                  )}
                  <td className="px-4 py-3 text-end">
                    <Button
                      variant="ghost"
                      size="sm"
                      render={
                        <Link
                          href={`/builds/${build.id}`}
                          aria-label={`Details for build ${build.build_id ?? build.id}`}
                        />
                      }
                    >
                      Details <ArrowRight data-icon="inline-end" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  )
}

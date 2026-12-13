import { PipelineSummary, type PipelineStatus } from "src/codegen-pipeline"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { appCardBase } from "@/components/ui/card"
import { Link } from "src/i18n/navigation"
import {
  Clock,
  ExternalLink,
  CheckCircle,
  XCircle,
  Ban,
  AlertCircle,
  Package,
  ArrowRight,
  GitCommit,
  GitPullRequest,
  Rocket,
} from "lucide-react"
import { formatDistanceToNow } from "date-fns"
import { UTCDate } from "@date-fns/utc"
import { getRepoBadgeVariant } from "./build-card"
import { cn } from "@/lib/utils"
import { getPipelineFailureUrl } from "src/builds/pipeline-links"
import { buildDuration } from "src/builds/pipeline-duration"
import { getDashboardStatusLabel, getPipelineOutcome } from "./build-status"

interface BuildTableProps {
  pipelines: PipelineSummary[]
}

function getStatusIcon(status: PipelineStatus) {
  const iconClass = "h-4 w-4"
  switch (status) {
    case "published":
      return (
        <CheckCircle className={cn(iconClass, "text-flathub-status-green")} />
      )
    case "failed":
      return <XCircle className={cn(iconClass, "text-flathub-status-red")} />
    case "cancelled":
    case "expired":
      return <Ban className={cn(iconClass, "text-muted-foreground")} />
    case "running":
      return (
        <Clock
          className={cn(
            iconClass,
            "text-flathub-celestial-blue-dark animate-pulse",
          )}
        />
      )
    case "publishing":
      return (
        <Rocket
          className={cn(iconClass, "text-flathub-sunset-pink animate-pulse")}
        />
      )
    case "committed":
      return <Package className={cn(iconClass, "text-flathub-status-green")} />
    case "pending":
      return <Clock className={cn(iconClass, "text-muted-foreground")} />
    case "succeeded":
      return (
        <CheckCircle
          className={cn(
            iconClass,
            "text-flathub-status-green dark:text-flathub-status-green-dark",
          )}
        />
      )
    case "superseded":
      return (
        <AlertCircle className={cn(iconClass, "text-flathub-status-yellow")} />
      )
    default:
      return null
  }
}

function statusUrl(pipeline: PipelineSummary): string | null {
  if (pipeline.status === "failed") {
    return getPipelineFailureUrl(pipeline)
  }
  if (
    ["succeeded", "committed"].includes(pipeline.status) &&
    pipeline.commit_job_id != null
  ) {
    return `https://hub.flathub.org/status/${pipeline.commit_job_id}`
  }
  if (pipeline.status === "publishing" && pipeline.update_repo_job_id != null) {
    return `https://hub.flathub.org/status/${pipeline.update_repo_job_id}`
  }
  return null
}

function BuildRow({ pipeline }: { pipeline: PipelineSummary }) {
  const getSourceInfo = () => {
    const { source_repo: repo, sha, pr_number } = pipeline

    // Parse repo string like "flathub/org.archivekeep.ArchiveKeep"
    const repoParts = repo?.split("/")
    if (!repoParts || repoParts.length !== 2) {
      return null
    }

    const [repo_owner, repo_name] = repoParts

    if (pr_number) {
      const prUrl = `https://github.com/${repo_owner}/${repo_name}/pull/${pr_number}`
      return {
        type: "pr" as const,
        label: `PR #${pr_number}`,
        url: prUrl,
      }
    }

    if (sha) {
      const commitUrl = `https://github.com/${repo_owner}/${repo_name}/commit/${sha}`
      const shortCommit = sha.substring(0, 7)
      return {
        type: "commit" as const,
        label: shortCommit,
        url: commitUrl,
      }
    }

    return null
  }
  const destination = statusUrl(pipeline)

  const sourceInfo = getSourceInfo()

  return (
    <>
      {/* Desktop view */}
      <tr className="hidden md:table-row">
        <td className="whitespace-nowrap">
          {destination ? (
            <a
              href={destination}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 hover:underline"
            >
              {getStatusIcon(pipeline.status)}
              <span className="text-sm font-semibold">
                {getDashboardStatusLabel(pipeline.status)}
              </span>
            </a>
          ) : (
            <div className="flex items-center gap-3">
              {getStatusIcon(pipeline.status)}
              <span className="text-sm font-semibold">
                {getDashboardStatusLabel(pipeline.status)}
              </span>
            </div>
          )}
          {getPipelineOutcome(pipeline) && (
            <p className="mt-1 text-xs text-muted-foreground">
              {getPipelineOutcome(pipeline)}
            </p>
          )}
        </td>
        <td className="font-medium max-w-xs">
          <Link
            href={`/builds/apps/${pipeline.app_id}`}
            className="hover:text-primary transition-colors flex items-center gap-2 group"
          >
            <span
              className="truncate font-mono text-xs group-hover:underline"
              title={pipeline.app_id}
            >
              {pipeline.app_id}
            </span>
          </Link>
        </td>
        <td>
          {pipeline.repo ? (
            <Badge
              variant={getRepoBadgeVariant(pipeline.repo)}
              className="font-semibold"
            >
              {pipeline.repo.toUpperCase()}
            </Badge>
          ) : (
            <span className="text-muted-foreground text-xs">-</span>
          )}
        </td>
        <td className="text-sm">
          {sourceInfo ? (
            <a
              href={sourceInfo.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 hover:text-primary transition-colors group"
            >
              {sourceInfo.type === "pr" ? (
                <GitPullRequest className="h-4 w-4 text-flathub-celestial-blue-dark group-hover:text-primary transition-colors" />
              ) : (
                <GitCommit className="h-4 w-4 text-flathub-celestial-blue-dark group-hover:text-primary transition-colors" />
              )}
              <span className="font-mono font-medium group-hover:underline">
                {sourceInfo.label}
              </span>
              <ExternalLink className="h-3 w-3 opacity-50 group-hover:opacity-100" />
            </a>
          ) : (
            <span className="text-muted-foreground text-xs">-</span>
          )}
        </td>
        <td
          className="whitespace-nowrap text-xs text-muted-foreground"
          title={
            pipeline.started_at
              ? new UTCDate(pipeline.started_at).toISOString()
              : undefined
          }
        >
          {pipeline.started_at ? (
            pipeline.log_url ? (
              <a
                href={pipeline.log_url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {formatDistanceToNow(new UTCDate(pipeline.started_at), {
                  addSuffix: true,
                })}
              </a>
            ) : (
              formatDistanceToNow(new UTCDate(pipeline.started_at), {
                addSuffix: true,
              })
            )
          ) : (
            "Pending"
          )}
        </td>
        <td className="whitespace-nowrap font-mono text-xs tabular-nums">
          {buildDuration(pipeline)}
        </td>
        <td className="text-end">
          <Button
            variant="ghost"
            size="sm"
            className="group hover:bg-primary/10"
            render={
              <Link
                href={`/builds/${pipeline.id}`}
                className="flex items-center gap-2"
              />
            }
          >
            <span className="text-xs font-medium">Details</span>
            <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
          </Button>
        </td>
      </tr>

      {/* Mobile view */}
      <tr className={`${appCardBase} block md:hidden`}>
        <td className="block p-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              {destination ? (
                <a
                  href={destination}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 hover:underline"
                >
                  {getStatusIcon(pipeline.status)}
                  <span className="text-sm font-semibold">
                    {getDashboardStatusLabel(pipeline.status)}
                  </span>
                </a>
              ) : (
                <div className="flex items-center gap-2">
                  {getStatusIcon(pipeline.status)}
                  <span className="text-sm font-semibold">
                    {getDashboardStatusLabel(pipeline.status)}
                  </span>
                </div>
              )}
              {pipeline.repo && (
                <Badge
                  variant={getRepoBadgeVariant(pipeline.repo)}
                  className="font-semibold text-xs"
                >
                  {pipeline.repo.toUpperCase()}
                </Badge>
              )}
            </div>
            {getPipelineOutcome(pipeline) && (
              <p className="text-xs text-muted-foreground">
                {getPipelineOutcome(pipeline)}
              </p>
            )}

            <Link
              href={`/builds/apps/${pipeline.app_id}`}
              className="hover:text-primary transition-colors block font-mono text-xs break-all hover:underline text-foreground"
            >
              {pipeline.app_id}
            </Link>

            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span
                title={
                  pipeline.started_at
                    ? new UTCDate(pipeline.started_at).toISOString()
                    : undefined
                }
              >
                {pipeline.started_at ? (
                  pipeline.log_url ? (
                    <a
                      href={pipeline.log_url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {formatDistanceToNow(new UTCDate(pipeline.started_at), {
                        addSuffix: true,
                      })}
                    </a>
                  ) : (
                    formatDistanceToNow(new UTCDate(pipeline.started_at), {
                      addSuffix: true,
                    })
                  )
                ) : (
                  "Pending"
                )}
              </span>
              <span>{buildDuration(pipeline)}</span>
            </div>

            {sourceInfo ? (
              <a
                href={sourceInfo.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 hover:text-primary transition-colors group text-sm text-foreground"
              >
                {sourceInfo.type === "pr" ? (
                  <GitPullRequest className="h-4 w-4 text-flathub-celestial-blue-dark dark:text-flathub-celestial-blue-light" />
                ) : (
                  <GitCommit className="h-4 w-4 text-flathub-celestial-blue-dark dark:text-flathub-celestial-blue-light" />
                )}
                <span className="font-mono font-medium group-hover:underline">
                  {sourceInfo.label}
                </span>
                <ExternalLink className="h-3 w-3 opacity-50" />
              </a>
            ) : (
              <span className="text-muted-foreground text-xs">-</span>
            )}

            <Button
              variant="ghost"
              size="sm"
              className="w-full justify-start group hover:bg-primary/10 h-8"
              render={
                <Link
                  href={`/builds/${pipeline.id}`}
                  className="flex items-center gap-2"
                />
              }
            >
              <span className="text-xs font-medium">Details</span>
              <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
            </Button>
          </div>
        </td>
      </tr>
    </>
  )
}

export function BuildTable({ pipelines }: BuildTableProps) {
  if (pipelines.length === 0) {
    return (
      <div className={`${appCardBase} py-12 text-center`}>
        <Package className="h-12 w-12 mx-auto mb-3 text-muted-foreground/50" />
        <p className="text-lg font-medium text-muted-foreground">
          No builds found
        </p>
        <p className="text-sm text-muted-foreground/70 mt-1">
          Adjust your filters or check back later
        </p>
      </div>
    )
  }

  return (
    <div className="w-full">
      {/* Desktop table */}
      <div className={`${appCardBase} hidden overflow-hidden md:block`}>
        <div className="overflow-x-auto">
          <table className="build-data-table">
            <thead>
              <tr>
                <th scope="col">Status</th>
                <th scope="col">App ID</th>
                <th scope="col">Repo</th>
                <th scope="col">Source</th>
                <th scope="col">Started</th>
                <th scope="col">Duration</th>
                <th scope="col">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {pipelines.map((pipeline) => (
                <BuildRow key={pipeline.id} pipeline={pipeline} />
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile card view */}
      <div className="md:hidden space-y-3">
        <table className="w-full">
          <tbody className="space-y-3 flex flex-col">
            {pipelines.map((pipeline) => (
              <BuildRow key={pipeline.id} pipeline={pipeline} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

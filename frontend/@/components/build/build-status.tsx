import { cn } from "@/lib/utils"
import {
  CheckCircle,
  XCircle,
  Package,
  CircleDashed,
  AlertCircle,
  Ban,
  Loader2,
  Rocket,
  CheckCheck,
} from "lucide-react"
import { PipelineStatus, PipelineSummary } from "src/codegen-pipeline"
import { Badge } from "@/components/ui/badge"

interface BuildStatusProps {
  pipelineSummary: PipelineSummary
}

export function BuildStatus({ pipelineSummary }: BuildStatusProps) {
  const { status } = pipelineSummary

  return (
    <div className="flex items-center gap-4">
      <div className="flex-shrink-0">
        <StatusIcon status={status} />
      </div>
      <div className="flex-1 space-y-2">
        <StatusBadge status={status} />
        <p className="text-xs text-muted-foreground leading-relaxed">
          {getStatusDescription(status)}
        </p>
      </div>
    </div>
  )
}

function StatusIcon({ status }: { status: PipelineStatus }) {
  const iconClass = "size-10"

  switch (status) {
    case "pending":
      return (
        <div className="p-2 rounded-full bg-muted">
          <CircleDashed className={cn(iconClass, "text-muted-foreground")} />
        </div>
      )
    case "running":
      return (
        <div className="p-2 rounded-full bg-build-running-surface dark:bg-build-running-surface-dark/30">
          <Loader2
            className={cn(
              iconClass,
              "text-build-running-foreground dark:text-build-running-foreground-dark animate-spin",
            )}
          />
        </div>
      )
    case "succeeded":
      return (
        <div className="p-2 rounded-full bg-build-success-surface dark:bg-build-success-surface-dark/30">
          <CheckCheck
            className={cn(
              iconClass,
              "text-build-success-foreground dark:text-build-success-foreground-dark",
            )}
          />
        </div>
      )
    case "committed":
      return (
        <div className="p-2 rounded-full bg-build-committed-surface dark:bg-build-committed-surface-dark/30">
          <Package
            className={cn(
              iconClass,
              "text-build-committed-foreground dark:text-build-committed-foreground-dark",
            )}
          />
        </div>
      )
    case "publishing":
      return (
        <div className="p-2 rounded-full bg-build-publishing-surface dark:bg-build-publishing-surface-dark/30">
          <Rocket
            className={cn(
              iconClass,
              "text-build-publishing-foreground dark:text-build-publishing-foreground-dark animate-pulse",
            )}
          />
        </div>
      )
    case "published":
      return (
        <div className="p-2 rounded-full bg-build-success-surface dark:bg-build-success-surface-dark/30">
          <CheckCircle
            className={cn(
              iconClass,
              "text-build-success-foreground dark:text-build-success-foreground-dark",
            )}
          />
        </div>
      )
    case "failed":
      return (
        <div className="p-2 rounded-full bg-build-failure-surface dark:bg-build-failure-surface-dark/30">
          <XCircle
            className={cn(
              iconClass,
              "text-build-failure-foreground dark:text-build-failure-foreground-dark",
            )}
          />
        </div>
      )
    case "cancelled":
    case "expired":
      return (
        <div className="p-2 rounded-full bg-build-inactive-surface dark:bg-build-inactive-surface-dark/30">
          <Ban
            className={cn(
              iconClass,
              "text-build-inactive-foreground dark:text-build-inactive-foreground-dark",
            )}
          />
        </div>
      )
    case "superseded":
      return (
        <div className="p-2 rounded-full bg-build-waiting-surface dark:bg-build-waiting-surface-dark/30">
          <AlertCircle
            className={cn(
              iconClass,
              "text-build-waiting-foreground dark:text-build-waiting-foreground-dark",
            )}
          />
        </div>
      )
    default:
      return (
        <div className="p-2 rounded-full bg-muted">
          <CircleDashed className={cn(iconClass, "text-muted-foreground")} />
        </div>
      )
  }
}

function StatusBadge({ status }: { status: PipelineStatus }) {
  const variant = getStatusVariant(status)
  const label = getStatusLabel(status)

  return (
    <Badge variant={variant} className="w-fit text-sm font-bold px-3 py-1">
      {label}
    </Badge>
  )
}

export function getStatusVariant(
  status: PipelineStatus,
): "default" | "secondary" | "destructive" | "outline" {
  switch (status) {
    case "succeeded":
    case "published":
    case "committed":
      return "default"
    case "running":
    case "publishing":
      return "secondary"
    case "failed":
      return "destructive"
    default:
      return "outline"
  }
}

export function getStatusLabel(status: PipelineStatus): string {
  switch (status) {
    case "pending":
      return "Pending"
    case "running":
      return "Building"
    case "succeeded":
      return "Build Succeeded"
    case "committed":
      return "Committed"
    case "publishing":
      return "Publishing"
    case "published":
      return "Published"
    case "failed":
      return "Failed"
    case "cancelled":
      return "Cancelled"
    case "superseded":
      return "Superseded"
    case "expired":
      return "Expired"
    default:
      return status
  }
}

export function getStatusDescription(status: PipelineStatus): string {
  switch (status) {
    case "pending":
      return "Build is queued and waiting to start"
    case "running":
      return "Build is actively running on the build server"
    case "succeeded":
      return "Build completed successfully and is ready to publish"
    case "committed":
      return "Changes have been committed to the repository"
    case "publishing":
      return "Build artifacts are being published to Flathub"
    case "published":
      return "Successfully published and available on Flathub"
    case "failed":
      return "Build encountered errors and could not complete"
    case "cancelled":
      return "Build was manually cancelled before completion"
    case "superseded":
      return "This build was replaced by a newer version"
    case "expired":
      return "This build has expired"
    default:
      return "Status information unavailable"
  }
}

const DASHBOARD_STATUS_LABELS: Record<PipelineStatus, string> = {
  pending: "Pending",
  running: "Building",
  succeeded: "Committing",
  committed: "Committed",
  publishing: "Publishing",
  published: "Published",
  failed: "Failed",
  cancelled: "Cancelled",
  superseded: "Superseded",
  expired: "Expired",
}

export function getDashboardStatusLabel(status: PipelineStatus): string {
  return DASHBOARD_STATUS_LABELS[status] ?? status
}

export function getPipelineOutcome(
  pipeline: Pick<PipelineSummary, "status" | "repo" | "review_required">,
): string | null {
  if (pipeline.status !== "committed") {
    return null
  }
  if (pipeline.repo === "stable" || pipeline.repo === "beta") {
    return pipeline.review_required
      ? "Awaiting moderation"
      : "Awaiting publication"
  }
  if (pipeline.repo === "test") {
    return "Test build ready"
  }
  return "Committed"
}

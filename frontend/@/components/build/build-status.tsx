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
        <div className="p-2 rounded-full bg-flathub-celestial-blue-dark/15">
          <Loader2
            className={cn(
              iconClass,
              "text-flathub-celestial-blue-dark dark:text-flathub-celestial-blue-light animate-spin",
            )}
          />
        </div>
      )
    case "succeeded":
      return (
        <div className="p-2 rounded-full bg-flathub-status-green/15">
          <CheckCheck
            className={cn(
              iconClass,
              "text-flathub-status-green dark:text-flathub-status-green-dark",
            )}
          />
        </div>
      )
    case "committed":
      return (
        <div className="p-2 rounded-full bg-flathub-status-green/15">
          <Package
            className={cn(
              iconClass,
              "text-flathub-status-green dark:text-flathub-status-green-dark",
            )}
          />
        </div>
      )
    case "publishing":
      return (
        <div className="p-2 rounded-full bg-flathub-sunset-pink/15">
          <Rocket
            className={cn(iconClass, "text-flathub-sunset-pink animate-pulse")}
          />
        </div>
      )
    case "published":
      return (
        <div className="p-2 rounded-full bg-flathub-status-green/15">
          <CheckCircle
            className={cn(
              iconClass,
              "text-flathub-status-green dark:text-flathub-status-green-dark",
            )}
          />
        </div>
      )
    case "failed":
      return (
        <div className="p-2 rounded-full bg-flathub-status-red/15">
          <XCircle
            className={cn(
              iconClass,
              "text-flathub-status-red dark:text-flathub-electric-red",
            )}
          />
        </div>
      )
    case "cancelled":
    case "expired":
      return (
        <div className="p-2 rounded-full bg-muted-foreground/15">
          <Ban className={cn(iconClass, "text-muted-foreground")} />
        </div>
      )
    case "superseded":
      return (
        <div className="p-2 rounded-full bg-flathub-status-yellow/15">
          <AlertCircle
            className={cn(
              iconClass,
              "text-flathub-status-yellow dark:text-flathub-status-yellow-dark",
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

import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { appCardBase } from "@/components/ui/card"

export function BuildRequestNotice({
  children,
  kind = "refresh",
  onRetry,
  isFetching,
}: {
  children: ReactNode
  kind?: "initial" | "refresh"
  onRetry: () => void
  isFetching: boolean
}) {
  return (
    <div
      className={`${appCardBase} flex flex-wrap items-center justify-between gap-3 p-5`}
    >
      <p
        role="alert"
        className={
          kind === "initial"
            ? "text-sm font-medium text-red-700 dark:text-red-300"
            : "text-sm text-muted-foreground"
        }
      >
        {children}
      </p>
      <Button variant="secondary" disabled={isFetching} onClick={onRetry}>
        Retry
      </Button>
    </div>
  )
}

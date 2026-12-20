import type { ReactNode } from "react"
import { cn } from "@/lib/utils"
import { ApplicationCardSkeleton } from "./ApplicationCard"

export function ApplicationGrid({
  children,
  layout = "default",
  className,
}: {
  children: ReactNode
  layout?: "default" | "search"
  className?: string
}) {
  return (
    <div
      className={cn(
        "grid grid-cols-1 justify-around gap-4",
        layout === "search"
          ? "lg:grid-cols-2 2xl:grid-cols-3"
          : "md:grid-cols-2 lg:grid-cols-3",
        className,
      )}
    >
      {children}
    </div>
  )
}

export function ApplicationCardSkeletons({ count }: { count: number }) {
  return Array.from({ length: count }, (_, index) => (
    <ApplicationCardSkeleton key={index} />
  ))
}

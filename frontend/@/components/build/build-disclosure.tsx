import type { ReactNode } from "react"
import { ChevronDown } from "lucide-react"
import { appCardBase } from "@/components/ui/card"

export function BuildDisclosure({
  title,
  count,
  open,
  children,
}: {
  title: string
  count?: number
  open?: boolean
  children: ReactNode
}) {
  return (
    <details
      open={open}
      className={`${appCardBase} group min-w-0 overflow-hidden`}
    >
      <summary className="flex cursor-pointer items-center gap-3 px-5 py-4 font-semibold hover:bg-foreground/5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
        <span className="flex-1">{title}</span>
        {count !== undefined && (
          <span className="text-sm font-normal text-muted-foreground tabular-nums">
            {count.toLocaleString()}
          </span>
        )}
        <ChevronDown
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground group-open:rotate-180"
        />
      </summary>
      {children}
    </details>
  )
}

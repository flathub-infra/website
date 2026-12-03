import type { ComponentProps } from "react"
import { ChevronDown } from "lucide-react"
import { appCardBase } from "@/components/ui/card"
import { cn } from "@/lib/utils"

export function DisclosureCount({ children }: { children: string }) {
  return (
    <span className="text-sm font-normal text-muted-foreground tabular-nums">
      {children}
    </span>
  )
}

export function DisclosureCard({
  title,
  count,
  summaryClassName,
  children,
  ...props
}: {
  title: string
  count?: string
  summaryClassName?: string
} & Pick<ComponentProps<"details">, "open" | "onToggle" | "children">) {
  return (
    <details
      {...props}
      className={`${appCardBase} group min-w-0 overflow-hidden`}
    >
      <summary
        className={cn(
          "flex cursor-pointer items-center gap-3 px-5 py-4 font-semibold hover:bg-foreground/5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden",
          summaryClassName,
        )}
      >
        <span className="flex-1">{title}</span>
        {count !== undefined && <DisclosureCount>{count}</DisclosureCount>}
        <ChevronDown
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground group-open:rotate-180"
        />
      </summary>
      {children}
    </details>
  )
}

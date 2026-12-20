import * as React from "react"

import { cn } from "@/lib/utils"

const inputSizes = {
  sm: "h-8 rounded-lg",
  md: "h-9 rounded-lg",
  default: "h-12 rounded-xl",
}

function Input({
  className,
  type,
  variant = "default",
  controlSize = "default",
  ...props
}: React.ComponentProps<"input"> & {
  variant?: "default" | "surface"
  controlSize?: keyof typeof inputSizes
}) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "flex w-full border border-input px-3 py-1 text-sm shadow-xs transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
        inputSizes[controlSize],
        "text-base",
        variant === "surface"
          ? "bg-background"
          : "bg-flathub-gainsborow dark:bg-field-background-dark",
        className,
      )}
      {...props}
    />
  )
}

export { Input }

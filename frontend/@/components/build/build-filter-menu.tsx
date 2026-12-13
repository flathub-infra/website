"use client"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ChevronDown } from "lucide-react"
import { cn } from "@/lib/utils"

export function BuildFilterMenu<Value extends string>({
  label,
  value,
  options,
  labels,
  onChange,
  dotClassName,
  className,
}: {
  label: string
  value: Value
  options: readonly Value[]
  labels: Record<Value, string>
  onChange: (value: Value) => void
  dotClassName?: string
  className?: string
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="secondary"
            aria-label={`${label}: ${labels[value]}`}
            className={cn(
              "gap-2 bg-current/15 px-3 shadow-none hover:bg-current/20",
              className,
            )}
          />
        }
      >
        {dotClassName && (
          <span
            aria-hidden="true"
            className={cn("size-2 rounded-full", dotClassName)}
          />
        )}
        {labels[value]}
        <ChevronDown aria-hidden="true" className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuRadioGroup
          value={value}
          onValueChange={(nextValue) => {
            const selected = options.find((option) => option === nextValue)
            if (selected !== undefined) {
              onChange(selected)
            }
          }}
        >
          <DropdownMenuLabel>Filter by {label}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {options.map((option) => (
            <DropdownMenuRadioItem key={option} value={option}>
              {labels[option]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

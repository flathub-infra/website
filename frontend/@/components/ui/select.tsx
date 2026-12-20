"use client"

import * as React from "react"
import * as SelectPrimitive from "@ui-sdk/react/select"
import { CheckIcon, ChevronDownIcon } from "lucide-react"

import { cn } from "@/lib/utils"
import {
  selectionContent,
  selectionField,
  selectionItem,
  selectionMotion,
} from "./selection-styles"

type SelectStyle = { variant?: "default" | "filled" }

const Select = SelectPrimitive.Select

function SelectGroup({
  ...props
}: React.ComponentProps<typeof SelectPrimitive.SelectGroup>) {
  return <SelectPrimitive.SelectGroup data-slot="select-group" {...props} />
}

function SelectValue({
  ...props
}: React.ComponentProps<typeof SelectPrimitive.SelectValue>) {
  return <SelectPrimitive.SelectValue data-slot="select-value" {...props} />
}

function SelectTrigger({
  className,
  variant,
  size = "default",
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.SelectTrigger> &
  SelectStyle & {
    size?: "sm" | "default" | "lg"
  }) {
  return (
    <SelectPrimitive.SelectTrigger
      data-slot="select-trigger"
      data-size={size}
      className={cn(
        "border-input data-[placeholder]:text-muted-foreground [&_svg:not([class*='text-'])]:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive dark:bg-input/30 dark:hover:bg-input/50 flex w-fit items-center justify-between gap-2 rounded-md border bg-transparent px-3 py-2 text-sm whitespace-nowrap shadow-xs transition-control outline-none focus-visible:ring-3 disabled:cursor-not-allowed disabled:opacity-50 data-[size=default]:h-9 data-[size=sm]:h-8 *:data-[slot=select-value]:line-clamp-1 *:data-[slot=select-value]:flex *:data-[slot=select-value]:items-center *:data-[slot=select-value]:gap-2 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        variant === "filled" && [
          selectionField,
          "hover:bg-flathub-gainsborow data-open:bg-flathub-gainsborow dark:hover:bg-field-background-dark dark:data-open:bg-field-background-dark [&>svg]:text-flathub-granite-gray dark:[&>svg]:text-flathub-gainsborow [&>svg]:opacity-100",
        ],
        size === "lg" && "h-11",
        className,
      )}
      {...props}
    >
      {children as React.ReactNode}
      <ChevronDownIcon aria-hidden className="size-4 opacity-50" />
    </SelectPrimitive.SelectTrigger>
  )
}

function SelectContent({
  className,
  variant,
  align = "start",
  sideOffset = 4,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.SelectContent> & SelectStyle) {
  return (
    <SelectPrimitive.SelectContent
      data-slot="select-content"
      align={align}
      sideOffset={sideOffset}
      alignItemWithTrigger={false}
      keepMounted
      className={cn(
        "bg-popover text-popover-foreground relative max-h-(--available-height) w-(--anchor-width) max-w-(--available-width) min-w-32 overflow-x-hidden overflow-y-auto rounded-md border p-1 shadow-md",
        selectionMotion,
        variant === "filled" && selectionContent,
        className,
      )}
      {...props}
    />
  )
}

function SelectLabel({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.SelectGroupLabel>) {
  return (
    <SelectPrimitive.SelectGroupLabel
      data-slot="select-label"
      className={cn("text-muted-foreground px-2 py-1.5 text-xs", className)}
      {...props}
    />
  )
}

function SelectItem<Value>({
  className,
  variant,
  children,
  label,
  description,
  ...props
}: Omit<
  React.ComponentProps<typeof SelectPrimitive.SelectItem<Value>>,
  "children"
> &
  SelectStyle & {
    children?: React.ReactNode
    description?: React.ReactNode
  }) {
  const labelId = React.useId()
  const descriptionId = `${labelId}-description`
  const itemLabel =
    label === undefined && typeof children === "string" ? children : label

  return (
    <SelectPrimitive.SelectItem
      data-slot="select-item"
      label={itemLabel}
      aria-labelledby={description ? labelId : undefined}
      aria-describedby={description ? descriptionId : undefined}
      className={cn(
        "data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground [&_svg:not([class*='text-'])]:text-muted-foreground relative flex w-full cursor-default items-center gap-2 rounded-sm py-1.5 pe-8 ps-2 text-sm outline-hidden select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        variant === "filled" && selectionItem,
        className,
      )}
      {...props}
    >
      <span className="absolute end-2 flex size-3.5 items-center justify-center">
        <SelectPrimitive.SelectItemIndicator>
          <CheckIcon className="size-4" />
        </SelectPrimitive.SelectItemIndicator>
      </span>
      {description ? (
        <span className="flex min-w-0 flex-col items-start text-start">
          <SelectPrimitive.SelectItemText id={labelId}>
            {children}
          </SelectPrimitive.SelectItemText>
          <span id={descriptionId}>{description}</span>
        </span>
      ) : (
        <SelectPrimitive.SelectItemText>
          {children}
        </SelectPrimitive.SelectItemText>
      )}
    </SelectPrimitive.SelectItem>
  )
}

function SelectSeparator({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.SelectSeparator>) {
  return (
    <SelectPrimitive.SelectSeparator
      data-slot="select-separator"
      className={cn("bg-border pointer-events-none -mx-1 my-1 h-px", className)}
      {...props}
    />
  )
}

export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
}

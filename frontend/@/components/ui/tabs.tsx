"use client"

import * as React from "react"
import * as TabsPrimitive from "@ui-sdk/react/tabs"

import { cn } from "@/lib/utils"

type TabsVariant = "default" | "rail" | "underline"

function Tabs<Value extends string>(
  props: React.ComponentProps<typeof TabsPrimitive.Tabs<Value>>,
) {
  return <TabsPrimitive.Tabs activation="automatic" loop {...props} />
}

const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.TabsList>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.TabsList> & {
    variant?: TabsVariant
  }
>(({ className, variant = "default", ...props }, ref) => (
  <TabsPrimitive.TabsList
    ref={ref}
    className={cn(
      variant === "rail"
        ? "flex h-auto flex-col items-stretch gap-1"
        : variant === "underline"
          ? "flex flex-wrap gap-x-3 border-b px-3"
          : "inline-flex h-9 items-center justify-center rounded-lg bg-muted p-1 text-muted-foreground",
      className,
    )}
    {...props}
  />
))
TabsList.displayName = "TabsList"

const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.TabsTab>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.TabsTab> & {
    variant?: TabsVariant
  }
>(({ className, variant = "default", ...props }, ref) => (
  <TabsPrimitive.TabsTab
    ref={ref}
    className={cn(
      "inline-flex items-center text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50",
      variant === "rail"
        ? "justify-start gap-3 whitespace-normal border-s-2 border-transparent px-3 py-3 text-start text-muted-foreground hover:bg-muted hover:text-foreground data-[selected]:border-primary data-[selected]:bg-muted data-[selected]:text-foreground"
        : variant === "underline"
          ? "relative min-h-11 px-2 py-3 text-caption hover:text-foreground data-[selected]:font-semibold data-[selected]:text-foreground"
          : "justify-center whitespace-nowrap rounded-md px-3 py-1 data-[selected]:bg-background data-[selected]:text-foreground data-[selected]:shadow",
      className,
    )}
    {...props}
  />
))
TabsTrigger.displayName = "TabsTrigger"

const TabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.TabsPanel>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.TabsPanel>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.TabsPanel
    ref={ref}
    className={cn(
      "mt-2 ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
      className,
    )}
    {...props}
  />
))
TabsContent.displayName = "TabsContent"

export { Tabs, TabsList, TabsTrigger, TabsContent }

"use client"

import * as React from "react"
import * as SwitchPrimitive from "@ui-sdk/react/switch"

import { cn } from "@/lib/utils"

function Switch({
  className,
  ...props
}: React.ComponentProps<typeof SwitchPrimitive.Switch>) {
  return (
    <SwitchPrimitive.Switch
      data-slot="switch"
      className={cn(
        "peer data-checked:bg-primary data-unchecked:bg-input focus-visible:border-ring focus-visible:ring-ring/50 inline-flex h-5 w-9 shrink-0 items-center rounded-full border-2 border-transparent shadow-xs transition-all outline-none focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.SwitchThumb
        data-slot="switch-thumb"
        className={cn(
          "bg-background pointer-events-none block size-4 rounded-full ring-0 shadow-lg transition-transform data-checked:translate-x-4 rtl:data-checked:-translate-x-4 data-unchecked:translate-x-0 rtl:data-unchecked:-translate-x-0",
        )}
      />
    </SwitchPrimitive.Switch>
  )
}

export { Switch }

"use client"

import {
  Toast,
  ToastDescription,
  ToastRegion,
  ToastTitle,
  toast,
} from "@ui-sdk/react/toast"
import { CircleCheck, CircleX, Info } from "lucide-react"

const icons = {
  success: CircleCheck,
  error: CircleX,
  info: Info,
}

function Toaster() {
  return (
    <ToastRegion
      side="bottom"
      align="end"
      className="pointer-events-none fixed inset-x-4 bottom-4 z-50 m-0 overflow-visible border-0 bg-transparent p-0 outline-none sm:inset-s-auto sm:w-88"
    >
      {({ type }) => {
        const Icon = icons[type]

        return (
          <Toast className="group/toast pointer-events-auto absolute inset-x-0 bottom-0 z-[calc(1000-var(--toast-index))] h-(--height) origin-bottom rounded-lg bg-background text-foreground shadow-[0_-2px_10px_rgb(0_0_0/0.12),0_5px_12px_rgb(0_0_0/0.14)] dark:shadow-lg outline-none [transform:translateX(var(--toast-swipe-x,0px))_translateY(calc(var(--toast-swipe-y,0px)-(var(--toast-index)*var(--peek))-(var(--shrink)*var(--height))))_scale(var(--scale))] transition-[transform,height,opacity] duration-300 focus-visible:ring-2 focus-visible:ring-ring data-expanded:h-(--toast-height) data-expanded:[transform:translateX(var(--toast-swipe-x,0px))_translateY(var(--offset-y))] data-starting-style:translate-y-4 data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none">
            <div className="flex h-full items-center gap-2 overflow-hidden px-4 py-3 group-not-data-front/toast:opacity-0 group-data-expanded/toast:opacity-100">
              {Icon && <Icon aria-hidden className="size-4 shrink-0" />}
              <div className="flex min-w-0 flex-col gap-1">
                <ToastTitle className="text-sm font-medium" />
                <ToastDescription className="text-sm text-muted-foreground" />
              </div>
            </div>
          </Toast>
        )
      }}
    </ToastRegion>
  )
}

export { toast, Toaster }

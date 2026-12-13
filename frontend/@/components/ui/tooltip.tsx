"use client"

import * as React from "react"
import * as TooltipPrimitive from "@ui-sdk/react/tooltip"

import { cn } from "@/lib/utils"

const TooltipTouchContext = React.createContext<
  ((event: Event) => void) | null
>(null)

function Tooltip({
  controller: suppliedController,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Tooltip>) {
  const [localController] = React.useState(() =>
    TooltipPrimitive.createTooltipController(),
  )
  const controller = suppliedController ?? localController
  const touchTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null,
  )

  const clearTouchTimeout = React.useCallback(() => {
    if (touchTimeoutRef.current) {
      clearTimeout(touchTimeoutRef.current)
      touchTimeoutRef.current = null
    }
  }, [])

  const toggleTouchOpen = React.useCallback(
    (event: Event) => {
      clearTouchTimeout()
      const open = !controller.isOpen()
      controller.setOpen(open, { reason: "trigger-press", event })
      if (open) {
        touchTimeoutRef.current = setTimeout(() => {
          controller.close()
          touchTimeoutRef.current = null
        }, 4000)
      }
    },
    [clearTouchTimeout, controller],
  )

  React.useEffect(() => clearTouchTimeout, [clearTouchTimeout])

  return (
    <TooltipTouchContext.Provider value={toggleTouchOpen}>
      <TooltipPrimitive.Tooltip
        delay={0}
        closeOnPress={false}
        {...props}
        controller={controller}
      />
    </TooltipTouchContext.Provider>
  )
}

type TooltipTriggerProps = React.ComponentProps<
  typeof TooltipPrimitive.TooltipTrigger
> & {
  keepOpenOnTouch?: boolean
}

function TooltipTrigger({
  keepOpenOnTouch = true,
  onClick,
  onPointerDown,
  ...props
}: TooltipTriggerProps) {
  const toggleTouchOpen = React.useContext(TooltipTouchContext)
  const pointerType = React.useRef<string | null>(null)

  return (
    <TooltipPrimitive.TooltipTrigger
      data-slot="tooltip-trigger"
      {...props}
      onPointerDown={(event) => {
        pointerType.current = event.pointerType
        onPointerDown?.(event)
      }}
      onClick={(event) => {
        onClick?.(event)
        const clickPointerType =
          (event.nativeEvent as PointerEvent).pointerType ||
          (event.detail > 0 ? pointerType.current : null)
        pointerType.current = null
        if (
          keepOpenOnTouch &&
          !event.defaultPrevented &&
          clickPointerType === "touch"
        ) {
          toggleTouchOpen?.(event.nativeEvent)
        }
      }}
    />
  )
}

function TooltipContent({
  className,
  sideOffset = 0,
  children,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.TooltipContent>) {
  return (
    <TooltipPrimitive.TooltipContent
      data-slot="tooltip-content"
      sideOffset={sideOffset}
      className={cn(
        "overflow-hidden rounded-xl p-3 text-xs animate-in fade-in-0 zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 data-[side=bottom]:slide-in-from-top-2 data-[side=top]:slide-in-from-bottom-2",
        "drop-shadow-sm",
        "bg-flathub-white dark:bg-flathub-granite-gray dark:text-flathub-gainsborow text-flathub-arsenic",
        "font-semibold",
        className,
      )}
      {...props}
    >
      {children as React.ReactNode}
      <TooltipPrimitive.TooltipArrow className="bg-flathub-white dark:bg-flathub-granite-gray size-2.5 rotate-45 rounded-[2px] data-[side=top]:translate-y-1/2 data-[side=bottom]:-translate-y-1/2 data-[side=left]:translate-x-1/2 data-[side=right]:-translate-x-1/2" />
    </TooltipPrimitive.TooltipContent>
  )
}

export { Tooltip, TooltipTrigger, TooltipContent }

import {
  Collapsible,
  CollapsibleTrigger,
  CollapsiblePanel,
} from "@ui-sdk/react/collapsible"
import { FunctionComponent, ReactElement, ReactNode } from "react"
import { ChevronDownIcon } from "@heroicons/react/24/outline"

export const FlathubDisclosure: FunctionComponent<{
  buttonItems: ReactNode
  children: ReactElement | ReactElement[]
}> = ({ buttonItems, children }): ReactElement => {
  return (
    <Collapsible className="min-w-0 rounded-xl bg-flathub-gainsborow/40 dark:bg-flathub-gainsborow/10">
      <h3>
        <CollapsibleTrigger className="group flex min-h-12 w-full items-center justify-between gap-4 rounded-xl px-4 py-3 text-start text-base font-semibold hover:bg-foreground/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          {buttonItems}
          <ChevronDownIcon
            aria-hidden
            className="size-4 shrink-0 text-muted-foreground group-data-open:rotate-180"
          />
        </CollapsibleTrigger>
      </h3>
      <CollapsiblePanel className="flex flex-col gap-3 px-4 pb-4 wrap-anywhere motion-safe:transition-opacity motion-safe:duration-100 data-starting-style:opacity-0">
        {children}
      </CollapsiblePanel>
    </Collapsible>
  )
}

import {
  Disclosure,
  DisclosureButton,
  DisclosurePanel,
  Transition,
} from "@headlessui/react"
import { FunctionComponent, ReactElement, ReactNode } from "react"
import { ChevronDownIcon } from "@heroicons/react/24/outline"

export const FlathubDisclosure: FunctionComponent<{
  buttonItems: ReactNode
  children: ReactElement | ReactElement[]
}> = ({ buttonItems, children }): ReactElement => {
  return (
    <Disclosure
      as="div"
      className="min-w-0 rounded-xl bg-flathub-gainsborow/40 dark:bg-flathub-gainsborow/10"
    >
      <h3>
        <DisclosureButton className="group flex min-h-12 w-full items-center justify-between gap-4 rounded-xl px-4 py-3 text-start text-base font-semibold hover:bg-foreground/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          {buttonItems}
          <ChevronDownIcon
            aria-hidden
            className="size-4 shrink-0 text-muted-foreground group-data-open:rotate-180"
          />
        </DisclosureButton>
      </h3>
      <Transition
        enter="motion-safe:transition-opacity motion-safe:duration-100"
        enterFrom="opacity-0"
        enterTo="opacity-100"
      >
        <DisclosurePanel className="space-y-3 px-4 pb-4 [overflow-wrap:anywhere]">
          {children}
        </DisclosurePanel>
      </Transition>
    </Disclosure>
  )
}

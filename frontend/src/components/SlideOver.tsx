import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
} from "@ui-sdk/react/dialog"
import { XMarkIcon } from "@heroicons/react/20/solid"
import clsx from "clsx"
import { useTranslations } from "next-intl"

export default function SlideOver({ shown, onClose, title, children }) {
  const t = useTranslations()

  return (
    <Dialog
      open={shown}
      onOpenChange={(open) => {
        if (!open) {
          onClose()
        }
      }}
    >
      <DialogContent className="fixed inset-y-0 start-auto end-0 m-0 h-dvh max-h-none w-[calc(100%-2.5rem)] max-w-2xl overflow-visible border-0 bg-transparent p-0 text-inherit backdrop:bg-transparent motion-safe:transition-transform motion-safe:duration-500 ease-in-out sm:motion-safe:duration-700 data-starting-style:translate-x-full data-ending-style:translate-x-full rtl:data-starting-style:-translate-x-full rtl:data-ending-style:-translate-x-full">
        <div className="relative flex h-full flex-col overflow-y-scroll bg-flathub-lotion dark:bg-flathub-dark-gunmetal py-6 shadow-xl">
          <div className="px-4 sm:px-6">
            <div className="flex items-start justify-between">
              <DialogTitle className="text-base font-semibold leading-6">
                {title}
              </DialogTitle>
              <div className="absolute end-0 top-0 pe-4 pt-6 block">
                <DialogClose
                  type="button"
                  className={clsx(
                    "size-7 flex justify-center items-center",
                    "transition",
                    "rounded-full",
                    "bg-flathub-gainsborow hover:bg-flathub-gray-x11",
                    "focus:outline-hidden focus:ring-2 focus:ring-flathub-celestial-blue",
                    "dark:hover:bg-flathub-sonic-silver dark:bg-flathub-granite-gray",
                  )}
                >
                  <span className="sr-only">{t("close")}</span>
                  <XMarkIcon className="size-5" aria-hidden="true" />
                </DialogClose>
              </div>
            </div>
          </div>
          <div className="relative mt-6 flex-1 px-4 sm:px-6">{children}</div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

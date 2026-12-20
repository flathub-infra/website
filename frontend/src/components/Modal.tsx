import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogViewport,
} from "@ui-sdk/react/dialog"
import { FunctionComponent } from "react"
import { useTranslations } from "next-intl"
import { XMarkIcon } from "@heroicons/react/20/solid"
import clsx from "clsx"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

interface Props {
  shown: boolean
  title: React.ReactNode
  centerTitle?: boolean
  description?: string
  onClose: () => void
  dismissible?: boolean
  children?: React.ReactNode
  aboveTitle?: React.ReactNode
  cancelButton?: {
    label?: string
    onClick: () => void
    disabled?: boolean
  }
  submitButton?: {
    label?: string
    onClick: () => void
    disabled?: boolean
    variant?: "default" | "secondary" | "destructive"
  }
  className?: string
  size?: "sm" | "md" | "lg" | "xl"
}

const Modal: FunctionComponent<Props> = ({
  shown,
  title,
  centerTitle,
  description,
  onClose,
  dismissible = true,
  children,
  aboveTitle,
  cancelButton,
  submitButton,
  className,
  size = "md",
}) => {
  const t = useTranslations()

  const sizeClass = {
    sm: "sm:max-w-md",
    md: "sm:max-w-xl",
    lg: "sm:max-w-3xl",
    xl: "sm:max-w-5xl",
  }[size]

  return (
    <Dialog
      open={shown}
      onOpenChange={(open) => {
        if (!open && dismissible) {
          onClose()
        }
      }}
    >
      <DialogViewport className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto border-0 bg-transparent p-0 text-inherit backdrop:bg-flathub-sonic-silver/75">
        <div className="flex min-h-full items-end justify-center p-4 sm:items-center sm:p-0">
          <DialogContent
            initialFocus="[data-slot=dialog-close]"
            className={cn(
              "relative w-full overflow-hidden rounded-2xl border border-flathub-gainsborow/40 dark:border-flathub-dark-gunmetal/70 bg-white/90 dark:bg-flathub-dark-gunmetal/95 px-6 pb-6 pt-7 text-start shadow-2xl sm:my-10 sm:p-8 backdrop-blur-xl motion-safe:transition motion-safe:duration-300 ease-out data-starting-style:translate-y-4 data-starting-style:opacity-0 sm:data-starting-style:translate-y-0 sm:data-starting-style:scale-95 data-ending-style:translate-y-4 data-ending-style:opacity-0 sm:data-ending-style:translate-y-0 sm:data-ending-style:scale-95 data-ending-style:duration-200 data-ending-style:ease-in",
              sizeClass,
              className,
            )}
          >
            <div className="absolute end-0 top-0 pe-6 pt-6">
              <DialogClose
                type="button"
                disabled={!dismissible}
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

            {aboveTitle}

            <DialogTitle
              className={clsx(
                centerTitle && "text-center ps-8",
                "text-lg font-semibold pb-5 pe-8",
              )}
            >
              {title}
            </DialogTitle>
            {description && (
              <DialogDescription className="m-0 pb-4">
                {description}
              </DialogDescription>
            )}

            {children}

            {(submitButton || cancelButton) && (
              <div className="mt-5 flex flex-col-reverse gap-3 sm:mt-4 sm:flex-row-reverse">
                {submitButton && (
                  <Button
                    size="lg"
                    className="w-full px-3 py-2 sm:w-auto"
                    onClick={submitButton.onClick}
                    variant={submitButton.variant ?? "default"}
                    aria-label={submitButton.label ?? t("submit")}
                    disabled={submitButton.disabled}
                  >
                    {submitButton.label ?? t("submit")}
                  </Button>
                )}
                {cancelButton && (
                  <Button
                    size="lg"
                    className="w-full px-3 py-2 sm:w-auto"
                    onClick={cancelButton.onClick}
                    variant="secondary"
                    aria-label={cancelButton.label ?? t("cancel")}
                    disabled={!dismissible || cancelButton.disabled}
                  >
                    {cancelButton.label ?? t("cancel")}
                  </Button>
                )}
              </div>
            )}
          </DialogContent>
        </div>
      </DialogViewport>
    </Dialog>
  )
}

export default Modal

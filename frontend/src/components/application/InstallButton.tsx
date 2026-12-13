import { Popover, PopoverTrigger, PopoverContent } from "@ui-sdk/react/popover"
import { ChevronDownIcon } from "@heroicons/react/20/solid"
import { clsx } from "clsx"
import { Link, useRouter } from "src/i18n/navigation"
import { useMatomo } from "@mitresthen/matomo-tracker-react"
import CodeCopy from "./CodeCopy"
import { useTranslations } from "next-intl"

const installPanelClassName =
  "origin-(--transform-origin) motion-safe:transition motion-safe:duration-100 ease-out data-starting-style:opacity-0 data-starting-style:scale-95 data-ending-style:opacity-0 data-ending-style:scale-95 data-ending-style:duration-75 data-ending-style:ease-in backdrop:bg-black/30 w-[min(450px,calc(100vw-2rem))] max-h-(--available-height) overflow-y-auto rounded-[1.375rem] bg-flathub-white px-4 pb-4 shadow-md dark:bg-flathub-arsenic"

export default function InstallButton({
  appId,
  type = "normal",
}: {
  appId: string
  type?: "normal" | "addon"
}) {
  const t = useTranslations()

  const { trackEvent } = useMatomo()
  const { push } = useRouter()

  const installClicked = (e) => {
    e.preventDefault()
    trackEvent({ category: "App", action: "Install", name: appId })
    push(`/apps/${appId}/install`)
  }

  const flatpakInstallCopied = () => {
    trackEvent({
      category: "App",
      action: "InstallCmdCopied",
      name: appId ?? "unknown",
    })
  }

  const flatpakRunCopied = () => {
    trackEvent({
      category: "App",
      action: "RunCmdCopied",
      name: appId ?? "unknown",
    })
  }

  if (type === "addon") {
    return (
      <div className="inline-flex justify-end">
        <Popover modal>
          <PopoverTrigger
            className={clsx(
              "transition-colors hover:bg-flathub-celestial-blue-dark/90",
              "bg-flathub-celestial-blue-dark text-flathub-lotion",
              "flex h-11 items-center justify-center overflow-hidden text-ellipsis whitespace-nowrap rounded-full px-5 py-2 text-center font-bold no-underline duration-500 hover:cursor-pointer shadow-xs",
              "w-full",
            )}
          >
            {t("install")}
          </PopoverTrigger>
          <PopoverContent
            initialFocus="none"
            align="end"
            sideOffset={8}
            collisionPadding={16}
            aria-label={t("addon-install-info")}
            className={installPanelClassName}
          >
            <h3 className="my-4 text-xl font-semibold">
              {t("addon-install-info")}
            </h3>
            <p>{t("addon-install-info-text")}</p>
            <h3 className="my-4 text-xl font-semibold">
              {t("manual-install")}
            </h3>
            <p>
              {t.rich("manual-install-instructions", {
                distroguide: (chunks) => (
                  <Link href="/setup/" className="no-underline hover:underline">
                    {chunks}
                  </Link>
                ),
              })}
            </p>
            <CodeCopy
              text={`flatpak install flathub ${appId}`}
              nested
              onCopy={flatpakInstallCopied}
            />
          </PopoverContent>
        </Popover>
      </div>
    )
  }

  return (
    <div className="inline-flex min-w-40 max-w-full flex-1 self-stretch rounded-lg sm:w-auto sm:flex-none">
      <Link
        rel="nofollow"
        href={`/apps/${appId}/install`}
        onClick={installClicked}
        className={clsx(
          "transition-[filter] hover:brightness-90",
          "bg-flathub-celestial-blue-dark text-flathub-white",
          "flex min-h-11 min-w-0 flex-1 items-center justify-center rounded-s-full px-5 py-2 text-center font-bold no-underline wrap-anywhere shadow-xs",
          "focus-visible:relative focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-flathub-celestial-blue",
        )}
      >
        {t("install")}
      </Link>
      <Popover modal>
        <PopoverTrigger
          className={clsx(
            "transition-[filter] hover:brightness-90",
            "bg-flathub-celestial-blue-dark text-flathub-white",
            "ms-px flex h-full min-h-11 min-w-11 items-center justify-center rounded-e-full px-3 py-2 shadow-xs focus-visible:relative focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-flathub-celestial-blue",
          )}
        >
          <span className="sr-only">{t("manual-install")}</span>
          <ChevronDownIcon className="size-5" aria-hidden="true" />
        </PopoverTrigger>
        <PopoverContent
          initialFocus="none"
          align="end"
          sideOffset={8}
          collisionPadding={16}
          aria-label={t("manual-install")}
          className={installPanelClassName}
        >
          <h3 className="my-4 text-xl font-semibold">{t("manual-install")}</h3>
          <p>
            {t.rich("manual-install-instructions", {
              distroguide: (chunks) => (
                <Link href="/setup/" className="no-underline hover:underline">
                  {chunks}
                </Link>
              ),
            })}
          </p>
          <CodeCopy
            text={`flatpak install flathub ${appId}`}
            nested
            onCopy={flatpakInstallCopied}
          />
          <h3 className="my-4 text-xl font-semibold">{t("run")}</h3>
          <CodeCopy
            text={`flatpak run ${appId}`}
            nested
            onCopy={flatpakRunCopied}
          />
        </PopoverContent>
      </Popover>
    </div>
  )
}

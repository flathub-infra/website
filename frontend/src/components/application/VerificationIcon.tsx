import { FunctionComponent } from "react"
import React from "react"

import { CheckBadgeIcon } from "@heroicons/react/20/solid"
import { verificationProviderToHumanReadable } from "src/verificationProvider"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { useTranslations } from "next-intl"
import { GetVerificationStatusVerificationAppIdStatusGet200 } from "src/codegen"

interface Props {
  interactive?: boolean
  appId: string
  verificationStatus: GetVerificationStatusVerificationAppIdStatusGet200
}

const VerificationIcon: FunctionComponent<Props> = ({
  interactive = true,
  appId,
  verificationStatus,
}) => {
  const t = useTranslations()

  if (verificationStatus?.verified == true) {
    if (!interactive) {
      return (
        <CheckBadgeIcon
          role="img"
          aria-label={t("app-is-verified")}
          className="size-5 shrink-0 text-flathub-celestial-blue"
        />
      )
    }

    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild keepOpenOnTouch>
            <button
              type="button"
              aria-label={t("app-is-verified")}
              className="inline-flex size-6 shrink-0 items-center justify-center align-middle"
            >
              <CheckBadgeIcon
                className="size-5 text-flathub-celestial-blue"
                aria-label={t("app-is-verified")}
              />
            </button>
          </TooltipTrigger>

          <TooltipContent side="bottom" className="max-w-xs">
            {verificationStatus.method === "manual"
              ? t.rich("verified-manually-tooltip", {
                  appid: (chunks) => <b>{appId}</b>,
                })
              : verificationStatus.method === "website"
                ? t.rich("verified-website-tooltip", {
                    appid: (chunks) => <b>{appId}</b>,
                    website: (chunks) => <b>{verificationStatus.website}</b>,
                  })
                : verificationStatus.method === "dns"
                  ? t.rich("verified-dns-tooltip", {
                      appid: (chunks) => <b>{appId}</b>,
                      domain: (chunks) => <b>{verificationStatus.website}</b>,
                    })
                  : verificationStatus.method === "login_provider"
                    ? t.rich("verified-login-provider-tooltip", {
                        appid: (chunks) => <b>{appId}</b>,
                        loginname: (chunks) => (
                          <b>{verificationStatus.login_name}</b>
                        ),
                        loginprovider: (chunks) => (
                          <b>
                            {verificationProviderToHumanReadable(
                              verificationStatus.login_provider,
                            )}
                          </b>
                        ),
                      })
                    : t("verified")}
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    )
  } else {
    return null
  }
}
export default VerificationIcon

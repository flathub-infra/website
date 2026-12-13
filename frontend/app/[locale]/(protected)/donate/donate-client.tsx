"use client"

import { pageContent } from "src/components/page-styles"
import { useTranslations } from "next-intl"
import { appCardBase } from "@/components/ui/card"
import ClientAuthGuard from "../../../../src/components/login/ClientAuthGuard"
import DonationInput from "../../../../src/components/payment/DonationInput"
import {
  Permission,
  GetUserinfoAuthUserinfoGet200,
} from "../../../../src/codegen"
import clsx from "clsx"
import type { JSX } from "react"

const DonateClient = (): JSX.Element => {
  const t = useTranslations()

  return (
    <div className={pageContent}>
      <ClientAuthGuard
        condition={(info: GetUserinfoAuthUserinfoGet200) =>
          info.permissions.some((a) => a === Permission.moderation) ||
          process.env.NODE_ENV === "development"
        }
      >
        <h1 className="pt-12 text-4xl font-extrabold">
          {t("donate-to", { project: "Flathub" })}
        </h1>
        <div
          className={clsx(
            "grid grid-cols-1 gap-x-8 gap-y-5 lg:mx-0 lg:max-w-none lg:grid-cols-3",
          )}
        >
          <div
            className={`${appCardBase} col-span-1 lg:col-span-2 mx-0 mt-5 p-5`}
          >
            <div className="prose dark:prose-invert">
              <p>{t("donation-welcome")}</p>
              <h2>{t("donation-use-heading")}</h2>
              <p>{t("donation-hosting")}</p>
              <p>{t("donation-development")}</p>
            </div>
          </div>
          <DonationInput org="org.flathub.Flathub" />
        </div>
      </ClientAuthGuard>
    </div>
  )
}

export default DonateClient

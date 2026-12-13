"use client"

import { pageContent } from "src/components/page-styles"
import { useTranslations } from "next-intl"
import LoginGuard from "../../../../src/components/login/LoginGuard"
import { Button } from "@/components/ui/button"
import type { JSX } from "react"
import { Link } from "src/i18n/navigation"

const NewAppClient = (): JSX.Element => {
  const t = useTranslations()

  return (
    <div className={pageContent}>
      <LoginGuard>
        <h1 className="mb-8 mt-8 text-4xl font-extrabold">{t("new-app")}</h1>

        <h2 className="mb-6 mt-12 text-2xl font-bold">
          {t("community-repository")}
        </h2>
        <p>{t("community-repository-description")}</p>
        <Button
          render={
            <a
              href="https://docs.flathub.org/docs/for-app-authors/submission#how-to-submit-an-app"
              rel="noreferrer"
              target="_blank"
            >
              {t("new-community-repository")}
            </a>
          }
          className="w-full"
          size="xl"
        />

        <h2 className="mb-6 mt-12 text-2xl font-bold">{t("direct-upload")}</h2>
        <p>{t("direct-upload-description")}</p>
        <Button
          render={<Link href="/apps/new/register" />}
          className="w-full"
          size="xl"
        >
          {t("new-direct-upload")}
        </Button>
      </LoginGuard>
    </div>
  )
}

export default NewAppClient

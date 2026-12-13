"use client"

import { narrowPageContent } from "src/components/page-styles"
import { Button } from "@/components/ui/button"
import type { JSX } from "react"
import { useTranslations } from "next-intl"
import { Link } from "src/i18n/navigation"

const FeedsClient = (): JSX.Element => {
  const t = useTranslations()

  return (
    <div className={`${narrowPageContent} mt-12`}>
      <h1 className="mb-8 text-4xl font-extrabold">{t("rss-feeds")}</h1>
      <p>{t("rss-feeds-description")}</p>
      <h2 className="my-4 text-xl font-semibold">{t("new-apps")}</h2>
      <div className="flex flex-col pb-4">
        <p>{t("new-description")}</p>
        <Button
          className="w-52"
          render={
            <a href={`${process.env.NEXT_PUBLIC_API_BASE_URI}/feed/new`}>
              {t("subscribe")}
            </a>
          }
          size="xl"
        />
      </div>
      <h2 className="my-4 text-xl font-semibold">{t("updated-apps")}</h2>
      <div className="flex flex-col pb-4">
        <p>{t("updated-description")}</p>
        <Button
          className="w-52"
          render={
            <a
              href={`${process.env.NEXT_PUBLIC_API_BASE_URI}/feed/recently-updated`}
            >
              {t("subscribe")}
            </a>
          }
          size="xl"
        />
      </div>

      <h6 className="mt-2 text-xs font-normal">
        {t.rich("rss-apps", {
          link: (chunk) => (
            <Link
              className="no-underline hover:underline"
              href="/apps/search?q=rss"
            >
              {chunk}
            </Link>
          ),
        })}
      </h6>
    </div>
  )
}

export default FeedsClient

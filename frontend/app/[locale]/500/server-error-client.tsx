"use client"

import { narrowPageContent } from "src/components/page-styles"
import { useTranslations } from "next-intl"

export default function ServerErrorClient() {
  const t = useTranslations()

  return (
    <div className={`${narrowPageContent} mt-12`}>
      <h1 className="mb-8 text-4xl font-extrabold">{t("whoops")}</h1>
      <p>{t("an-error-occurred-server", { errorCode: "500" })}</p>
      <p>
        {t.rich("retry-or-go-home", {
          link: (chunk) => (
            // oxlint-disable-next-line nextjs/no-html-link-for-pages -- Reload after a server error.
            <a className="no-underline hover:underline" href=".">
              {chunk}
            </a>
          ),
        })}
      </p>
    </div>
  )
}

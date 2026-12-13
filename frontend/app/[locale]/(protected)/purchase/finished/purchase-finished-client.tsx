"use client"

import { pageContent } from "src/components/page-styles"
import { useTranslations } from "next-intl"

export default function PurchaseFinishedClient() {
  const t = useTranslations()

  return (
    <div className={pageContent}>
      <h1 className="my-8 text-4xl font-extrabold">
        {t("thank-you-for-your-purchase")}
      </h1>
      {t("safe-to-close-page")}
    </div>
  )
}

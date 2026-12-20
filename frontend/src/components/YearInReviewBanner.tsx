"use client"

import { useTranslations } from "next-intl"
import { useState } from "react"
import { Link } from "src/i18n/navigation"
import { ArrowRight, Sparkles } from "lucide-react"

export function YearInReviewBanner() {
  const t = useTranslations()

  const [now] = useState(() => new Date())
  const currentMonth = now.getUTCMonth()
  const currentDay = now.getUTCDate()
  const currentYear = now.getUTCFullYear()

  const isLateDecember = currentMonth === 11 && currentDay >= 15
  const isEarlyJanuary = currentMonth === 0 && currentDay <= 15

  if (!isLateDecember && !isEarlyJanuary) {
    return null
  }

  const reviewYear = isLateDecember ? currentYear : currentYear - 1

  return (
    <Link
      href={`/year-in-review/${reviewYear}`}
      className="isolate flex items-center gap-3 overflow-hidden rounded-xl bg-linear-to-r from-[#4158D0] via-[#C850C0] to-[#FFCC70] px-4 py-3 text-white transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring sm:px-5 rtl:bg-linear-to-l"
    >
      <Sparkles className="size-5 shrink-0" />
      <div className="relative flex flex-wrap items-baseline gap-x-3 gap-y-1 before:absolute before:-inset-y-4 before:start-0 before:-end-12 before:-z-10 before:bg-linear-to-r before:from-transparent before:via-[#490046]/60 before:via-[calc(100%-3rem)] before:to-transparent rtl:before:bg-linear-to-l">
        <h2 className="text-base font-bold">
          {t("year-in-review-banner.title", { year: reviewYear })}
        </h2>
        <div className="hidden text-sm sm:block">
          {t("year-in-review-banner.description")}
        </div>
      </div>
      <ArrowRight className="ms-auto size-5 shrink-0 text-flathub-dark-gunmetal rtl:rotate-180" />
    </Link>
  )
}

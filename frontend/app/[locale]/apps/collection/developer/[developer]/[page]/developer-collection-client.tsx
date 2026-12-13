"use client"

import { pageContent } from "src/components/page-styles"
import { useTranslations } from "next-intl"
import ApplicationCollectionSuspense from "../../../../../../../src/components/application/ApplicationCollectionSuspense"
import type { AppstreamListItem } from "src/types/Appstream"

interface Props {
  applications: AppstreamListItem[]
  page: number
  totalPages: number
  totalHits: number
  developer: string
}

export default function DeveloperCollectionClient({
  applications,
  page,
  totalPages,
  totalHits,
  developer,
}: Props) {
  const t = useTranslations()

  return (
    <div className={`${pageContent} mt-12`}>
      <ApplicationCollectionSuspense
        title={t("apps-by-developer", { developer })}
        applications={applications}
        page={page}
        totalPages={totalPages}
        totalHits={totalHits}
      />
    </div>
  )
}

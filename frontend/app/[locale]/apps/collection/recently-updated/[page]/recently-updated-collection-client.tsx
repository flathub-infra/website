"use client"

import { pageContent } from "src/components/page-styles"
import { useTranslations } from "next-intl"
import ApplicationCollectionSuspense from "../../../../../../src/components/application/ApplicationCollectionSuspense"
import type { AppstreamListItem } from "src/types/Appstream"

interface Props {
  applications: AppstreamListItem[]
  page: number
  totalPages: number
}

export default function RecentlyUpdatedCollectionClient({
  applications,
  page,
  totalPages,
}: Props) {
  const t = useTranslations()

  return (
    <div className={`${pageContent} mt-12`}>
      <ApplicationCollectionSuspense
        title={t("updated-apps")}
        applications={applications}
        page={page}
        totalPages={totalPages}
      />
    </div>
  )
}

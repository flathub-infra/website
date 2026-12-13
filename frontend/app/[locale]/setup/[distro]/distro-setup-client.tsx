"use client"

import { pageContent } from "src/components/page-styles"
import { useTranslations } from "next-intl"
import Breadcrumbs from "../../../../src/components/Breadcrumbs"
import { DistroSetup } from "../../../../src/distro-setup"
import { distroMap } from "../../../../src/components/setup/Distros"
import React from "react"
import { LayoutGroup } from "framer-motion"

interface Props {
  distroData: DistroSetup
  locale: string
}

export default function DistroSetupClient({ distroData, locale }: Props) {
  const t = useTranslations()

  const translatedDistroName = t(distroData.translatedNameKey)

  const pages = [
    {
      name: t("setup-flathub"),
      href: "/setup",
      current: false,
    },
    {
      name: translatedDistroName,
      href: `/setup/${encodeURIComponent(distroData.slug ?? distroData.name)}`,
      current: true,
    },
  ]

  return (
    <LayoutGroup>
      <div className={`${pageContent} space-y-10 pt-4`}>
        <div className="mx-auto max-w-2xl">
          <Breadcrumbs pages={pages} />
        </div>

        <div className="prose mx-auto dark:prose-invert prose-pre:rounded-xl">
          <div key={distroData.name} className="space-y-4">
            {distroMap(locale).get(distroData.name.replaceAll("/", ""))}
          </div>
        </div>
      </div>
    </LayoutGroup>
  )
}

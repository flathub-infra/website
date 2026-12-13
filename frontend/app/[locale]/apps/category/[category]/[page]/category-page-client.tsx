"use client"

import { pageContent } from "src/components/page-styles"
import { useTranslations } from "next-intl"
import Breadcrumbs from "../../../../../../src/components/Breadcrumbs"
import ApplicationCollectionSuspense from "../../../../../../src/components/application/ApplicationCollectionSuspense"
import {
  categoryToName,
  getSubcategory,
  tryParseSubCategory,
} from "../../../../../../src/types/Category"
import Tile from "../../../../../../src/components/Tile"
import type { JSX } from "react"
import type { AppstreamListItem } from "src/types/Appstream"
import type { MainCategory } from "../../../../../../src/codegen"

interface CategoryPageClientProps {
  applications: AppstreamListItem[]
  page: number
  totalPages: number
  totalHits: number
  locale: string
  category: MainCategory
}

const CategoryPageClient = ({
  applications,
  page,
  totalPages,
  totalHits,
  locale,
  category,
}: CategoryPageClientProps): JSX.Element => {
  const t = useTranslations()
  const title = categoryToName(category, t)

  const pages = [
    {
      name: title,
      href: `/apps/category/${category}`,
      current: true,
    },
  ]

  const subcategories = getSubcategory(category)

  return (
    <div className={`${pageContent} space-y-12 pt-4`}>
      <Breadcrumbs pages={pages} />

      {subcategories && (
        <div>
          <div className="flex flex-wrap gap-2">
            {getSubcategory(category).map((subcategory) => (
              <Tile
                key={subcategory}
                href={`/apps/category/${category}/subcategories/${subcategory}`}
              >
                {tryParseSubCategory(subcategory, t)}
              </Tile>
            ))}
          </div>
        </div>
      )}

      <ApplicationCollectionSuspense
        title={title}
        applications={applications}
        page={page}
        totalPages={totalPages}
        totalHits={totalHits}
      />
    </div>
  )
}

export default CategoryPageClient

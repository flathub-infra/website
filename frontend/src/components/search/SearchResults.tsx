import { AxiosResponse } from "axios"
import { ApplicationCard } from "../application/ApplicationCard"
import {
  ApplicationCardSkeletons,
  ApplicationGrid,
} from "../application/ApplicationGrid"
import { FunctionComponent } from "react"
import { mapAppsIndexToAppstreamListItem } from "src/meilisearch"
import { UseMutationResult } from "@tanstack/react-query"
import { MeilisearchResponseAppsIndex, AppsIndex } from "src/codegen"
import { Button } from "@/components/ui/button"
import InlineError from "../InlineError"
import { useTranslations } from "next-intl"

interface Props {
  results: UseMutationResult<
    AxiosResponse<MeilisearchResponseAppsIndex, any>,
    unknown
  >
  allHits: AppsIndex[]
  hasNextPage: boolean
  isLoadingMore: boolean
  isInitialLoading: boolean
  fetchNextPage: () => void
  recommendations: AppsIndex[]
}

function SearchResultCards({ apps }: { apps: AppsIndex[] }) {
  return apps.map((app, index) => (
    <ApplicationCard
      key={app.app_id}
      application={mapAppsIndexToAppstreamListItem(app)}
      priority={index < 6}
    />
  ))
}

export const SearchResults: FunctionComponent<Props> = ({
  results,
  allHits,
  hasNextPage,
  isLoadingMore,
  isInitialLoading,
  fetchNextPage,
  recommendations,
}) => {
  const t = useTranslations()

  return (
    <>
      <ApplicationGrid layout="search">
        {isInitialLoading || (results.isPending && allHits.length === 0) ? (
          <ApplicationCardSkeletons count={21} />
        ) : (
          <SearchResultCards apps={allHits} />
        )}
        {isLoadingMore && <ApplicationCardSkeletons count={6} />}
      </ApplicationGrid>

      {recommendations.length > 0 && (
        <ApplicationGrid layout="search" className="mt-8">
          <SearchResultCards apps={recommendations} />
        </ApplicationGrid>
      )}

      {/* Load More Button */}
      {hasNextPage && (
        <div className="mt-8 mb-4 flex flex-col items-center">
          <InlineError
            shown={results.isError}
            error={t("network-error-try-again")}
          />
          <Button
            onClick={fetchNextPage}
            disabled={isLoadingMore}
            variant="secondary"
            size="lg"
            className="min-w-32"
          >
            {isLoadingMore
              ? t("loading")
              : results.isError
                ? t("try-again")
                : t("show-more")}
          </Button>
        </div>
      )}
    </>
  )
}

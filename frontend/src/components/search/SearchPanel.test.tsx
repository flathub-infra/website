import type { ComponentProps } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { expect, test, vi } from "vitest"
import { SearchPanel } from "./SearchPanel"

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }))
vi.mock("./SearchFilters", () => ({ SearchFilters: () => null }))
vi.mock("../application/ApplicationCard", () => ({
  ApplicationCardSkeleton: () => <div>Loading card</div>,
}))

function renderFailedSearch(
  searchMetadata: ComponentProps<typeof SearchPanel>["searchMetadata"],
) {
  return renderToStaticMarkup(
    <SearchPanel
      query="music"
      searchResult={
        { isError: true } as ComponentProps<typeof SearchPanel>["searchResult"]
      }
      searchMetadata={searchMetadata}
      isInitialLoading={!searchMetadata}
      isLoadingMore={false}
      hasNextPage={!!searchMetadata}
      allHits={[]}
      recommendations={[]}
      isRecommendationsLoading={false}
      selectedFilters={[]}
      setSelectedFilters={vi.fn()}
      clearFilters={vi.fn()}
      retrySearch={vi.fn()}
      fetchNextPage={vi.fn()}
    />,
  )
}

test("a failed initial search shows a retry without a result count or loading cards", () => {
  const markup = renderFailedSearch(null)
  expect(markup).toContain("network-error-try-again")
  expect(markup).toContain(">try-again<")
  expect(markup).not.toContain("number-of-results")
  expect(markup).not.toContain("Loading card")
})

test("a failed next page keeps the count and offers one retry", () => {
  const markup = renderFailedSearch({
    query: "music",
    processingTimeMs: 1,
    hitsPerPage: 21,
    page: 2,
    totalPages: 4,
    totalHits: 80,
  })

  expect(markup).toContain("number-of-results")
  expect(markup).toContain(">try-again<")
  expect(markup).not.toContain("show-more")
})

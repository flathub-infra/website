import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import axios from "axios"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, expect, it, vi } from "vitest"
import { getGetFavoriteRecommendationsFavoritesAppIdRecommendationsGetQueryKey } from "src/codegen/favorite-recommendations/favorite-recommendations"
import ApplicationSection from "./ApplicationSection"
import FavoriteRecommendations from "./FavoriteRecommendations"
import messages from "../../../public/locales/en/common.json"

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: keyof typeof messages) => messages[key],
}))
vi.mock("src/i18n/navigation", () => ({ Link: "a" }))
vi.mock("./ApplicationCard", () => ({
  ApplicationCard: ({ application }: { application: { id: string } }) => (
    <span>{application.id}</span>
  ),
}))
afterEach(() => vi.restoreAllMocks())

function setup(apps: { id: string }[]) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: 3, retryDelay: 0 } },
  })
  const appId = "org.example.App"
  const queryKey =
    getGetFavoriteRecommendationsFavoritesAppIdRecommendationsGetQueryKey(
      appId,
      { locale: "en" },
    )
  client.setQueryData(queryKey, { data: apps })
  const render = () =>
    renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <FavoriteRecommendations appId={appId} />
      </QueryClientProvider>,
    )
  return { render, refetch: () => client.refetchQueries({ queryKey }) }
}

it("uses the same titled app grid as other apps by the developer", () => {
  const apps = [
    { id: "org.example.Other", name: "Other", summary: "", icon: "" },
  ]
  const title = "You might also like"
  expect(setup(apps).render()).toBe(
    renderToStaticMarkup(
      <ApplicationSection type="withTitle" title={title} applications={apps} />,
    ),
  )
})

it("hides the section for a successful empty result", () => {
  expect(setup([]).render()).toBe("")
})

it.each([401, 403, 500])(
  "hides cached recommendations on the first %i response",
  async (status) => {
    const { render, refetch } = setup([{ id: "org.example.Other" }])
    expect(render()).toContain("org.example.Other")
    const request = vi
      .spyOn(axios, "get")
      .mockRejectedValue({ response: { status } })
    await refetch()
    expect(request).toHaveBeenCalledTimes(1)
    expect(render()).toBe("")
  },
)

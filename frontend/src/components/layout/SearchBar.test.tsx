// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { expect, test, vi } from "vitest"
import SearchBar from "./SearchBar"

const { search, trackSiteSearch } = vi.hoisted(() => ({
  search: vi.fn(),
  trackSiteSearch: vi.fn(),
}))
vi.mock("@meilisearch/instant-meilisearch", () => ({
  instantMeiliSearch: () => ({ searchClient: { search } }),
}))
vi.mock("@mitresthen/matomo-tracker-react", () => ({
  useMatomo: () => ({ trackSiteSearch }),
}))
vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string) => key,
}))
vi.mock("../../i18n/navigation", () => ({ useRouter: () => ({}) }))
vi.mock("../LogoImage", () => ({ default: () => null }))

test("instant search distinguishes a network failure from an empty response", async () => {
  vi.useFakeTimers()
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  vi.stubEnv("NEXT_PUBLIC_MEILISEARCH_URL", "https://example.org")
  const host = document.createElement("div")
  const root = createRoot(host)
  try {
    search.mockRejectedValueOnce(new Error("offline"))
    search.mockResolvedValueOnce({ results: [{ hits: [] }] })
    await act(async () => root.render(<SearchBar />))
    const input = host.querySelector("input")!
    const type = async (value: string) => {
      await act(async () => {
        Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          "value",
        )!.set!.call(input, value)
        input.dispatchEvent(new Event("input", { bubbles: true }))
      })
      await act(async () => {
        await vi.runOnlyPendingTimersAsync()
      })
    }

    await type("music")
    expect(host.textContent).toContain("network-error-try-again")
    expect(host.textContent).not.toContain("no-results-found")
    await type("video")
    expect(host.textContent).toContain("no-results-found")
    expect(host.textContent).not.toContain("network-error-try-again")
  } finally {
    await act(async () => root.unmount())
    vi.useRealTimers()
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  }
})

import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, expect, test, vi } from "vitest"
import { YearInReviewBanner } from "./YearInReviewBanner"

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }))
vi.mock("src/i18n/navigation", () => ({ Link: "a" }))

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

test("shows the review only during the UTC promotion window", () => {
  vi.useFakeTimers()
  // Simulate a visitor whose local date is already tomorrow.
  vi.spyOn(Date.prototype, "getDate").mockImplementation(function (this: Date) {
    return this.getUTCDate() + 1
  })
  const banner = (time: string) => {
    vi.setSystemTime(new Date(time))
    return renderToStaticMarkup(<YearInReviewBanner />)
  }
  const link = 'href="/year-in-review/2026"'
  expect(banner("2026-12-14T23:59:59Z")).toBe("")
  expect(banner("2026-12-15T00:00:00Z")).toContain(link)
  expect(banner("2027-01-15T23:59:59Z")).toContain(link)
  expect(banner("2027-01-16T00:00:00Z")).toBe("")
})

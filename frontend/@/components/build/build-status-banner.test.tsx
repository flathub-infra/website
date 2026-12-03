import { renderToStaticMarkup } from "react-dom/server"
import { expect, it, vi } from "vitest"
import { BuildStatusBanner } from "./build-status-banner"

const getStatus = vi.hoisted(() => vi.fn())
vi.mock("src/codegen-pipeline", () => ({
  useStatusBannerApiApiStatusBannerGet: getStatus,
}))

it("reports a refresh failure after a successful no-banner response", () => {
  getStatus.mockReturnValue({
    data: { data: null },
    isError: true,
    isRefetchError: true,
    isFetching: false,
  })
  const html = renderToStaticMarkup(<BuildStatusBanner />)
  expect(html).toContain("Could not refresh service status.")
  expect(html).not.toContain("Could not load service status.")
  expect(html).toContain("Retry")
})

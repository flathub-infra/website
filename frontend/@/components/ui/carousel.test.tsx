// @vitest-environment jsdom

import { act } from "react"
import { createRoot } from "react-dom/client"
import { expect, it, vi } from "vitest"
import { Carousel } from "./carousel"

const api = vi.hoisted(() => ({
  on: vi.fn(),
  off: vi.fn(),
  canScrollPrev: () => false,
  canScrollNext: () => true,
}))

vi.mock("embla-carousel-react", () => ({
  default: () => [() => {}, api],
}))

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}))

it("removes both Embla subscriptions when the carousel unmounts", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  try {
    const root = createRoot(document.createElement("div"))
    act(() => root.render(<Carousel />))
    act(() => root.unmount())

    expect(api.on.mock.calls.map(([event]) => event)).toEqual([
      "reInit",
      "select",
    ])
    expect(api.off.mock.calls).toEqual(api.on.mock.calls)
  } finally {
    vi.unstubAllGlobals()
  }
})

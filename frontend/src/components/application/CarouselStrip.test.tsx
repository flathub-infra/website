import { renderToStaticMarkup } from "react-dom/server"
import { expect, test, vi } from "vitest"
import { CarouselStrip } from "./CarouselStrip"

vi.mock("../ImgproxyImage", () => ({ Imgproxy: () => null }))
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }))

test("screenshot controls use captions or one-based labels and mark the active slide", () => {
  const sizes = [
    {
      src: "https://example.org/app.png",
      width: "800",
      height: "600",
      scale: "1x",
    },
  ]
  const markup = renderToStaticMarkup(
    <CarouselStrip
      app={{ screenshots: [{ sizes }, { sizes, caption: "Settings" }] }}
    />,
  )

  expect(markup).not.toContain('aria-label="lightbox.screenshot 0"')
  expect(markup).toContain('aria-label="lightbox.screenshot 1"')
  expect(markup).toContain('aria-label="Settings"')
  expect(markup.match(/aria-current="true"/g)).toHaveLength(1)
})

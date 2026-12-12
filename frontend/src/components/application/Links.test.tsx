import { renderToStaticMarkup } from "react-dom/server"
import { NextIntlClientProvider } from "next-intl"
import { expect, it, vi } from "vitest"
import messages from "../../../public/locales/en/common.json"
import Links from "./Links"

vi.mock("@mitresthen/matomo-tracker-react", () => ({
  useMatomo: () => ({ trackEvent: vi.fn() }),
}))

it("keeps repository fallbacks and accepts mail links only for contact", () => {
  const html = renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <Links
        app={{
          id: "org.example.App",
          metadata: {
            "flathub::manifest":
              "https://codeberg.org/example/App/manifest.yml",
          },
          urls: {
            bugtracker: "https://codeberg.org/example/App/issues",
            contact: "mailto:contact@example.org",
            homepage: "mailto:homepage@example.org",
          },
        }}
      />
    </NextIntlClientProvider>,
  )
  expect(html).toContain('href="https://github.com/flathub/org.example.App"')
  expect(html).toContain(
    'href="https://github.com/flathub/org.example.App/issues"',
  )
  expect(html).toContain('href="mailto:contact@example.org"')
  expect(html).toContain(">contact@example.org<")
  expect(html).not.toContain("mailto:homepage@example.org")
})

it("uses metainfo URLs preserved for direct uploads", () => {
  const html = renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <Links
        app={{
          id: "app.ryujinx.Ryujinx",
          metadata: {
            "flathub::direct_upload": true,
            "flathub::manifest":
              "https://codeberg.org/barthalion/app.ryujinx.Ryujinx/src/branch/master/app.ryujinx.Ryujinx.yml",
          },
          urls: {
            bugtracker:
              "https://codeberg.org/barthalion/app.ryujinx.Ryujinx/issues",
          },
        }}
      />
    </NextIntlClientProvider>,
  )

  expect(html).toContain(
    'href="https://codeberg.org/barthalion/app.ryujinx.Ryujinx/issues"',
  )
  expect(html).not.toContain(
    'href="https://github.com/flathub/app.ryujinx.Ryujinx/issues"',
  )
  expect(html).toContain(
    'href="https://codeberg.org/barthalion/app.ryujinx.Ryujinx/src/branch/master/app.ryujinx.Ryujinx.yml"',
  )
})

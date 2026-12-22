import { NextIntlClientProvider } from "next-intl"
import { renderToStaticMarkup } from "react-dom/server"
import { expect, test } from "vitest"
import LogoImage from "./LogoImage"

test.each(["", "https://example.com/icon.png"])(
  "uses the generic app icon when the icon URL is %j",
  (iconUrl) => {
    const html = renderToStaticMarkup(
      <NextIntlClientProvider
        locale="en"
        messages={{ "app-logo": "{app_name} logo" }}
        timeZone="UTC"
      >
        <LogoImage iconUrl={iconUrl} appName="Kodi" size={64} />
      </NextIntlClientProvider>,
    )

    expect(html).toContain("app-icon-placeholder.svg")
  },
)

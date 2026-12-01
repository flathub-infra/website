import { NextIntlClientProvider } from "next-intl"
import { renderToStaticMarkup } from "react-dom/server"
import { expect, it, vi } from "vitest"
import { ScheduledAppSelectionSection } from "./ScheduledAppSelectionSection"

vi.mock("./ApplicationCard", () => ({ ApplicationCard: () => null }))
vi.mock("src/i18n/navigation", () => ({ Link: "a" }))

it.each([{ header: "Travel" }, { description: "Apps for travel" }])(
  "warns the editor when incomplete theme copy hides the public selection",
  (theme) => {
    const render = (editing: boolean) =>
      renderToStaticMarkup(
        <NextIntlClientProvider
          locale="en"
          timeZone="UTC"
          messages={{ "curated-app-selection-themes": { travel: theme } }}
        >
          <ScheduledAppSelectionSection
            selection={{
              id: 1,
              slot: "after-hero",
              themeKey: "travel",
              layout: "grid",
              apps: [
                {
                  id: "org.example.Maps",
                  name: "Maps",
                  summary: "Find places",
                },
              ],
            }}
            editor={
              editing
                ? { title: "Travel", addApp: null, renderItem: () => "Maps" }
                : undefined
            }
          />
        </NextIntlClientProvider>,
      )

    expect(render(false)).toBe("")
    const preview = render(true)
    expect(preview).toContain("hidden on the public homepage")
    expect(preview).toContain("Maps")
  },
)

import { readFileSync } from "node:fs"
import deepmerge from "deepmerge"
import { renderToStaticMarkup } from "react-dom/server"
import { createTranslator, NextIntlClientProvider } from "next-intl"
import { expect, test, vi } from "vitest"
import {
  CategoryHighlightsSection,
  PlatformDiversitySection,
  TopAppsSection,
  TrendingCategoriesSection,
  YearStatsGrid,
  YearInReview,
} from "./YearInReview"
import common from "../../../public/locales/en/common.json"

vi.mock("../LogoImage", () => ({ default: () => null }))

vi.mock("src/i18n/navigation", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}))

test.each(["en", "de", "tr", "ar", "ja"])(
  "renders localized counts and percentages for %s",
  (locale) => {
    const messages = deepmerge(
      common,
      JSON.parse(
        readFileSync(
          new URL(
            `../../../public/locales/${locale}/common.json`,
            import.meta.url,
          ),
          "utf8",
        ),
      ),
    )
    const html = renderToStaticMarkup(
      <NextIntlClientProvider
        locale={locale}
        messages={messages}
        timeZone="UTC"
      >
        <YearStatsGrid
          totalApps={3000}
          updatesCount={12345}
          year={2025}
          totalDownloads={1234567}
          change={12.3}
          delta={135218}
          hasPreviousYear
        />
        <PlatformDiversitySection
          platformStats={[
            { architecture: "x86_64", downloads: 12345, percentage: 87.6 },
          ]}
        />
        <CategoryHighlightsSection
          categoriesData={[
            {
              category: "utility",
              category_name: "Utilities",
              winners: [
                {
                  app_id: "test.App",
                  name: "Test",
                  icon: null,
                  summary: null,
                  awards: [
                    {
                      type: "growth",
                      data: {
                        app_id: "test.App",
                        name: "Test",
                        icon: null,
                        summary: null,
                        category: "utility",
                        growth: 1234,
                        growth_percentage: 1234,
                      },
                    },
                    {
                      type: "improved",
                      data: {
                        app_id: "test.App",
                        name: "Test",
                        icon: null,
                        summary: null,
                        category: "utility",
                        growth: 1234,
                        growth_percentage: 1234,
                      },
                    },
                  ],
                },
              ],
            },
          ]}
        />
      </NextIntlClientProvider>,
    )
    expect(html).toContain(
      `>${new Intl.NumberFormat(locale).format(3000)}</dd>`,
    )
    expect(html).toContain(
      new Intl.NumberFormat(locale, {
        notation: "compact",
        maximumFractionDigits: 1,
      }).format(1234567),
    )
    for (const [value, signed] of [
      [0.123, true],
      [0.876, false],
    ] as const) {
      expect(html).toContain(
        new Intl.NumberFormat(locale, {
          style: "percent",
          signDisplay: signed ? "always" : "auto",
          minimumFractionDigits: 1,
          maximumFractionDigits: 1,
        }).format(value),
      )
    }
    const growthMessage = messages["year-in-review"][
      "x-growth-formatted"
    ].replace(
      "{percentage}",
      new Intl.NumberFormat(locale, {
        style: "percent",
        signDisplay: "always",
      }).format(12.34),
    )
    expect(html).toContain(growthMessage)
    expect(html).toContain(
      createTranslator({ locale, messages })("year-in-review.more-downloads", {
        count: 1234,
      }),
    )
  },
)

test("the English growth message accepts a fully formatted percentage", () => {
  const message = common["year-in-review"]["x-growth-formatted"]
  expect(message).toContain("{percentage}")
  expect(message).not.toMatch(/[+%٪]/)
})

test("chart meters expose values that round to the same visible label", () => {
  const html = renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={common} timeZone="UTC">
      <PlatformDiversitySection
        platformStats={[
          { architecture: "x86_64", percentage: 98.74, downloads: 9874 },
        ]}
      />
      <TrendingCategoriesSection
        year={2025}
        trendingCategories={[
          {
            category: "utility",
            previous_year_downloads: 5400000,
            current_year_downloads: 5400001,
            growth: 1,
            growth_percentage: 0,
          },
        ]}
        getCategoryDisplayName={(category) => category}
      />
    </NextIntlClientProvider>,
  )

  const meters = html.match(/<(?:meter\b|[^>]+role="meter")[^>]*>/g) ?? []
  expect(meters).toHaveLength(3)
  for (const [label, value, text] of [
    ["x86_64", "98.74"],
    ["2024", "5400000", "5,400,000 downloads"],
    ["2025", "5400001", "5,400,001 downloads"],
  ]) {
    const meter = meters.find((tag) => tag.includes(`aria-label="${label}"`))
    expect(meter?.match(/ (?:aria-valuenow|value)="([^"]+)"/)?.[1]).toBe(value)
    if (text) {
      expect(meter).toContain(`aria-valuetext="${text}"`)
    }
  }
})

test("only crowns a returning leader in the same chart", () => {
  const entries = ["first", "second"].map((app_id) => ({
    app_id,
    name: app_id,
    downloads: 100,
    icon: "",
    summary: "",
  }))
  const html = renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={common} timeZone="UTC">
      <TopAppsSection
        year={2026}
        topApps={entries}
        topGames={[{ ...entries[0], app_id: "game" }]}
        previousCharts={{
          limits: { "top-apps": 3, "top-games": 3 },
          "top-apps": ["first", "second"],
          "top-games": ["other", "game"],
        }}
      />
    </NextIntlClientProvider>,
  )
  expect(html.match(/title="Also ranked first in 2025"/g)).toHaveLength(1)
  expect(html).toContain('title="#2 in 2025"')
})

test.each([3, 5, 10])(
  "shows known chart movement and only labels absences with top-ten coverage (%i)",
  (limit) => {
    const games = Array.from({ length: 10 }, (_, index) => ({
      app_id: `org.example.Game${index + 1}`,
      name: `Game ${index + 1}`,
      downloads: 100 - index,
      icon: "",
      summary: "",
    }))
    const prior = Array.from({ length: limit }, (_, index) => `prior-${index}`)
    prior[limit === 10 ? 7 : 1] = games[0].app_id

    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" messages={common} timeZone="UTC">
        <TopAppsSection
          year={2025}
          topApps={[]}
          topGames={games}
          previousCharts={{
            limits: { "top-apps": 3, "top-games": limit },
            "top-apps": [],
            "top-games": prior,
          }}
        />
      </NextIntlClientProvider>,
    )
    const t = createTranslator({ locale: "en", messages: common })

    expect(html).toContain(
      `title="${t("year-in-review.previous-rank", {
        rank: limit === 10 ? 8 : 2,
        year: 2024,
      })}"`,
    )
    expect(html).toContain(
      `<span aria-hidden="true">${limit === 10 ? 7 : 1}</span>`,
    )
    expect(html).toContain(`href="/apps/${games[4].app_id}"`)
    expect(html).not.toContain(`href="/apps/${games[5].app_id}"`)
    const outside = `title="${t("year-in-review.outside-previous-top-ten")}"`
    if (limit === 10) {
      expect(html).toContain(outside)
    } else {
      expect(html).not.toContain(outside)
    }
  },
)

test("growth leaders match the displayed category and link only to available apps", () => {
  const render = (category: string, unavailableAppIds: string[]) =>
    renderToStaticMarkup(
      <NextIntlClientProvider locale="en" messages={common} timeZone="UTC">
        <TrendingCategoriesSection
          year={2025}
          trendingCategories={[
            {
              category: "utility",
              growth: 50,
              growth_percentage: 50,
              current_year_downloads: 150,
              previous_year_downloads: 100,
            },
          ]}
          biggestGrowthByCategory={[
            {
              category,
              app_id: "org.example.App",
              name: "Historical app",
              icon: "",
              summary: "",
              growth: 10,
              growth_percentage: 1,
            },
          ]}
          getCategoryDisplayName={(category) => category}
          unavailableAppIds={unavailableAppIds}
        />
      </NextIntlClientProvider>,
    )
  expect(render("game", [])).not.toContain("Historical app")
  const archived = render("utility", ["org.example.App"])
  expect(archived).toContain("Historical app")
  expect(archived).not.toContain('href="/apps/org.example.App"')
  expect(render("utility", [])).toContain('href="/apps/org.example.App"')
})

function renderReview(through?: string) {
  return renderToStaticMarkup(
    <NextIntlClientProvider
      locale="en"
      messages={common}
      timeZone="America/Los_Angeles"
    >
      <YearInReview
        year={2025}
        through={through}
        totalDownloads={200}
        newAppsCount={0}
        totalApps={4}
        updatesCount={8}
        totalDownloadsChange={20}
        totalDownloadsChangePercentage={11.1}
        topApps={[]}
        topGames={[]}
      />
    </NextIntlClientProvider>,
  )
}

test("only incomplete reviews show the last included UTC date", () => {
  expect(renderReview("2025-12-13")).toContain("Data through December 13, 2025")
  expect(renderReview("2025-12-31")).not.toContain("Data through")
  expect(renderReview()).not.toContain("Data through")
})

test("a year without arrivals reports zero without drawing an empty spiral", () => {
  const html = renderReview()
  expect(html).toContain("0 apps joined Flathub in 2025.")
  expect(html).not.toContain("review-spectrum-")
})

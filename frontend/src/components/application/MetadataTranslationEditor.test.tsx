// @vitest-environment jsdom
import { act, type AnchorHTMLAttributes } from "react"
import { createRoot } from "react-dom/client"
import { renderToStaticMarkup } from "react-dom/server"
import { NextIntlClientProvider } from "next-intl"
import messages from "public/locales/en/common.json"
import { QueryClient } from "@tanstack/react-query"
import type { TranslationUnit } from "src/codegen/model/translationUnit"
import { describe, expect, it, vi } from "vitest"
import Links from "./Links"
import {
  openTranslationDrafts,
  discardTranslationDrafts,
} from "./translationDrafts"
import AppTranslations from "../../../app/[locale]/metainfo-translations/[[...language]]/workspace"
import TranslatePage from "../../../app/[locale]/apps/[appId]/translate/page"
import MetadataTranslationEditor, {
  TranslationForm,
} from "./MetadataTranslationEditor"
import { metadataTranslationText } from "./MetadataTranslationEditor.messages"

const user = vi.hoisted(() => ({
  loading: false,
  signedOut: false,
  info: {
    permissions: [] as string[],
    dev_flatpaks: [] as string[],
    owned_flatpaks: [] as string[],
  },
}))
const query = vi.hoisted(() =>
  vi.fn<(options: { queryKey: string[] }) => object>(() => ({})),
)
const getQueryClient = vi.hoisted(() => vi.fn())
const replace = vi.hoisted(() => vi.fn())
const searchParams = vi.hoisted(() => new URLSearchParams())
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useSearchParams: () => searchParams,
}))
const mutating = vi.hoisted(() => vi.fn(() => 0))
const mutation = vi.hoisted(() =>
  vi.fn<
    (options: {
      onSuccess?: (response: { data: TranslationUnit[] }) => unknown
    }) => object
  >(() => ({})),
)

vi.mock("src/context/user-info", () => ({
  useUserContext: () =>
    user.signedOut ? { loading: false, info: null } : user,
}))
vi.mock("@tanstack/react-query", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-query")>()),
  useQuery: query,
  useQueryClient: getQueryClient,
  useIsMutating: mutating,
  useMutationState: () => [],
  useMutation: mutation,
}))
vi.mock("@mitresthen/matomo-tracker-react", () => ({
  useMatomo: () => ({ trackEvent: vi.fn() }),
}))
vi.mock("src/i18n/navigation", () => ({
  getPathname: ({ href }: { href: string }) => href,
  Link: ({ children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a {...props}>{children}</a>
  ),
  useRouter: () => ({ replace }),
  usePathname: () => "/apps/org.example.App/translate",
}))

function withMessages(children: React.ReactNode) {
  return (
    <NextIntlClientProvider
      locale="de"
      timeZone="UTC"
      messages={{
        "translation-workspace": messages["translation-workspace"],
        login: "Log In",
        whoops: "Whoops",
        "unauthorized-to-view": "Access denied",
        "retry-or-go-home": "<link>Go home</link>",
        "report-an-issue": "Report an issue",
        manifest: "Manifest",
        "open-in-new-tab": "Open in new tab",
      }}
    >
      {children}
    </NextIntlClientProvider>
  )
}

function render(children: React.ReactNode) {
  return renderToStaticMarkup(withMessages(children))
}

async function mounted(
  children: React.ReactNode,
  check: (host: HTMLElement) => Promise<void>,
) {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  const host = document.createElement("div")
  const root = createRoot(host)
  try {
    await act(async () => root.render(withMessages(children)))
    await check(host)
  } finally {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  }
}

describe("listing translation access", () => {
  it.each([undefined, { data: { locale: "de", units: [], can_submit: true } }])(
    "offers another app when the recipe opts out with cached data %j",
    (data) => {
      searchParams.set("language", "de")
      try {
        query.mockReturnValueOnce({
          data,
          error: {
            isAxiosError: true,
            response: { data: { detail: "translations_disabled" } },
          },
        })
        const html = render(
          <MetadataTranslationEditor appId="org.example.Reader" />,
        )
        const page = new DOMParser().parseFromString(html, "text/html")
        expect(page.querySelector("select, button")).toBeNull()
        expect(
          page.querySelector('a[href="/apps/org.example.Reader"]'),
        ).toBeTruthy()
        expect(
          page.querySelector('a[href="/metainfo-translations/de"]')
            ?.textContent,
        ).toContain("Translate another app")
      } finally {
        searchParams.delete("language")
      }
    },
  )

  it("opens translation workspace and editor links to external sites in a new tab", () => {
    const repository = "https://github.com/flathub/org.example.Reader"
    const sourceUrl = `${repository}/blob/master/reader.xml`
    const pullRequestUrl = `${repository}/pull/1`
    const html = render(
      <>
        <AppTranslations />
        <TranslationForm
          appId="org.example.Reader"
          source={{
            revision: "a".repeat(40),
            path: "reader.xml",
            source_url: sourceUrl,
            pull_request_url: pullRequestUrl,
            metadata_license: "CC0",
            locale: "de",
            can_submit: true,
            units: [],
          }}
        />
      </>,
    )
    const page = new DOMParser().parseFromString(html, "text/html")
    expect(page.querySelector(`a[href="${pullRequestUrl}"]`)).toBeNull()
    for (const url of [
      "https://hosted.weblate.org/engage/flathub/",
      sourceUrl,
    ]) {
      const link = page.querySelector(`a[href="${url}"]`)
      expect(link?.getAttribute("target"), url).toBe("_blank")
    }
  })

  it("restores a navigation draft without attaching it to a changed source", () => {
    const unit = {
      id: "summary",
      field: "summary",
      context: "",
      source: "Read",
      translation: "",
      version: "v1",
    }
    const source = {
      revision: "a".repeat(40),
      path: "reader.xml",
      source_url: "",
      metadata_license: "CC0",
      locale: "de",
      can_submit: true,
      units: [unit],
    }
    const key = "reader:draft"
    openTranslationDrafts(key).edit(unit, "Lesen")
    try {
      expect(
        render(
          <TranslationForm
            appId="org.example.Reader"
            draftKey={key}
            source={source}
          />,
        ),
      ).toMatch(/<textarea[^>]*>Lesen<\/textarea>/)
      const changed = render(
        <TranslationForm
          appId="org.example.Reader"
          draftKey={key}
          source={{
            ...source,
            units: [{ ...unit, source: "Write", version: "v2" }],
          }}
        />,
      )
      expect(changed).toContain("Draft for a changed text")
      expect(changed).toContain("Lesen")
      expect(changed).not.toMatch(/<textarea[^>]*>Lesen<\/textarea>/)
    } finally {
      discardTranslationDrafts(key)
    }
  })
  it("disables loading translations while marking a text as reviewed", () => {
    user.info.permissions = ["manage-apps"]
    mutating.mockReturnValueOnce(1)
    expect(
      render(<MetadataTranslationEditor appId="org.example.App" />),
    ).toMatch(
      /<button\b[^>]*\bdisabled=""[^>]*>(?:(?!<\/button>).)*Load translations/,
    )
  })

  it("cancels a stale reload before updating recovery history", async () => {
    const client = new QueryClient()
    const key = ["listing-translations", "org.example.App", "", ""]
    const queueKey = ["/metadata-translations/queue", { locale: "" }, ""]
    client.setQueryData(queueKey, {
      attention: [
        { app_id: "org.example.App", reasons: ["previous_translations"] },
      ],
    })
    const item = {
      id: "summary",
      field: "summary",
      context: "",
      source: "Old",
      translation: "Saved",
    }
    const previous = {
      data: {
        revision: "a".repeat(40),
        path: "metadata.xml",
        source_url: "",
        metadata_license: "CC0-1.0",
        locale: "de",
        can_submit: true,
        units: [],
        previous_translations: [item],
      },
    }
    user.info.permissions = ["manage-apps"]
    getQueryClient.mockReturnValueOnce(client)
    query.mockReturnValueOnce({ data: previous, dataUpdatedAt: 100 })
    client.setQueryData(key, previous, { updatedAt: 100 })
    let finishReload!: (value: typeof previous) => void
    const reload = client
      .fetchQuery({
        queryKey: key,
        queryFn: () =>
          new Promise<typeof previous>((resolve) => {
            finishReload = resolve
          }),
      })
      .catch(() => undefined)
    render(<MetadataTranslationEditor appId="org.example.App" />)
    const onSuccess = mutation.mock.lastCall?.[0].onSuccess
    expect(onSuccess).toBeDefined()
    const history = [{ ...item, reviewed: true }]
    await onSuccess?.({ data: history })
    finishReload(previous)
    await reload
    expect(client.getQueryData(key)).toEqual({
      data: { ...previous.data, previous_translations: history },
    })
    expect(client.getQueryState(key)?.dataUpdatedAt).toBe(100)
    expect(client.getQueryState(queueKey)?.isInvalidated).toBe(true)
  })
  it.each(["source_changed", "pull_request_closed", "source_unavailable"])(
    "keeps saved text readable without publication controls for %s",
    (error) => {
      const html = render(
        <TranslationForm
          appId="org.example.App"
          onReviewed={async () => {}}
          isReloading
          source={{
            revision: "a".repeat(40),
            path: "metadata.xml",
            source_url: "https://github.com/flathub/org.example.App",
            metadata_license: "CC0-1.0",
            locale: "de",
            can_submit: false,
            batch_error: error,
            units: [],
            previous_translations: [
              {
                id: "/component/summary",
                field: "summary",
                context: "",
                source: "Previous source",
                translation: "Gespeicherter Text",
              },
            ],
          }}
        />,
      )
      expect(html).toContain("You can still copy the saved translations.")
      expect(html).not.toContain("Use current source")
      expect(html).not.toContain("Prepare a new pull request")
      expect(html).toContain("Previous source")
      expect(html).toContain("Gespeicherter Text")
      expect(html).not.toContain("Mark as reviewed")
    },
  )
  it("keeps the editor and queue private when signed out", () => {
    user.signedOut = true
    try {
      searchParams.set("language", "de")
      query.mockClear()
      const editor = render(
        <MetadataTranslationEditor appId="org.example.App" />,
      )
      expect(editor).not.toContain("translation-language")
      expect(editor).not.toContain("Access denied")
      expect(query).not.toHaveBeenCalled()
      const html = render(<AppTranslations language="de" />)
      expect(html).toContain("https://hosted.weblate.org/engage/flathub/")
      expect(html).toContain("Log In")
      expect(html).not.toContain("Change language")
      expect(query).not.toHaveBeenCalled()
    } finally {
      user.signedOut = false
      searchParams.delete("language")
    }
  })
  it("includes the shared language in the login return URL", async () => {
    user.signedOut = true
    searchParams.set("language", "de")
    try {
      await mounted(
        <MetadataTranslationEditor
          appId="org.example.App"
          initialLanguage="fr"
        />,
        async () => {
          expect(replace).toHaveBeenCalledWith(
            `/login?returnTo=${encodeURIComponent("/apps/org.example.App/translate?language=de")}`,
          )
        },
      )
    } finally {
      user.signedOut = false
      searchParams.delete("language")
    }
  })

  it("refreshes finished apps without revisiting skipped apps", async () => {
    user.info.permissions = ["manage-apps"]
    const refetch = vi.fn(async () => ({ isSuccess: true }))
    const apps = ["Skipped", "Finished"].map((name) => ({
      app_id: `org.example.${name}`,
      name,
    }))
    query.mockImplementation(({ queryKey }) =>
      queryKey[0] === "/metadata-translations/queue"
        ? { data: { apps, attention: [] }, refetch }
        : { data: { data: { units: [] } } },
    )
    try {
      await mounted(<AppTranslations language="de" />, async (host) => {
        const click = async (name: string) => {
          const button = Array.from(host.querySelectorAll("button")).find(
            (el) => el.textContent === name,
          )
          expect(button).toBeDefined()
          await act(async () => button!.click())
        }
        await click("Skip app")
        await click("Continue to next app")
        await click("Refresh queue")
        expect(refetch).toHaveBeenCalledOnce()
        expect(host.querySelector("h2")?.textContent).toBe("Finished")
      })
    } finally {
      query.mockImplementation(() => ({}))
      localStorage.clear()
    }
  })
  it("offers a refresh when only listings needing attention remain", () => {
    user.info.permissions = ["manage-apps"]
    query.mockReturnValueOnce({
      data: {
        apps: [],
        indexing: false,
        attention: [
          {
            app_id: "org.example.Reader",
            name: "Reader",
            reasons: ["previous_translations"],
          },
        ],
      },
    })
    const html = render(<AppTranslations language="de" />)
    expect(html).toContain("No more apps in this queue.")
    expect(html).toContain("Refresh queue")
    expect(html).toContain("Needs attention")
    expect(html).toContain(
      "Some saved translations no longer match the listing.",
    )
    expect(html).toContain(
      'href="/apps/org.example.Reader/translate?language=de&amp;review=1"',
    )
  })

  it("opens the linked listing ahead of the first app in the queue", () => {
    user.info.permissions = ["manage-apps"]
    const entries = ["First", "Linked"].map((name) => ({
      name,
      app_id: `org.example.${name}`,
    }))
    searchParams.set("app", entries[1].app_id)
    try {
      query.mockReturnValueOnce({
        data: { apps: entries, attention: [], indexing: false },
      })
      const html = render(<AppTranslations language="de" />)
      expect(html).toContain('href="/apps/org.example.Linked"')
      expect(html).not.toContain('href="/apps/org.example.First"')
    } finally {
      searchParams.delete("app")
    }
  })

  it("uses the current listing rather than stale queue errors for review", () => {
    user.info.permissions = ["manage-apps"]
    searchParams.set("language", "de")
    searchParams.set("review", "1")
    const source = { locale: "de", units: [], can_submit: true }
    try {
      query.mockReturnValueOnce({
        data: { data: { ...source, batch_error: "github_unavailable" } },
      })
      const editor = () =>
        render(<MetadataTranslationEditor appId="org.example.Reader" />)
      const html = editor()
      expect(html).toContain("Review saved translations")
      expect(html).toContain("Your translations are saved.")
      expect(html).toContain('href="/metainfo-translations/de"')
      query.mockReturnValueOnce({ data: { data: source } })
      expect(editor()).toContain("There are no saved translations to review")
      const item = {
        id: "summary",
        field: "summary",
        context: "",
        source: "Old",
        translation: "Alt",
      }
      query.mockReturnValueOnce({
        data: { data: { ...source, previous_translations: [item] } },
      })
      expect(editor()).toContain("Mark as reviewed")
      query.mockReturnValueOnce({
        data: {
          data: {
            ...source,
            previous_translations: [{ ...item, reviewed: true }],
          },
        },
      })
      const reviewed = editor()
      expect(reviewed).toContain("Translation history")
      expect(reviewed).toContain("Alt")
      expect(reviewed).not.toContain("Mark as reviewed")
      expect(reviewed).not.toContain("Last queue check")
    } finally {
      searchParams.delete("review")
      searchParams.delete("language")
    }
  })

  it.each([
    [],
    ["view-users"],
    ["manage-apps"],
    ["moderation"],
    ["quality-moderation"],
  ])(
    "offers the language picker and editor with permissions %j",
    (...permissions: string[]) => {
      user.info.permissions = permissions
      const workspace = render(<AppTranslations />)
      expect(workspace).toContain("queue-language")
      expect(workspace.includes("/metainfo-translations/index-status")).toBe(
        permissions.includes("manage-apps"),
      )
      expect(
        render(<MetadataTranslationEditor appId="org.example.App" />),
      ).toContain("Translate this listing")
      expect(
        render(<Links app={{ id: "org.example.App", urls: {} }} />),
      ).not.toContain("/apps/org.example.App/translate")
    },
  )

  it("names the summary and shows the translated count", () => {
    expect(
      metadataTranslationText("translated-count", { count: 1, total: 3 }),
    ).toBe("1 of 3 translated")
    expect(metadataTranslationText("fields.summary")).toBe("Summary")
  })

  it("preserves the editor link after the app leaves the queue", () => {
    user.info.permissions = ["manage-apps"]
    searchParams.set("app", "org.example.Reader")
    try {
      query.mockReturnValueOnce({
        data: { apps: [], attention: [], indexing: false },
      })
      expect(render(<AppTranslations language="de" />)).toContain(
        'href="/apps/org.example.Reader/translate?language=de"',
      )
    } finally {
      searchParams.delete("app")
    }
  })

  it("starts with a maintained app ahead of a newer purchase", () => {
    user.info.permissions = ["manage-apps"]
    user.info.dev_flatpaks = ["org.example.Mine"]
    user.info.owned_flatpaks = ["org.example.Bought"]
    try {
      query.mockReturnValueOnce({
        data: {
          apps: ["Bought", "Mine"].map((name) => ({
            name,
            app_id: `org.example.${name}`,
          })),
          attention: [],
          indexing: false,
        },
      })
      expect(render(<AppTranslations language="de" />)).toContain(
        'href="/apps/org.example.Mine"',
      )
    } finally {
      user.info.dev_flatpaks = []
      user.info.owned_flatpaks = []
    }
  })

  it.each([
    ["pt_BR", "pt-BR"],
    ["pt_br", "pt-BR"],
    ["zh-hans", "zh-Hans"],
  ])("opens legacy language %s as %s", async (language, canonical) => {
    const params = Promise.resolve({ appId: "org.example.Reader" })
    const page = await TranslatePage({
      params,
      searchParams: Promise.resolve({ language }),
    })
    expect(page.props.initialLanguage).toBe(canonical)
  })

  it("rejects custom languages", async () => {
    await expect(
      TranslatePage({
        params: Promise.resolve({ appId: "org.example.Reader" }),
        searchParams: Promise.resolve({ language: "qaa" }),
      }),
    ).rejects.toThrow()
  })
})

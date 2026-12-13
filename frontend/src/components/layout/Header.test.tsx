// @vitest-environment jsdom
import { act, type ComponentProps } from "react"
import { createRoot } from "react-dom/client"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { expect, it, vi } from "vitest"
import Header from "./Header"

vi.mock("src/context/user-info", () => ({
  useUserDispatch: () => vi.fn(),
  useUserContext: () => ({
    info: {
      permissions: ["manage-oidc-clients"],
      displayname: "OIDC admin",
      default_account: { avatar: "/favicon.png" },
    },
  }),
}))
vi.mock("src/i18n/navigation", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => (
    <a {...props}>{children}</a>
  ),
}))
vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string) => key,
}))
vi.mock("./SearchBarWithSuspense", () => ({ default: () => null }))
vi.mock("next/image", () => ({ default: () => null }))
vi.mock("../user/Avatar", () => ({ default: () => null }))

it.each(["open-user-menu", "open-menu"])(
  "shows the Admin link to an OIDC-only user in %s",
  async (menu) => {
    vi.stubGlobal("matchMedia", () => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
    const scrollIntoView = HTMLElement.prototype.scrollIntoView
    HTMLElement.prototype.scrollIntoView = vi.fn()
    const host = document.body.appendChild(document.createElement("div"))
    const root = createRoot(host)
    try {
      await act(() =>
        root.render(
          <QueryClientProvider client={new QueryClient()}>
            <Header />
          </QueryClientProvider>,
        ),
      )
      const trigger = Array.from(host.querySelectorAll("button")).find(
        (button) => button.textContent === menu,
      )
      expect(trigger).toBeDefined()
      await act(() => trigger!.click())
      expect(document.querySelector('a[href="/admin"]')?.textContent).toBe(
        "Admin",
      )
    } finally {
      await act(() => root.unmount())
      host.remove()
      HTMLElement.prototype.scrollIntoView = scrollIntoView
      vi.unstubAllGlobals()
    }
  },
)

// @vitest-environment jsdom
import { act, type ComponentProps } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, expect, it, vi } from "vitest"
import { AdminWorkspace } from "src/components/AdminLayoutClient"
import AdminLayoutClient from "./admin-layout-client"
import AdminPageClient from "./admin-page-client"

const router = { push: vi.fn(), replace: vi.fn() }
let permissions: string[]
let pathname: string
vi.mock("src/context/user-info", () => ({
  useUserContext: () => ({ info: { permissions }, loading: false }),
}))
vi.mock("src/i18n/navigation", () => ({
  useRouter: () => router,
  usePathname: () => pathname,
  Link: ({ href, children }: ComponentProps<"a">) => (
    <a href={href}>{children}</a>
  ),
}))
vi.mock("next-intl", () => ({
  useTranslations: () =>
    Object.assign((key: string) => key, { rich: () => null }),
}))

afterEach(() => {
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

it.each([
  ["manage-oidc-clients", "/admin/oidc-clients"],
  ["view-users", "/admin/users"],
  ["modify-users", "/admin/direct-uploads"],
  ["quality-moderation", "/admin/quality-moderation"],
])(
  "opens the first destination for %s from the admin landing page",
  async (permission, destination) => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
    pathname = "/admin"
    permissions = [permission]
    const root = createRoot(document.createElement("div"))
    try {
      await act(() =>
        root.render(
          <AdminLayoutClient locale="en">
            <AdminPageClient />
          </AdminLayoutClient>,
        ),
      )
      expect(router.replace).toHaveBeenCalledExactlyOnceWith(destination)
    } finally {
      await act(() => root.unmount())
    }
  },
)

it.each([
  { permissions: ["view-users"], parent: "/admin/users" },
  { permissions: ["moderation", "manage-apps"], parent: "/admin/moderation" },
])(
  "can choose the parent page from a nested route with $permissions",
  async ({ permissions: granted, parent }) => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
    pathname = `${parent}/123`
    permissions = granted
    const host = document.createElement("div")
    const root = createRoot(host)
    try {
      await act(() => root.render(<AdminWorkspace>Details</AdminWorkspace>))
      expect(host.textContent).not.toContain("Metainfo translations")
      const picker = host.querySelector("select")!
      expect(picker).not.toBeNull()
      expect(picker.value).not.toBe(parent)
      picker.value = parent
      await act(() =>
        picker.dispatchEvent(new Event("change", { bubbles: true })),
      )
      expect(router.push).toHaveBeenCalledWith(parent)
    } finally {
      await act(() => root.unmount())
    }
  },
)

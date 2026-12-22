import { renderToStaticMarkup } from "react-dom/server"
import { expect, it, vi } from "vitest"
import type { DesktopAppstream } from "src/codegen"
import { QualityModeration } from "./QualityModeration"

const mocks = vi.hoisted(() => ({
  info: { permissions: [] as string[], dev_flatpaks: [] as string[] },
  status: vi.fn(() => ({ data: undefined })),
  moderation: vi.fn(() => ({
    isSuccess: true,
    data: { data: { requests_count: 0 } },
  })),
}))
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }))
vi.mock("src/context/user-info", () => ({
  useUserContext: () => ({ info: mocks.info }),
}))
vi.mock("src/i18n/navigation", () => ({ Link: "a" }))
vi.mock("./QualityModerationSlideOver", () => ({
  QualityModerationSlideOver: ({
    mode,
    canManageAppPicks,
  }: {
    mode: string
    canManageAppPicks: boolean
  }) => (
    <aside data-mode={mode} data-picks={canManageAppPicks}>
      quality panel
    </aside>
  ),
}))
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({}) }))
vi.mock("src/codegen", () => ({
  Permission: {
    "manage-apps": "manage-apps",
    "quality-moderation": "quality-moderation",
    moderation: "moderation",
  },
  useGetQualityModerationStatusForAppQualityModerationAppIdStatusGet:
    mocks.status,
  useGetModerationAppModerationAppsAppIdGet: mocks.moderation,
  useRequestReviewForAppQualityModerationAppIdRequestReviewPost: () => ({}),
}))

it.each([
  { status: 404, detail: "Not Found", alert: true },
  { status: 404, detail: "App excluded from app picks", alert: false },
  { status: 500, detail: "Internal Server Error", alert: true },
  { status: 503, detail: "Service Unavailable", alert: true },
  { status: undefined, detail: "Network Error", alert: true },
])("handles quality status errors: $detail", ({ status, detail, alert }) => {
  mocks.info.permissions = ["quality-moderation"]
  mocks.info.dev_flatpaks = []
  mocks.status.mockImplementationOnce(() => ({
    data: undefined,
    isError: true,
    isLoadingError: true,
    error: status
      ? { response: { status, data: { detail } } }
      : new Error(detail),
  }))
  const html = renderToStaticMarkup(
    <QualityModeration
      app={{ id: "org.example.App" } as DesktopAppstream}
      isQualityModalOpen={false}
      setIsQualityModalOpen={() => {}}
    />,
  )
  expect(html).toContain(alert ? "server-error" : "quality-moderation-excluded")
  expect(html.includes('role="alert"')).toBe(alert)
  expect(html.includes("Moderate")).toBe(status !== 404)
})

it.each([
  { permissions: ["moderation", "quality-moderation"], canEdit: true },
  { permissions: ["quality-moderation"], canEdit: false },
])(
  "opens excluded apps only for moderators: $permissions",
  ({ permissions, canEdit }) => {
    mocks.info.permissions = permissions
    mocks.info.dev_flatpaks = []
    mocks.status.mockImplementationOnce(() => ({
      data: undefined,
      isError: true,
      error: {
        response: {
          status: 404,
          data: { detail: "App excluded from app picks" },
        },
      },
    }))
    const html = renderToStaticMarkup(
      <QualityModeration
        app={{ id: "org.example.App" } as DesktopAppstream}
        isQualityModalOpen={false}
        setIsQualityModalOpen={() => {}}
      />,
    )
    expect(html).toContain("quality-moderation-excluded")
    expect(html.includes("Moderate")).toBe(canEdit)
  },
)

it.each([0, 1])(
  "shows read-only quality details to moderators with %i pending requests",
  (count) => {
    const id = "org.example.App"
    mocks.info.permissions = ["moderation"]
    mocks.info.dev_flatpaks = []
    // A disabled status query can still expose an earlier user's cached error.
    mocks.status.mockImplementationOnce(() => ({
      data: undefined,
      isError: true,
      error: { response: { status: 404 } },
    }))
    mocks.moderation.mockReturnValueOnce({
      isSuccess: true,
      data: { data: { requests_count: count } },
    })
    const html = renderToStaticMarkup(
      <QualityModeration
        app={{ id } as DesktopAppstream}
        isQualityModalOpen={false}
        setIsQualityModalOpen={() => {}}
      />,
    )
    expect(html).toContain("quality-guideline.details")
    expect(html).toContain('data-mode="readOnly"')
    expect(html).toContain('data-picks="true"')
    expect(html).not.toContain("quality-guideline.request-review")
    expect(html.includes(`/admin/moderation/${id}`)).toBe(count > 0)
    expect(mocks.status).toHaveBeenLastCalledWith(
      id,
      expect.objectContaining({
        query: expect.objectContaining({ enabled: false }),
      }),
    )
  },
)

it.each([
  { permission: "manage-apps", assigned: false, quality: false, manage: true },
  { permission: "", assigned: true, quality: true, manage: true },
  {
    permission: "quality-moderation",
    assigned: false,
    quality: true,
    manage: false,
  },
])(
  "separates quality access from app management: $permission, assigned=$assigned",
  ({ permission, assigned, quality, manage }) => {
    const id = "org.example.App"
    mocks.info.permissions = [permission]
    mocks.info.dev_flatpaks = assigned ? [id] : []
    const html = renderToStaticMarkup(
      <QualityModeration
        app={{ id } as DesktopAppstream}
        isQualityModalOpen={false}
        setIsQualityModalOpen={() => {}}
      />,
    )
    expect(mocks.status).toHaveBeenLastCalledWith(
      id,
      expect.objectContaining({
        query: expect.objectContaining({ enabled: quality }),
      }),
    )
    expect(html.includes("quality panel")).toBe(quality)
    expect(html).not.toContain('data-picks="true"')
    expect(html.includes(`/apps/manage/${id}`)).toBe(manage)
    expect(html.includes("quality-guideline.request-review")).toBe(assigned)
  },
)

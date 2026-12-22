import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { delay, http, HttpResponse } from "msw"
import { useState, type ReactNode } from "react"
import { ThemeProvider } from "next-themes"
import { expect, userEvent, waitFor, within } from "storybook/test"
import { Permission } from "src/codegen"
import { UserContext } from "src/context/user-info"
import { QualityModeration } from "./QualityModeration"
import { QualityModerationSlideOver } from "./QualityModerationSlideOver"
import type {
  DesktopAppstream,
  QualityModerationModeratorResponse,
} from "src/codegen/model"

const appId = "org.example.QualityDemo"
const app = {
  id: appId,
  name: "Quality Demo",
  summary: "An example application used to preview checklist attribution.",
  icon: "https://flathub.org/img/logo/flathub-logo.png",
  branding: [],
} as DesktopAppstream

const referenceDate = new Date("2026-10-05T12:00:00Z")
const hoursAgo = (hours: number) =>
  new Date(referenceDate.getTime() - hours * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 19)

const response: QualityModerationModeratorResponse = {
  guidelines: [
    {
      guideline_id: "general-no-trademark-violations",
      app_id: appId,
      guideline: {
        id: "general-no-trademark-violations",
        url: "https://example.org/guideline#trademarks",
        needed_to_pass_since: "2024-01-01",
        category: "general",
        read_only: false,
      },
      needed_to_pass_since: "2024-01-01",
      passed: true,
      comment: null,
      updated_at: hoursAgo(2),
      updated_by: "Alex Moderator",
    },
    {
      guideline_id: "general-runtime-not-eol",
      app_id: appId,
      guideline: {
        id: "general-runtime-not-eol",
        url: "https://example.org/guideline#runtime",
        needed_to_pass_since: "2024-01-01",
        category: "general",
        read_only: false,
      },
      needed_to_pass_since: "2024-01-01",
      passed: true,
      comment: null,
      updated_at: hoursAgo(24),
      updated_by: null,
    },
  ],
  is_fullscreen_app: false,
  review_requested_at: null,
  metadata_changed_at: {},
}

const mockResponse = (data: QualityModerationModeratorResponse) => ({
  msw: {
    handlers: [
      http.get(`*/quality-moderation/${appId}/moderator`, () =>
        HttpResponse.json(data),
      ),
    ],
  },
})

const metadataChangedResponse = (changedAt: string) => ({
  ...response,
  guidelines: [
    ...response.guidelines,
    {
      ...response.guidelines[0],
      guideline_id: "branding-has-primary-brand-colors",
      guideline: {
        ...response.guidelines[0].guideline,
        id: "branding-has-primary-brand-colors",
        category: "branding" as const,
      },
    },
  ],
  metadata_changed_at: { branding: changedAt },
})

const StoryQueryProvider = ({ children }: { children: ReactNode }) => {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: Infinity, retry: false } },
      }),
  )

  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
}

const meta = {
  title: "Components/Application/QualityModerationSlideOver",
  component: QualityModerationSlideOver,
  parameters: {
    nextjs: { appDirectory: true },
    mockingDate: referenceDate,
    ...mockResponse(response),
  },
  decorators: [
    (Story, context) => (
      <ThemeProvider
        attribute="class"
        defaultTheme="light"
        enableSystem={false}
        storageKey="storybook-quality-moderation-theme"
      >
        <StoryQueryProvider key={context.id}>
          <Story />
        </StoryQueryProvider>
      </ThemeProvider>
    ),
  ],
  args: {
    mode: "qualityModerator",
    app,
    isQualityModalOpen: true,
    setIsQualityModalOpen: () => {},
  },
} satisfies Meta<typeof QualityModerationSlideOver>

export default meta
type Story = StoryObj<typeof meta>

export const ModeratorAttribution: Story = {
  play: async () => {
    const dialog = within(await within(document.body).findByRole("dialog"))
    const trademarks = await dialog.findByRole("link", {
      name: "Documentation: No trademark violations (name or icon)",
    })
    const runtime = dialog.getByRole("link", {
      name: "Documentation: Runtime not end-of-life",
    })
    await expect(
      dialog.queryByRole("checkbox", { name: "Exclude from App Picks" }),
    ).toBeNull()
    await expect(trademarks).toHaveAttribute(
      "href",
      response.guidelines[0].guideline.url,
    )
    await expect(runtime).toHaveAttribute(
      "href",
      response.guidelines[1].guideline.url,
    )
  },
}

const requestedAt = hoursAgo(1)
const dismissUrl = `*/quality-moderation/${appId}/request-review`

function ReviewSummary({ permissions }: { permissions: Permission[] }) {
  const [open, setOpen] = useState(false)
  return (
    <UserContext
      value={{
        loading: false,
        info: {
          invite_code: "quality-demo",
          default_account: { provider: "github", login: "moderator" },
          permissions,
          auths: {},
          accepted_publisher_agreement_at: null,
        },
      }}
    >
      <QualityModeration
        app={app}
        isQualityModalOpen={open}
        setIsQualityModalOpen={setOpen}
      />
    </UserContext>
  )
}

const exclusionPath = `*/moderation/apps/${appId}/app-pick-exclusion`
let excluded = false
const excludedResponse = () =>
  HttpResponse.json({ detail: "App excluded from app picks" }, { status: 404 })

export const EditAppPickExclusion: Story = {
  beforeEach: () => {
    excluded = false
  },
  render: () => (
    <ReviewSummary
      permissions={[Permission.moderation, Permission["quality-moderation"]]}
    />
  ),
  parameters: {
    msw: {
      handlers: [
        http.get(`*/moderation/apps/${appId}`, () =>
          HttpResponse.json({ requests: [], requests_count: 0 }),
        ),
        http.get(`*/quality-moderation/${appId}/status`, () =>
          excluded ? excludedResponse() : HttpResponse.json({ passes: true }),
        ),
        http.get(`*/quality-moderation/${appId}/moderator`, () =>
          excluded ? excludedResponse() : HttpResponse.json(response),
        ),
        http.get(exclusionPath, () =>
          HttpResponse.json({ excluded_from_app_picks: excluded }),
        ),
        http.put(exclusionPath, async ({ request }) => {
          const body = (await request.json()) as {
            excluded_from_app_picks: boolean
          }
          excluded = body.excluded_from_app_picks
          return HttpResponse.json(body)
        }),
      ],
    },
  },
  play: async ({ canvas }) => {
    const body = within(document.body)
    const open = async () => {
      await userEvent.click(
        await canvas.findByRole("button", { name: "Moderate" }),
      )
      return within(await body.findByRole("dialog"))
    }
    const name = "Exclude from App Picks"
    const message = "This app is excluded from quality checks"
    const panel = await open()
    const checkbox = await panel.findByRole("checkbox", { name })
    await expect(checkbox).not.toBeChecked()
    await userEvent.click(checkbox)
    await panel.findByText(message)
    await expect(checkbox).toBeChecked()
    await userEvent.click(panel.getByRole("button", { name: "Close" }))
    await waitFor(() => expect(body.queryByRole("dialog")).toBeNull())
    await canvas.findByText(message)
    const reopened = await open()
    const checked = await reopened.findByRole("checkbox", {
      name,
      checked: true,
    })
    await userEvent.click(checked)
    await reopened.findByRole("button", { name: "Pass all" })
    await expect(checked).not.toBeChecked()
    await expect(reopened.queryByText(message)).toBeNull()
  },
}

export const RetryDismissal: Story = {
  render: () => (
    <ReviewSummary permissions={[Permission["quality-moderation"]]} />
  ),
  parameters: {
    msw: {
      handlers: [
        ...mockResponse({ ...response, review_requested_at: requestedAt }).msw
          .handlers,
        http.get(`*/quality-moderation/${appId}/status`, () =>
          HttpResponse.json({
            passes: false,
            not_passed: 0,
            review_requested_at: requestedAt,
          }),
        ),
        http.delete(
          dismissUrl,
          async () => {
            await delay(500)
            return new HttpResponse(null, { status: 503 })
          },
          { once: true },
        ),
        http.delete(dismissUrl, () => HttpResponse.json(response)),
      ],
    },
  },
  play: async ({ canvas }) => {
    const requested = await canvas.findByRole("button", {
      name: "Review Requested",
    })
    await userEvent.click(canvas.getByRole("button", { name: "Moderate" }))
    const dialog = within(await within(document.body).findByRole("dialog"))
    const dismiss = await dialog.findByRole("button", {
      name: "Dismiss review request",
    })
    await userEvent.click(dismiss)
    await expect(dismiss).toBeDisabled()
    await expect(await dialog.findByRole("alert")).toHaveTextContent(
      "Could not dismiss request. Try again.",
    )
    await expect(requested).toBeInTheDocument()
    await userEvent.click(dismiss)
    await waitFor(() => expect(dismiss).not.toBeInTheDocument())
    await expect(dialog.queryByRole("alert")).toBeNull()
    await expect(requested).not.toBeInTheDocument()
  },
}

export const ServerError: Story = {
  parameters: {
    msw: {
      handlers: [
        http.get(`*/quality-moderation/${appId}/moderator`, () =>
          HttpResponse.json({ detail: "Not Found" }, { status: 404 }),
        ),
      ],
    },
  },
  play: async () => {
    const dialog = within(await within(document.body).findByRole("dialog"))
    await expect(await dialog.findByRole("alert")).toHaveTextContent(
      "Server Error",
    )
  },
}

export const RetryQualityCheck: Story = {
  parameters: {
    msw: {
      handlers: [
        ...mockResponse(response).msw.handlers,
        http.post(
          `*/quality-moderation/${appId}`,
          async () => {
            await delay(500)
            return new HttpResponse(null, { status: 503 })
          },
          { once: true },
        ),
        http.post(`*/quality-moderation/${appId}`, async ({ request }) => {
          const { guideline_id, passed } = (await request.json()) as {
            guideline_id: string
            passed: boolean
          }
          return HttpResponse.json({
            ...response,
            guidelines: response.guidelines.map((item) =>
              item.guideline_id === guideline_id
                ? { ...item, passed, updated_by: "Reviewer" }
                : item,
            ),
          })
        }),
      ],
    },
  },
  play: async () => {
    const dialog = within(await within(document.body).findByRole("dialog"))
    const fail = await dialog.findByRole("button", {
      name: "Not passed: Runtime not end-of-life",
    })
    const pass = dialog.getByRole("button", {
      name: "Passed: Runtime not end-of-life",
    })
    await userEvent.click(fail)
    await expect(fail).toBeDisabled()
    await expect(pass).toBeDisabled()
    await expect(
      dialog.getByRole("button", { name: /Passed: No trademark/ }),
    ).toBeEnabled()
    await expect(await dialog.findByRole("alert")).toHaveTextContent(
      "Could not update this check. Try again.",
    )
    await expect(pass).toHaveAttribute("aria-pressed", "true")
    await userEvent.click(fail)
    await dialog.findByText(/Edited by Reviewer/)
    await expect(fail).toHaveAttribute("aria-pressed", "true")
    await expect(dialog.queryByRole("alert")).toBeNull()
  },
}

export const FirstEditDoesNotShiftChecklist: Story = {
  parameters: {
    msw: {
      handlers: [
        http.get(`*/quality-moderation/${appId}/moderator`, () =>
          HttpResponse.json({
            ...response,
            guidelines: [
              {
                ...response.guidelines[0],
                passed: null,
                updated_at: null,
                updated_by: null,
              },
              response.guidelines[1],
            ],
          }),
        ),
        http.post(`*/quality-moderation/${appId}`, () =>
          HttpResponse.json({
            ...response,
            guidelines: [
              {
                ...response.guidelines[0],
                updated_by:
                  "Alex Moderator with a very long display name that should not wrap onto another line",
              },
              response.guidelines[1],
            ],
          }),
        ),
      ],
    },
  },
  play: async ({ canvasElement }) => {
    const dialog = within(canvasElement.ownerDocument.body)
    const nextAttribution = await dialog.findByText(/Edited by System/)
    const nextRow = nextAttribution.closest("span").parentElement.parentElement
    const firstRow = nextRow.previousElementSibling as HTMLElement
    const initialHeight = firstRow.getBoundingClientRect().height
    const initialNextTop = nextRow.getBoundingClientRect().top

    await userEvent.click(within(firstRow).getAllByRole("button").at(-1))
    await dialog.findByText(/Alex Moderator with a very long display name/)

    expect(firstRow.getBoundingClientRect().height).toBe(initialHeight)
    expect(nextRow.getBoundingClientRect().top).toBe(initialNextTop)
  },
}

const screenshotResponse: QualityModerationModeratorResponse = {
  ...response,
  guidelines: [
    {
      ...response.guidelines[0],
      guideline_id: "screenshots-just-the-app-window",
      guideline: {
        ...response.guidelines[0].guideline,
        id: "screenshots-just-the-app-window",
        category: "screenshots",
      },
    },
  ],
}

export const RetryScreenshotType: Story = {
  parameters: {
    msw: {
      handlers: [
        ...mockResponse(screenshotResponse).msw.handlers,
        http.post(
          `*/quality-moderation/${appId}/fullscreen`,
          async () => {
            await delay(500)
            return new HttpResponse(null, { status: 503 })
          },
          { once: true },
        ),
        http.post(`*/quality-moderation/${appId}/fullscreen`, ({ request }) =>
          HttpResponse.json({
            ...screenshotResponse,
            is_fullscreen_app:
              new URL(request.url).searchParams.get("is_fullscreen_app") ===
              "true",
          }),
        ),
      ],
    },
  },
  play: async () => {
    const dialog = within(await within(document.body).findByRole("dialog"))
    const windowed = await dialog.findByRole("button", {
      name: "Windowed screenshots",
      pressed: true,
    })
    const fullscreen = dialog.getByRole("button", {
      name: "Fullscreen screenshots",
    })
    await userEvent.click(fullscreen)
    await expect(fullscreen).toBeDisabled()
    await expect(windowed).toBeDisabled()
    await expect(await dialog.findByRole("alert")).toHaveTextContent(
      "Could not save screenshot type. Try again.",
    )
    await expect(windowed).toHaveAttribute("aria-pressed", "true")
    await userEvent.click(fullscreen)
    await dialog.findByRole("button", {
      name: "Fullscreen screenshots",
      pressed: true,
    })
    await expect(dialog.queryByRole("alert")).toBeNull()
    await userEvent.click(windowed)
    await dialog.findByRole("button", {
      name: "Windowed screenshots",
      pressed: true,
    })
  },
}

export const MetadataNewerThanReview: Story = {
  parameters: mockResponse(metadataChangedResponse(hoursAgo(1))),
  play: async ({ canvasElement }) => {
    const dialog = within(canvasElement.ownerDocument.body)
    await expect(
      await dialog.findByText(
        /Metadata changed .*Changed since quality review/,
      ),
    ).toBeVisible()
  },
}

export const MetadataOlderThanReview: Story = {
  parameters: mockResponse(metadataChangedResponse(hoursAgo(48))),
  play: async ({ canvasElement }) => {
    const dialog = within(canvasElement.ownerDocument.body)
    await expect(await dialog.findByText(/Metadata changed/)).toBeVisible()
    expect(
      dialog.queryByText(/Changed since quality review/),
    ).not.toBeInTheDocument()
  },
}

export const CollapsiblePreviews: Story = {
  args: {
    app: {
      ...app,
      branding: [{ type: "primary", value: "#2683c1" }],
    },
  },
  parameters: mockResponse({
    ...response,
    guidelines: [
      {
        ...response.guidelines[0],
        guideline_id: "app-icon-size",
        guideline: {
          ...response.guidelines[0].guideline,
          id: "app-icon-size",
          category: "app-icon",
        },
      },
      {
        ...response.guidelines[1],
        guideline_id: "branding-has-primary-brand-colors",
        guideline: {
          ...response.guidelines[1].guideline,
          id: "branding-has-primary-brand-colors",
          category: "branding",
        },
      },
    ],
  }),
  play: async ({ userEvent }) => {
    const dialog = within(await within(document.body).findByRole("dialog"))
    for (const name of ["Show icon", "Show branding preview"]) {
      const button = await dialog.findByRole("button", { name })
      await expect(button).toHaveAttribute("aria-expanded", "false")
      const preview = document.getElementById(
        button.getAttribute("aria-controls")!,
      )
      await expect(preview).toHaveAttribute("aria-hidden", "true")
      await userEvent.click(button)
      await expect(button).toHaveAttribute("aria-expanded", "true")
      await expect(preview).toHaveAttribute("aria-hidden", "false")
      await userEvent.keyboard("{Enter}")
      await expect(button).toHaveAttribute("aria-expanded", "false")
      await expect(preview).toHaveAttribute("aria-hidden", "true")
    }
  },
}

export const ReadOnlyResults: Story = {
  args: { mode: "readOnly" },
  parameters: {
    msw: {
      handlers: [
        http.get(`*/quality-moderation/${appId}`, () =>
          HttpResponse.json({
            ...response,
            guidelines: [
              response.guidelines[0],
              { ...response.guidelines[1], passed: false },
              {
                ...response.guidelines[0],
                guideline_id: "app-name-just-the-name",
                guideline: {
                  ...response.guidelines[0].guideline,
                  id: "app-name-just-the-name",
                  category: "app-name",
                },
                passed: null,
              },
            ],
          }),
        ),
      ],
    },
  },
  play: async () => {
    const dialog = within(await within(document.body).findByRole("dialog"))
    for (const name of [
      "Passed: No trademark violations (name or icon)",
      "Not passed: Runtime not end-of-life",
      "Pending: Just the name",
    ]) {
      await expect(await dialog.findByRole("button", { name })).toBeVisible()
    }
  },
}

export const MissingMetadataTimestamp: Story = {
  play: async ({ canvasElement }) => {
    const dialog = within(canvasElement.ownerDocument.body)
    await dialog.findByText(/Alex Moderator/)
    expect(dialog.queryByText(/Metadata changed/)).not.toBeInTheDocument()
  },
}

export const AutomatedCheckDoesNotClearStaleReview: Story = {
  parameters: mockResponse({
    ...response,
    guidelines: [
      {
        ...response.guidelines[0],
        guideline_id: "app-name-just-the-name",
        guideline: {
          ...response.guidelines[0].guideline,
          id: "app-name-just-the-name",
          category: "app-name",
        },
        updated_at: hoursAgo(120),
      },
      {
        ...response.guidelines[1],
        guideline_id: "app-name-not-too-long",
        guideline: {
          ...response.guidelines[1].guideline,
          id: "app-name-not-too-long",
          category: "app-name",
          read_only: true,
        },
        updated_at: hoursAgo(24),
      },
    ],
    metadata_changed_at: { "app-name": hoursAgo(72) },
  }),
  play: MetadataNewerThanReview.play,
}

const passAllPosts: string[] = []
const passed = new Set<string>()
const [first, second] = response.guidelines

export const PartialPassAll: Story = {
  beforeEach: () => {
    passAllPosts.length = 0
    passed.clear()
  },
  parameters: {
    msw: {
      handlers: [
        http.get(`*/quality-moderation/${appId}/moderator`, () =>
          HttpResponse.json({
            ...response,
            guidelines: [
              ...response.guidelines.map((item) => ({
                ...item,
                passed: passed.has(item.guideline_id),
                updated_by: passed.has(item.guideline_id) ? "Reviewer" : null,
              })),
              {
                ...first,
                guideline_id: "app-name-not-too-long",
                guideline: {
                  ...first.guideline,
                  id: "app-name-not-too-long",
                  category: "app-name",
                  read_only: true,
                },
              },
            ],
          }),
        ),
        http.post(`*/quality-moderation/${appId}`, async ({ request }) => {
          const { guideline_id } = (await request.json()) as {
            guideline_id: string
          }
          const fail =
            guideline_id === second.guideline_id &&
            !passAllPosts.includes(guideline_id)
          passAllPosts.push(guideline_id)
          if (fail) {
            return new HttpResponse(null, { status: 503 })
          }
          await delay(400)
          passed.add(guideline_id)
          return HttpResponse.json(response)
        }),
      ],
    },
  },
  play: async () => {
    const dialog = within(await within(document.body).findByRole("dialog"))
    const passAll = await dialog.findByRole("button", { name: "Pass all" })
    await userEvent.click(passAll)
    await expect(passAll).toBeDisabled()
    await expect(await dialog.findByRole("alert")).toHaveTextContent(
      "Some checks could not be updated.",
    )
    await expect(dialog.getByText(/Edited by Reviewer/)).toBeVisible()
    await userEvent.click(
      dialog.getByRole("button", { name: "Retry failed checks" }),
    )
    await dialog.findByRole("button", { name: "Pass all" })
    await expect(dialog.getAllByText(/Edited by Reviewer/)).toHaveLength(2)
    await expect(dialog.queryByRole("alert")).toBeNull()
    await expect([...passAllPosts].sort()).toEqual(
      [first.guideline_id, second.guideline_id, second.guideline_id].sort(),
    )
  },
}

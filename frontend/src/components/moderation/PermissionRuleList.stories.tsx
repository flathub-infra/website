import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { http, HttpResponse } from "msw"
import { useState } from "react"
import { expect, userEvent, waitFor, within } from "storybook/test"
import type { PermissionRuleEntry, PermissionRulePreview } from "src/codegen"
import PermissionRuleList from "./PermissionRuleList"

const rules: PermissionRuleEntry[] = [
  {
    id: 1,
    decision: "approved",
    expression: 'session.grant("org.kde.StatusNotifierWatcher", "talk")',
    rationale:
      "Registering tray icons through org.kde.StatusNotifierWatcher is considered safe.",
    enabled: true,
    updated_at: "2026-10-24T19:21:00.000000",
    updated_by_name: "Bartłomiej Piotrowski",
  },
  {
    id: 2,
    decision: "rejected",
    expression: 'session.grant("org.freedesktop.Notifications", "talk")',
    rationale:
      "Use the notifications portal instead of accessing org.freedesktop.Notifications directly.",
    enabled: true,
    updated_at: "2026-10-24T19:22:00.000000",
    updated_by_name: "Bartłomiej Piotrowski",
  },
  {
    id: 3,
    decision: "approved",
    expression: 'filesystems.move("~/.config/", "xdg-config/")',
    rationale: "Allow this exact filesystem move.",
    enabled: true,
    updated_at: "2026-10-24T19:23:00.000000",
    updated_by_name: "Bartłomiej Piotrowski",
  },
  {
    id: 4,
    decision: "approved",
    expression: 'session.upgrade("org.freedesktop.Notifications", "talk")',
    rationale: "Allow upgrading this bus permission to talk.",
    enabled: true,
    updated_at: "2026-10-24T19:24:00.000000",
    updated_by_name: "Bartłomiej Piotrowski",
  },
  {
    id: 5,
    decision: "rejected",
    expression: 'filesystems.grant("xdg-run/pipewire-0:ro")',
    rationale: "Keep this grant under moderator review.",
    enabled: false,
    updated_at: "2026-10-24T19:25:00.000000",
    updated_by_name: "Bartłomiej Piotrowski",
  },
  {
    id: 6,
    decision: "approved",
    expression:
      'devices.group([], ["all", "if:all:!has-input-device", "input"], [])',
    rationale:
      "Allow this ordered Jellyfin device delta while preserving unchanged dri access.",
    enabled: true,
    updated_at: "2026-10-24T19:26:00.000000",
    updated_by_name: "Bartłomiej Piotrowski",
  },
  {
    id: 7,
    decision: "approved",
    expression:
      'session.upgrade("org.mpris.MediaPlayer2." + app_id + ".*", "own")',
    rationale: "Allow apps to own their MPRIS bus name.",
    enabled: true,
    updated_at: "2026-10-24T19:27:00.000000",
    updated_by_name: "Bartłomiej Piotrowski",
  },
]

const preview: PermissionRulePreview = {
  pending: [
    { assessment_id: 5468, app_id: "xyz.nokarin.aqloss", decision: "approved" },
    {
      assessment_id: 5473,
      app_id: "com.ktechpit.omnidict",
      decision: "approved",
    },
  ],
  conflicts: [
    {
      assessment_id: 3785,
      app_id: "com.jetbrains.Rider",
      decision: "rejected",
      decision_id: 13,
      moderator_decision: "approved",
    },
  ],
}

const handlers = (items: PermissionRuleEntry[]) => [
  http.get("*/moderation/permission-rules", () => HttpResponse.json(items)),
  http.post("*/moderation/permission-rules/preview", () =>
    HttpResponse.json(preview),
  ),
  http.post("*/moderation/permission-rules/apply", () =>
    HttpResponse.json(preview.pending),
  ),
  http.put("*/moderation/permission-rules/:id", async ({ request, params }) =>
    HttpResponse.json({
      ...rules.find((rule) => rule.id === Number(params.id)),
      ...((await request.json()) as object),
    }),
  ),
  http.post("*/moderation/permission-rules", () =>
    HttpResponse.json(rules[0], { status: 201 }),
  ),
]

const meta = {
  title: "Moderation/Permission rules",
  component: PermissionRuleList,
  parameters: {
    layout: "fullscreen",
    nextjs: { appDirectory: true },
    msw: { handlers: handlers(rules) },
  },
  decorators: [
    (Story) => {
      const [client] = useState(
        () =>
          new QueryClient({ defaultOptions: { queries: { retry: false } } }),
      )
      return (
        <QueryClientProvider client={client}>
          <div className="min-h-screen bg-flathub-lotion dark:bg-flathub-dark-gunmetal">
            <div className="mx-auto max-w-7xl px-4 sm:px-8">
              <Story />
            </div>
          </div>
        </QueryClientProvider>
      )
    },
  ],
} satisfies Meta<typeof PermissionRuleList>
export default meta
type Story = StoryObj<typeof meta>

export const Light: Story = { globals: { theme: "light" } }
export const Dark: Story = { globals: { theme: "dark" } }
export const Empty: Story = {
  parameters: { msw: { handlers: handlers([]) } },
}
const typeExpression = async (
  dialog: ReturnType<typeof within>,
  expression: string,
) => {
  await userEvent.click(dialog.getByLabelText("Expression"))
  await userEvent.paste(expression)
}

export const SaveNeedsPreview: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(
      await canvas.findByRole("button", { name: "New rule" }),
    )
    const dialog = within(await within(document.body).findByRole("dialog"))
    await typeExpression(dialog, 'filesystems.grant("xdg-run/pipewire-0:ro")')
    await userEvent.type(dialog.getByLabelText("Rationale"), "Fine.")
    await expect(dialog.getByRole("button", { name: "Save" })).toBeDisabled()
    await userEvent.click(dialog.getByRole("button", { name: "Preview" }))
    await expect(
      await dialog.findByText(
        "1 moderator decision disagrees with these rules.",
      ),
    ).toBeInTheDocument()
    await expect(
      dialog.getByRole("button", { name: "Save despite conflicts" }),
    ).toBeEnabled()
  },
}

export const EditExpression: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(
      await canvas.findByRole("button", {
        name: 'Edit rule filesystems.move("~/.config/", "xdg-config/")',
      }),
    )
    const dialog = within(await within(document.body).findByRole("dialog"))
    await expect(dialog.getByLabelText("Expression")).toHaveValue(
      'filesystems.move("~/.config/", "xdg-config/")',
    )
    await userEvent.clear(dialog.getByLabelText("Expression"))
    await expect(dialog.getByRole("button", { name: "Preview" })).toBeDisabled()
    await typeExpression(dialog, 'filesystems.move("~/.cache/", "xdg-cache/")')
    await userEvent.click(dialog.getByRole("button", { name: "Preview" }))
    await expect(
      await dialog.findByRole("button", { name: "Save despite conflicts" }),
    ).toBeEnabled()
  },
}

export const InvalidExpression: Story = {
  parameters: {
    msw: {
      handlers: [
        http.post("*/moderation/permission-rules/preview", () =>
          HttpResponse.json(
            { detail: "Assessment 123: expected a string, got 1" },
            { status: 422 },
          ),
        ),
        ...handlers(rules),
      ],
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(
      await canvas.findByRole("button", { name: "New rule" }),
    )
    const dialog = within(await within(document.body).findByRole("dialog"))
    await typeExpression(dialog, "filesystems.grant(1)")
    await userEvent.type(dialog.getByLabelText("Rationale"), "Fine.")
    await userEvent.click(dialog.getByRole("button", { name: "Preview" }))
    await expect(
      await dialog.findByText("Assessment 123: expected a string, got 1"),
    ).toBeInTheDocument()
    await expect(
      dialog.getByLabelText("Expression"),
    ).toHaveAccessibleDescription("Assessment 123: expected a string, got 1")
  },
}

export const DuplicateRule: Story = {
  parameters: {
    msw: {
      handlers: [
        http.post("*/moderation/permission-rules", () =>
          HttpResponse.json({ detail: "rule_exists" }, { status: 409 }),
        ),
        ...handlers(rules),
      ],
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(
      await canvas.findByRole("button", { name: "New rule" }),
    )
    const dialog = within(await within(document.body).findByRole("dialog"))
    await typeExpression(dialog, rules[0].expression)
    await userEvent.type(dialog.getByLabelText("Rationale"), "Fine.")
    await userEvent.click(dialog.getByRole("button", { name: "Preview" }))
    await userEvent.click(
      await dialog.findByRole("button", { name: "Save despite conflicts" }),
    )
    await expect(await dialog.findByRole("alert")).toHaveTextContent(
      /rule.*exists/i,
    )
    await expect(dialog.getByLabelText("Expression")).not.toBeInvalid()
  },
}

export const CreateRule: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(
      await canvas.findByRole("button", { name: "New rule" }),
    )
    const dialogElement = await within(document.body).findByRole("dialog")
    const dialog = within(dialogElement)
    await typeExpression(
      dialog,
      'devices.group([], ["all", "if:all:!has-input-device", "input"], [])',
    )
    await userEvent.type(
      dialog.getByLabelText("Rationale"),
      "Preserve unchanged dri access for Jellyfin.",
    )
    await userEvent.click(dialog.getByRole("button", { name: "Preview" }))
    await userEvent.click(
      await dialog.findByRole("button", { name: "Save despite conflicts" }),
    )
    await waitFor(() => expect(dialogElement).not.toBeInTheDocument())
  },
}

import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { http, HttpResponse } from "msw"
import { expect, fn, spyOn, within } from "storybook/test"
import { UserDispatchContext } from "src/context/user-info"
import ReauthDialog from "./ReauthDialog"

const meta = {
  title: "Components/ReauthDialog",
  component: ReauthDialog,
  args: { shown: true, onCancelled: fn(), onReauthenticated: fn() },
  parameters: { nextjs: { appDirectory: true } },
  decorators: [
    (Story) => (
      <UserDispatchContext value={fn()}>
        <Story />
      </UserDispatchContext>
    ),
  ],
} satisfies Meta<typeof ReauthDialog>

export default meta
type Story = StoryObj<typeof meta>

const methods = [
  http.get("*/auth/login", () => HttpResponse.json([])),
  http.get("*/auth/passkeys", () =>
    HttpResponse.json({
      credentials: [
        { id: 1, name: "Security key", created_at: "2024-01-01T00:00:00Z" },
      ],
    }),
  ),
]

const options = "*/auth/passkeys/reauthentication/options"

export const Canceled: Story = {
  parameters: {
    msw: {
      handlers: [
        ...methods,
        http.post(options, () =>
          HttpResponse.json({
            challenge_id: "example",
            options: { challenge: "AQID" },
          }),
        ),
      ],
    },
  },
  beforeEach: () => {
    const get = spyOn(navigator.credentials, "get").mockRejectedValue(
      new DOMException("Canceled", "NotAllowedError"),
    )
    return () => get.mockRestore()
  },
  play: async ({ userEvent }) => {
    const dialog = within(await within(document.body).findByRole("dialog"))
    await userEvent.click(
      await dialog.findByRole("button", { name: "Log in with a passkey" }),
    )
    const status = await dialog.findByRole("status")
    await expect(status).toHaveTextContent(
      "Passkey sign-in was canceled or timed out.",
    )
    await expect(status).toHaveClass("text-foreground")
  },
}

export const Unavailable: Story = {
  parameters: {
    msw: {
      handlers: [
        ...methods,
        http.post(options, () => new HttpResponse(null, { status: 503 })),
      ],
    },
  },
  play: async ({ userEvent }) => {
    const dialog = within(await within(document.body).findByRole("dialog"))
    await userEvent.click(
      await dialog.findByRole("button", { name: "Log in with a passkey" }),
    )
    const status = await dialog.findByRole("status")
    await expect(status).toHaveTextContent(
      "Passkeys are temporarily unavailable.",
    )
    await expect(status).toHaveClass("text-error-text")
  },
}

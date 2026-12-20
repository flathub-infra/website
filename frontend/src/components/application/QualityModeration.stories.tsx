import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { delay, http, HttpResponse } from "msw"
import { Permission, type DesktopAppstream, type UserInfo } from "src/codegen"
import { UserContext } from "src/context/user-info"
import { expect, fn, waitFor, within } from "storybook/test"
import { QualityModeration } from "./QualityModeration"

const app = { id: "org.example.QualityDemo" } as DesktopAppstream
const info: UserInfo = {
  invite_code: "quality-demo",
  default_account: { provider: "github", login: "moderator" },
  auths: {},
  permissions: [Permission["quality-moderation"]],
  accepted_publisher_agreement_at: null,
}

const meta = {
  title: "Components/Application/QualityModeration",
  component: QualityModeration,
  parameters: { layout: "fullscreen", nextjs: { appDirectory: true } },
  args: { app, isQualityModalOpen: false, setIsQualityModalOpen: fn() },
  decorators: [
    (Story, { parameters }) => (
      <UserContext value={{ loading: false, info: parameters.user ?? info }}>
        <Story />
      </UserContext>
    ),
  ],
} satisfies Meta<typeof QualityModeration>

export default meta
type Story = StoryObj<typeof meta>

export const ServerError: Story = {
  parameters: {
    msw: {
      handlers: [
        http.get(`*/quality-moderation/${app.id}/status`, () =>
          HttpResponse.json({ detail: "Not Found" }, { status: 404 }),
        ),
      ],
    },
  },
  play: async ({ canvas }) => {
    await expect(await canvas.findByRole("alert")).toHaveTextContent(
      "Server Error",
    )
  },
}

const pendingStatus = {
  passes: false,
  unrated: 1,
  passed: 0,
  not_passed: 0,
  last_updated: null,
  review_requested_at: null,
}

export const RequestReviewError: Story = {
  parameters: {
    user: { ...info, permissions: [], dev_flatpaks: [app.id] },
    msw: {
      handlers: [
        http.get(`*/quality-moderation/${app.id}/status`, () =>
          HttpResponse.json(pendingStatus),
        ),
        http.post(`*/quality-moderation/${app.id}/request-review`, async () => {
          await delay(500)
          return new HttpResponse(null, { status: 503 })
        }),
      ],
    },
  },
  play: async ({ canvas, userEvent }) => {
    await canvas.findByText("App data review pending")
    const request = { name: "Request Review" }
    await userEvent.click(canvas.getByRole("button", request))
    const body = within(document.body)
    const dialog = within(await body.findByRole("dialog"))
    const submit = dialog.getByRole("button", request)
    await userEvent.click(submit)
    await expect(submit).toBeDisabled()
    await expect(await dialog.findByRole("alert")).toHaveTextContent(
      "Could not request a review. Try again.",
    )
    await expect(submit).toBeEnabled()
    await userEvent.click(dialog.getByRole("button", { name: "Cancel" }))
    await waitFor(() => expect(body.queryByRole("dialog")).toBeNull())
    await userEvent.click(canvas.getByRole("button", request))
    const reopened = within(await body.findByRole("dialog"))
    await expect(reopened.queryByRole("alert")).toBeNull()
  },
}

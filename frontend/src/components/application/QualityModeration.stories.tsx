import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { http, HttpResponse } from "msw"
import { Permission, type DesktopAppstream, type UserInfo } from "src/codegen"
import { UserContext } from "src/context/user-info"
import { expect, fn } from "storybook/test"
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
    (Story) => (
      <UserContext value={{ loading: false, info }}>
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

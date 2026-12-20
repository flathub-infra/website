import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { http, HttpResponse } from "msw"
import { expect, within } from "storybook/test"
import { Permission } from "src/codegen"
import { UserContext } from "src/context/user-info"
import withMockAppRouter from "../../../../../.storybook/withMockAppRouter"
import DirectUploadsClient from "./direct-uploads-client"

const meta = {
  title: "Admin/Direct uploads",
  component: DirectUploadsClient,
  parameters: { layout: "fullscreen", nextjs: { appDirectory: true } },
  decorators: [
    withMockAppRouter,
    (Story) => (
      <UserContext
        value={{
          loading: false,
          info: {
            displayname: "Admin",
            permissions: [Permission["modify-users"]],
            invite_code: "demo",
            accepted_publisher_agreement_at: null,
            default_account: { login: "demo", provider: "github" },
            auths: {},
          },
        }}
      >
        <Story />
      </UserContext>
    ),
  ],
} satisfies Meta<typeof DirectUploadsClient>

export default meta

const fail = () => new HttpResponse(null, { status: 500 })

export const UpdateErrors: StoryObj<typeof meta> = {
  parameters: {
    msw: {
      handlers: [
        http.get("*/direct-upload-apps", () =>
          HttpResponse.json([
            {
              app_id: "org.example.Platform",
              archived: false,
              maintainers: [
                { id: 1, display_name: "Alex", is_primary: true },
                { id: 2, display_name: "Sam", is_primary: false },
              ],
              scope: {
                prefixes: ["org.example.Platform"],
                extra_ids: [],
                repos: ["stable"],
              },
            },
          ]),
        ),
        http.post("*/direct-upload-apps", fail),
        http.patch("*/direct-upload-apps/:appId/scope", fail),
        http.post("*/direct-upload-apps/:appId/maintainers", fail),
        http.post(
          "*/direct-upload-apps/:appId/maintainers/:id/set-primary",
          fail,
        ),
        http.delete("*/direct-upload-apps/:appId/maintainers/:id", fail),
      ],
    },
  },
  play: async ({ canvas, userEvent }) => {
    const click = async (name: string) =>
      userEvent.click(await canvas.findByRole("button", { name }))
    await userEvent.type(canvas.getByLabelText("App ID"), "org.example.App")
    await userEvent.type(
      canvas.getByLabelText("Primary maintainer user ID"),
      "1",
    )
    await click("Switch to direct upload")
    await userEvent.type(
      await canvas.findByLabelText("Add maintainer user ID"),
      "3",
    )
    await click("Add")
    await click("Edit scope")
    await click("Save")
    for (const message of [
      "Failed to switch app to direct upload.",
      "Failed to update maintainers.",
      "Failed to update scope.",
    ]) {
      await expect(await canvas.findByText(message)).toHaveAttribute(
        "role",
        "alert",
      )
    }
  },
}

export const RemoveMaintainerError: StoryObj<typeof meta> = {
  parameters: UpdateErrors.parameters,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Remove" }))
    const dialog = within(await within(document.body).findByRole("dialog"))
    await userEvent.click(dialog.getByRole("button", { name: "Remove" }))
    await expect(await dialog.findByRole("alert")).toHaveTextContent(
      "Failed to update maintainers.",
    )
  },
}

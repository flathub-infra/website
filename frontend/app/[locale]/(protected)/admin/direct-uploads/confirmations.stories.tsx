import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { http, HttpResponse } from "msw"
import { expect, waitFor, within } from "storybook/test"
import { Permission } from "src/codegen"
import { UserContext } from "src/context/user-info"
import withMockAppRouter from "../../../../../.storybook/withMockAppRouter"
import DirectUploadsClient from "./direct-uploads-client"

const fail = () => new HttpResponse(null, { status: 500 })

const meta = {
  title: "Admin/Direct uploads/Confirmations",
  component: DirectUploadsClient,
  parameters: {
    layout: "fullscreen",
    nextjs: { appDirectory: true },
    msw: {
      handlers: [
        http.get("*/direct-upload-apps", () =>
          HttpResponse.json([
            {
              app_id: "org.example.App",
              archived: false,
              maintainers: [],
              scope: null,
            },
            {
              app_id: "org.example.Old",
              archived: true,
              maintainers: [],
              scope: null,
            },
          ]),
        ),
        http.post("*/direct-upload-apps/:appId/revoke-tokens", fail),
        http.post("*/direct-upload-apps/:appId/archive", fail),
        http.post("*/direct-upload-apps/:appId/unarchive", fail),
        http.delete("*/direct-upload-apps/:appId", fail),
      ],
    },
  },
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

function failedConfirmation(action: string): StoryObj<typeof meta> {
  return {
    play: async ({ canvas, userEvent }) => {
      if (action === "Unarchive") {
        await userEvent.click(await canvas.findByText("Archived apps"))
      }
      const buttons = await canvas.findAllByRole("button", { name: action })
      await userEvent.click(
        buttons.find((button) => !button.hasAttribute("disabled"))!,
      )
      const dialog = within(await within(document.body).findByRole("dialog"))
      const submit = dialog.getByRole("button", { name: action })
      if (action === "Archive") {
        await expect(submit).toBeDisabled()
        await userEvent.type(
          dialog.getByLabelText("End-of-life message"),
          "Retired",
        )
        await userEvent.type(
          dialog.getByLabelText(/rebase app ID/),
          "org.example.New",
        )
      }
      await userEvent.click(submit)
      await waitFor(() => expect(dialog.getByRole("alert")).toBeVisible())
      await expect(submit).toBeEnabled()
      if (action === "Archive") {
        await expect(dialog.getByLabelText("End-of-life message")).toHaveValue(
          "Retired",
        )
        await expect(dialog.getByLabelText(/rebase app ID/)).toHaveValue(
          "org.example.New",
        )
      }
    },
  }
}

export const RevokeError = failedConfirmation("Revoke all tokens")
export const ArchiveError = failedConfirmation("Archive")
export const UnarchiveError = failedConfirmation("Unarchive")
export const SwitchOffError = failedConfirmation("Switch off direct upload")

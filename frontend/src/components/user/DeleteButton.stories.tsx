import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { http, HttpResponse } from "msw"
import { expect, within } from "storybook/test"
import withMockAppRouter from "../../../.storybook/withMockAppRouter"

import DeleteButton from "./DeleteButton"
import { UserInfoProvider } from "../../context/user-info"

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: Infinity, refetchOnMount: false } },
})

const meta: Meta<typeof DeleteButton> = {
  title: "Components/User/DeleteButton",
  component: DeleteButton,
  parameters: {
    nextjs: {
      appDirectory: true,
    },
  },
  decorators: [
    withMockAppRouter,
    (Story) => (
      <QueryClientProvider client={queryClient}>
        <UserInfoProvider>
          <Story />
        </UserInfoProvider>
      </QueryClientProvider>
    ),
  ],
}

export default meta
type Story = StoryObj<typeof DeleteButton>

export const Primary: Story = {}

const prepare = http.get("*/auth/deleteuser", () =>
  HttpResponse.json({ status: "ok", token: "example" }),
)

const confirm: Story["play"] = async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Delete Account" }))
  const dialog = within(await within(document.body).findByRole("dialog"))
  const input = dialog.getByRole("textbox")
  const submit = dialog.getByRole("button", { name: "Delete Account" })
  await userEvent.type(input, "I wish to delete my accoun")
  await expect(submit).toBeDisabled()
  await userEvent.type(input, "t")
  await expect(submit).toBeEnabled()
  await expect(input).toHaveAccessibleName(/I wish to delete my account/)
  await userEvent.click(submit)
}

export const NetworkError: Story = {
  parameters: {
    msw: {
      handlers: [
        prepare,
        http.delete("*/auth/deleteuser", () => HttpResponse.error()),
      ],
    },
  },
  play: async (context) => {
    await confirm(context)
    const dialog = within(await within(document.body).findByRole("dialog"))
    await expect(await dialog.findByRole("alert")).toHaveTextContent(
      /network error/i,
    )
    await expect(
      dialog.getByRole("button", { name: "Delete Account" }),
    ).toBeEnabled()
  },
}

export const TokenMismatch: Story = {
  parameters: {
    msw: {
      handlers: [
        prepare,
        http.delete("*/auth/deleteuser", () =>
          HttpResponse.json({ detail: "token mismatch" }, { status: 403 }),
        ),
      ],
    },
  },
  play: async (context) => {
    await confirm(context)
    const dialog = within(await within(document.body).findByRole("dialog"))
    await expect(await dialog.findByRole("alert")).toHaveTextContent(
      /start again/i,
    )
    await expect(
      dialog.getByRole("button", { name: "Delete Account" }),
    ).toBeDisabled()
  },
}

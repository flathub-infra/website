import type { Meta, StoryObj } from "@storybook/nextjs-vite"

import TokenCreateDialog from "./TokenCreateDialog"
import { expect, userEvent, waitFor, within } from "storybook/test"
import React from "react"

const meta = {
  title:
    "Components/Application/AppVendingControls/OwnershipTokens/TokenCreateDialog",
  component: TokenCreateDialog,
} satisfies Meta<typeof TokenCreateDialog>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {
  decorators: [
    (Story) => (
      <div className="h-225">
        <Story />
      </div>
    ),
  ],
  args: {
    app: {
      id: "tv.abc.TestApp",
    },
    updateCallback: () => {},
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    await userEvent.click(canvas.getByRole("button", { name: "Create tokens" }))
    const screen = within(canvasElement.ownerDocument.body)
    await waitFor(() =>
      expect(
        screen.getByRole("dialog", { name: "Create tokens" }),
      ).toBeVisible(),
    )
  },
}

import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect } from "storybook/test"
import withMockAppRouter from "../../../.storybook/withMockAppRouter"

import DonationInput from "./DonationInput"

const meta = {
  title: "Components/DonationInput",
  component: DonationInput,
  decorators: [withMockAppRouter],
} satisfies Meta<typeof DonationInput>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {
  args: {
    org: "Flathub",
  },
}

export const PresetAfterInvalidAmount: Story = {
  args: Default.args,
  play: async ({ canvas, userEvent }) => {
    const input = canvas.getByRole("textbox")
    const submit = canvas.getByRole("button", { name: /make donation/i })
    await userEvent.clear(input)
    await userEvent.type(input, "0")
    await expect(submit).toBeDisabled()

    await userEvent.click(canvas.getByRole("button", { name: "$10.00" }))
    await expect(input).toHaveValue("10.00")
    await expect(submit).toBeEnabled()
  },
}

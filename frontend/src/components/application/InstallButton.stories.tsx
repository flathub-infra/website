import { Meta, StoryObj } from "@storybook/nextjs-vite"
import InstallButton from "./InstallButton"
import { expect, userEvent, within } from "storybook/test"

const meta = {
  title: "Components/InstallButton",
  component: InstallButton,
  parameters: {
    nextjs: {
      appDirectory: true,
    },
  },
} satisfies Meta<typeof InstallButton>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {
  decorators: [
    (Story) => (
      <div className="flex">
        <div className="ms-auto">
          <Story />
        </div>
      </div>
    ),
  ],
  args: {
    appId: "tv.abc.TestApp",
  },
}

export const OpenDefault: Story = {
  decorators: [
    (Story) => (
      <div className="flex">
        <div className="ms-auto">
          <Story />
        </div>
      </div>
    ),
  ],
  args: {
    appId: "tv.abc.TestApp",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    const button = canvas.getByRole("button", { name: "Manual Install" })

    await userEvent.click(button)
    await expect(button).toHaveAttribute("aria-expanded", "true")
    await expect(button).toHaveFocus()
  },
}

export const Addon: Story = {
  decorators: [
    (Story) => (
      <div className="flex">
        <div className="ms-auto">
          <Story />
        </div>
      </div>
    ),
  ],
  args: {
    appId: "tv.abc.TestApp",
    type: "addon",
  },
}

export const OpenAddon: Story = {
  decorators: [
    (Story) => (
      <div className="flex">
        <div className="ms-auto">
          <Story />
        </div>
      </div>
    ),
  ],
  args: {
    appId: "tv.abc.TestApp",
    type: "addon",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    const button = canvas.getByRole("button", { name: "Install" })

    await userEvent.click(button)
    await expect(button).toHaveAttribute("aria-expanded", "true")
    await expect(button).toHaveFocus()
  },
}

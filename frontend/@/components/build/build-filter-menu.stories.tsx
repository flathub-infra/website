import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { useState } from "react"
import { expect, userEvent, waitFor, within } from "storybook/test"
import { BuildFilterMenu } from "./build-filter-menu"

const meta = {
  title: "Components/Build/BuildFilterMenu",
  component: BuildFilterMenu<"stable" | "beta">,
} satisfies Meta<typeof BuildFilterMenu<"stable" | "beta">>

export default meta

export const Filter: StoryObj<typeof meta> = {
  args: {
    label: "Repository",
    value: "stable",
    options: ["stable", "beta"],
    labels: { stable: "Stable", beta: "Beta" },
    onChange: () => {},
  },
  render: function Render(args) {
    const [value, setValue] = useState(args.value)
    return <BuildFilterMenu {...args} value={value} onChange={setValue} />
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const trigger = canvas.getByRole("button", { name: "Repository: Stable" })
    await userEvent.tab()
    await expect(trigger).toHaveFocus()
    await userEvent.keyboard("{Enter}")
    await canvas.findByRole("menu")
    await userEvent.keyboard("{End}{Enter}")
    await expect(trigger).toHaveAccessibleName("Repository: Beta")
    await waitFor(() =>
      expect(canvas.queryByRole("menu")).not.toBeInTheDocument(),
    )
    await expect(trigger).toHaveFocus()

    await userEvent.click(trigger)
    await userEvent.click(
      await canvas.findByRole("menuitemradio", { name: "Stable" }),
    )
    await expect(trigger).toHaveAccessibleName("Repository: Stable")
    await expect(trigger).toHaveAttribute("aria-expanded", "false")
  },
}

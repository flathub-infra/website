import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { useState } from "react"
import { expect, userEvent, waitFor, within } from "storybook/test"
import { FlathubCombobox } from "./Combobox"

const items = [
  { id: 1, name: "Calendar" },
  { id: 2, name: "Calculator" },
]

export default {
  title: "Components/Combobox",
  component: FlathubCombobox,
} satisfies Meta<typeof FlathubCombobox>

export const FilterAndClear: StoryObj<typeof FlathubCombobox> = {
  render: function AppPicker() {
    const [selected, setSelected] = useState<(typeof items)[number] | null>(
      null,
    )
    return (
      <FlathubCombobox
        label="App"
        items={items}
        selectedItem={selected}
        setSelectedItem={setSelected}
      />
    )
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const input = canvas.getByRole("combobox", { name: "App" })
    await userEvent.type(input, "CUL")
    const body = within(canvasElement.ownerDocument.body)
    await userEvent.click(
      await body.findByRole("option", { name: "Calculator" }),
    )
    await expect(input).toHaveValue("Calculator")
    await userEvent.clear(input)
    await userEvent.tab()
    await waitFor(() => expect(input).toHaveValue(""))
  },
}

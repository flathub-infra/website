import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, userEvent, within } from "storybook/test"

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./select"
import React from "react"

const meta = {
  title: "Components/UI/Select",
  component: Select,
} satisfies Meta<typeof Select>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {
  args: {},
  render: function Render() {
    return (
      <Select defaultValue="test">
        <SelectTrigger className="w-[200px]">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectItem value="test">Test 1</SelectItem>
            <SelectItem value="test2">Test 2</SelectItem>
            <SelectItem value="test3">test 3</SelectItem>
          </SelectGroup>
        </SelectContent>
      </Select>
    )
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const trigger = canvas.getByRole("combobox")
    await expect(trigger).toHaveTextContent("Test 1")
    await userEvent.tab()
    await expect(trigger).toHaveFocus()
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{Enter}")
    await expect(trigger).toHaveTextContent("Test 2")
    await expect(trigger).toHaveFocus()

    await userEvent.click(trigger)
    await userEvent.click(canvas.getByRole("option", { name: "Test 1" }))
    await expect(trigger).toHaveTextContent("Test 1")
    await expect(trigger).toHaveAttribute("aria-expanded", "false")
  },
}

export const TitleWithDescription: Story = {
  args: {},
  render: function Render() {
    const [value, setValue] = React.useState<string | null>(null)

    return (
      <Select
        value={value}
        onValueChange={setValue}
        placeholder="Select a theme"
      >
        <SelectTrigger className="w-[300px]">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectItem
              value="notes"
              description={
                <span className="text-xs opacity-75">
                  Find your new favorite note taking tool
                </span>
              }
            >
              Take Better Notes
            </SelectItem>
            <SelectItem
              value="tasks"
              description={
                <span className="text-xs opacity-75">
                  Stay on top of every task
                </span>
              }
            >
              Get Things Done
            </SelectItem>
          </SelectGroup>
        </SelectContent>
      </Select>
    )
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const page = within(canvasElement.ownerDocument.body)
    const trigger = canvas.getByRole("combobox")

    await expect(trigger).toHaveTextContent("Select a theme")
    await userEvent.click(trigger)
    await userEvent.click(
      await page.findByRole("option", {
        name: "Take Better Notes",
        description: "Find your new favorite note taking tool",
      }),
    )

    await expect(trigger).toHaveTextContent("Take Better Notes")
    await expect(trigger).not.toHaveTextContent(
      "Find your new favorite note taking tool",
    )
  },
}

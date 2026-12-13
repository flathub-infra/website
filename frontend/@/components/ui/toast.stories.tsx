import type { Meta, StoryObj } from "@storybook/nextjs-vite"

import { toast, Toaster } from "./toast"
import { expect, userEvent, waitFor, within } from "storybook/test"

const meta = {
  title: "Components/UI/Toaster",
  component: Toaster,
} satisfies Meta<typeof Toaster>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {
  render: () => (
    <div>
      <button onClick={() => toast("Hello world!")}>Click me</button>
      <Toaster />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    const button = canvas.getByRole("button")

    await userEvent.click(button)

    await waitFor(() => {
      expect(canvas.getByText("Hello world!")).toBeInTheDocument()
    })
  },
}

export const Error: Story = {
  render: () => (
    <div>
      <button onClick={() => toast.error("Hello world!")}>Click me</button>
      <Toaster />
    </div>
  ),

  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    const button = canvas.getByRole("button")

    await userEvent.click(button)

    await waitFor(() => {
      expect(canvas.getByText("Hello world!")).toBeInTheDocument()
    })
  },
}

export const Success: Story = {
  render: () => (
    <div>
      <button onClick={() => toast.success("Hello world!")}>Click me</button>
      <Toaster />
    </div>
  ),

  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    const button = canvas.getByRole("button")

    await userEvent.click(button)

    await waitFor(() => {
      expect(canvas.getByText("Hello world!")).toBeInTheDocument()
    })
  },
}

export const Info: Story = {
  render: () => (
    <div>
      <button onClick={() => toast.info("Hello world!")}>Click me</button>
      <Toaster />
    </div>
  ),

  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    const button = canvas.getByRole("button")

    await userEvent.click(button)

    await waitFor(() => {
      expect(canvas.getByText("Hello world!")).toBeInTheDocument()
    })
  },
}

import type { Meta, StoryObj } from "@storybook/nextjs-vite"

import TokenListItem from "./TokenListItem"
import { faker } from "@faker-js/faker"
import { userEvent, within } from "storybook/test"

const meta = {
  component: TokenListItem,
  title:
    "Components/Application/AppVendingControls/OwnershipTokens/TokenListItem",
} satisfies Meta<typeof TokenListItem>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {
  args: {
    appId: "tv.kodi.Kodi",
    canManage: true,
    token: {
      id: "1",
      changed: faker.date.recent().toISOString(),
      created: faker.date.past().toISOString(),
      name: "Token 1",
      state: "unredeemed",
      token: "165165",
    },
  },
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button"))
  },
}

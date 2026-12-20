import UserDetails from "./UserDetails"
import { UserInfoProvider } from "../../context/user-info"
import { faker } from "@faker-js/faker"
import { http, HttpResponse } from "msw"
import { expect } from "storybook/test"

import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import type { UserInfo, LoginMethod } from "../../codegen"

const meta: Meta<typeof UserDetails> = {
  title: "Components/User/UserDetails",
  component: UserDetails,
  parameters: {
    nextjs: {
      appDirectory: true,
    },
  },
}

export default meta
type Story = StoryObj<typeof UserDetails>

const mockLogins: LoginMethod[] = [
  { method: "github", name: "GitHub" },
  { method: "gitlab", name: "GitLab" },
  { method: "gnome", name: "GNOME" },
  { method: "kde", name: "KDE" },
]

const mockUserInfoWithGitHub: UserInfo = {
  displayname: "John Doe",
  dev_flatpaks: ["org.example.App1", "org.example.App2"],
  permissions: [],
  owned_flatpaks: ["org.example.App1"],
  invited_flatpaks: ["org.example.App3"],
  invite_code: faker.string.uuid(),
  accepted_publisher_agreement_at: new Date().toISOString(),
  default_account: {
    login: "johndoe",
    avatar: "https://avatars.githubusercontent.com/u/1234567?v=4",
    provider: "github",
  },
  auths: {
    github: {
      login: "johndoe",
      avatar: "https://avatars.githubusercontent.com/u/1234567?v=4",
      provider: "github",
    },
  },
}

const mockUserInfoWithMultipleAccounts: UserInfo = {
  displayname: "Jane Smith",
  dev_flatpaks: ["org.example.App1", "org.example.App2"],
  permissions: [],
  owned_flatpaks: ["org.example.App1"],
  invited_flatpaks: [],
  invite_code: faker.string.uuid(),
  accepted_publisher_agreement_at: new Date().toISOString(),
  default_account: {
    login: "janesmith",
    avatar: "https://avatars.githubusercontent.com/u/7654321?v=4",
    provider: "github",
  },
  auths: {
    github: {
      login: "janesmith",
      avatar: "https://avatars.githubusercontent.com/u/7654321?v=4",
      provider: "github",
    },
    gitlab: {
      login: "janesmith-gitlab",
      avatar: "https://secure.gravatar.com/avatar/abc123?s=80&d=identicon",
      provider: "gitlab",
    },
    gnome: {
      login: "janesmith-gnome",
      avatar: "https://secure.gravatar.com/avatar/def456?s=80&d=identicon",
      provider: "gnome",
    },
  },
}

export const SingleAccount: Story = {
  args: {
    logins: mockLogins,
  },
  decorators: [
    (Story: React.ComponentType) => (
      <UserInfoProvider
        userContext={{ info: mockUserInfoWithGitHub, loading: false }}
      >
        <Story />
      </UserInfoProvider>
    ),
  ],
}

export const RejectedDisplayName: Story = {
  ...SingleAccount,
  parameters: {
    msw: {
      handlers: [
        http.post("*/auth/display-name", () =>
          HttpResponse.json({}, { status: 422 }),
        ),
      ],
    },
  },
  play: async ({ canvas, userEvent }) => {
    const input = canvas.getByRole("textbox", { name: /display name/i })
    await userEvent.clear(input)
    await userEvent.type(input, "Alex")
    await userEvent.click(canvas.getByRole("button", { name: /save/i }))
    const error = await canvas.findByRole("alert")
    await expect(input).toHaveAttribute("aria-invalid", "true")
    await expect(input).toHaveAccessibleDescription(error.textContent!)
    await userEvent.type(input, " Smith")
    await expect(canvas.queryByRole("alert")).toBeNull()
    await expect(input).toHaveAttribute("aria-invalid", "false")
  },
}

export const MultipleAccounts: Story = {
  args: {
    logins: mockLogins,
  },
  decorators: [
    (Story: React.ComponentType) => (
      <UserInfoProvider
        userContext={{
          info: mockUserInfoWithMultipleAccounts,
          loading: false,
        }}
      >
        <Story />
      </UserInfoProvider>
    ),
  ],
}

export const WithAvailableLogins: Story = {
  args: {
    logins: mockLogins,
  },
  decorators: [
    (Story: React.ComponentType) => (
      <UserInfoProvider
        userContext={{ info: mockUserInfoWithGitHub, loading: false }}
      >
        <Story />
      </UserInfoProvider>
    ),
  ],
}

export const AllAccountsLinked: Story = {
  args: {
    logins: mockLogins,
  },
  decorators: [
    (Story: React.ComponentType) => (
      <UserInfoProvider
        userContext={{
          info: {
            ...mockUserInfoWithMultipleAccounts,
            auths: {
              github: {
                login: "user-github",
                avatar: "https://avatars.githubusercontent.com/u/1111111?v=4",
                provider: "github",
              },
              gitlab: {
                login: "user-gitlab",
                avatar:
                  "https://secure.gravatar.com/avatar/111?s=80&d=identicon",
                provider: "gitlab",
              },
              gnome: {
                login: "user-gnome",
                avatar:
                  "https://secure.gravatar.com/avatar/222?s=80&d=identicon",
                provider: "gnome",
              },
              kde: {
                login: "user-kde",
                avatar:
                  "https://secure.gravatar.com/avatar/333?s=80&d=identicon",
                provider: "kde",
              },
            },
          },
          loading: false,
        }}
      >
        <Story />
      </UserInfoProvider>
    ),
  ],
}

export const NotLoggedIn: Story = {
  args: {
    logins: mockLogins,
  },
  decorators: [
    (Story: React.ComponentType) => (
      <UserInfoProvider userContext={{ info: undefined, loading: false }}>
        <Story />
      </UserInfoProvider>
    ),
  ],
}

import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { useState, type ReactNode } from "react"
import { http, HttpResponse } from "msw"
import { expect, userEvent, waitFor, within } from "storybook/test"
import { getRouter } from "@storybook/nextjs-vite/navigation.mock"
import { UserContext, UserDispatchContext } from "src/context/user-info"
import type { UserInfo } from "src/codegen/model"
import ManageClient from "./manage-client"
import Header from "src/components/layout/Header"
import Footer from "src/components/layout/Footer"

const appId = "org.filezillaproject.Filezilla"
const user: UserInfo = {
  displayname: "Flathub maintainer",
  default_account: { login: "flathub-maintainer", avatar: null },
  auths: {},
  invite_code: "example-maintainer",
  accepted_publisher_agreement_at: null,
}

function Providers({
  children,
  managedAppId,
}: {
  children: ReactNode
  managedAppId: string
}) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  )
  return (
    <QueryClientProvider client={client}>
      <UserContext
        value={{
          loading: false,
          info: {
            ...user,
            dev_flatpaks: [managedAppId],
            permissions: [
              "direct-upload",
              "moderation",
              "modify-users",
              "manage-apps",
            ],
          },
        }}
      >
        <UserDispatchContext value={() => {}}>{children}</UserDispatchContext>
      </UserContext>
    </QueryClientProvider>
  )
}

const handlers = [
  http.get("*/vending/config", () =>
    HttpResponse.json({
      status: "ok",
      platforms: {},
      fee_fixed_cost: 0,
      fee_cost_percent: 0,
      fee_prefer_percent: 0,
    }),
  ),
  http.get("*/invites/:appId/developers", () =>
    HttpResponse.json({ developers: [], invites: [] }),
  ),
  http.get("*/summary/:appId", () =>
    HttpResponse.json({
      metadata: {
        runtime: "org.freedesktop.Platform/x86_64/25.08",
        runtimeIsEol: false,
      },
    }),
  ),
  http.get("*/invites/:appId", () =>
    HttpResponse.json({ is_pending: false, is_direct_upload_app: false }),
  ),
  http.get("*/moderation/apps/:appId", ({ request }) => {
    const history =
      new URL(request.url).searchParams.get("include_handled") === "true"
    return HttpResponse.json({
      requests_count: history ? 1 : 0,
      requests: history
        ? [
            {
              id: 2970,
              app_id: appId,
              request_type: "appdata",
              build_id: 180651,
              job_id: 1,
              created_at: "2025-04-25T12:00:00",
              handled_at: "2025-04-25T13:00:00",
              handled_by: "Flathub",
              is_approved: true,
              is_outdated: true,
              is_new_submission: false,
              can_open_discussion: false,
              request_data: {
                current_values: { developer_name: "" },
                keys: { developer_name: "Tim Kosse" },
              },
            },
          ]
        : [],
    })
  }),
  http.get("*/upload-tokens/:appId", () =>
    HttpResponse.json({ allowed_repos: ["beta"], tokens: [] }),
  ),
  http.get("*/verification/:appId/status", () =>
    HttpResponse.json({ verified: false }),
  ),
  http.get("*/verification/:appId/available-methods", () =>
    HttpResponse.json({
      methods: [
        { method: "website", website: "filezilla-project.org" },
        {
          method: "dns",
          dns_domain: "filezilla-project.org",
          dns_record_name: "_flathub.filezilla-project.org",
        },
      ],
    }),
  ),
  http.get("*/vendingapp/:appId/management-setup", () =>
    HttpResponse.json({
      status: "no-config",
      recommended_donation: 0,
      minimum_payment: 0,
      appshare: 50,
    }),
  ),
  http.get("*/vending/status", () =>
    HttpResponse.json({ details_submitted: false }),
  ),
]

const meta = {
  title: "Pages/Manage app",
  component: ManageClient,
  parameters: {
    layout: "fullscreen",
    nextjs: {
      appDirectory: true,
      navigation: { pathname: `/apps/manage/${appId}` },
    },
    msw: { handlers },
  },
  decorators: [
    (Story, context) => (
      <Providers managedAppId={context.args.app.id}>
        <Story />
      </Providers>
    ),
  ],
  args: {
    app: {
      id: appId,
      name: "FileZilla",
      type: "desktop",
      icon: "https://dl.flathub.org/media/org/filezillaproject/Filezilla/5160b88ed6c01ce752c9e46f86093d6e/icons/128x128/org.filezillaproject.Filezilla.png",
      bundle: { value: appId, type: "flatpak" },
      metadata: { "flathub::manifest": null },
    },
  },
} satisfies Meta<typeof ManageClient>

export default meta
type Story = StoryObj<typeof meta>

export const FullPage: Story = {
  render: (args) => (
    <div className="flex min-h-screen flex-col bg-flathub-lotion dark:bg-flathub-dark-gunmetal">
      <Header />
      <main className="pt-17">
        <ManageClient {...args} />
      </main>
      <Footer />
    </div>
  ),
}

export const RepositoryManaged: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await canvas.findByText("No changes awaiting review")
    await expect(
      canvas.queryByText("Show expired tokens"),
    ).not.toBeInTheDocument()
    await userEvent.click(canvas.getByRole("tab", { name: "Upload tokens" }))
    await expect(
      await canvas.findByText("No active upload tokens."),
    ).toBeVisible()
    await userEvent.click(canvas.getByRole("tab", { name: "Maintenance" }))
    await expect(
      await canvas.findByRole("link", { name: "Packaging repository" }),
    ).toHaveAttribute("href", `https://github.com/flathub/${appId}`)
    await userEvent.click(canvas.getByRole("tab", { name: "Reviews" }))
    await expect(
      await canvas.findByText("No changes awaiting review"),
    ).toBeVisible()
    canvas.getByRole("tab", { name: "Reviews" }).focus()
    await userEvent.keyboard("{ArrowDown}{ArrowDown}")
    await expect(
      canvas.getByRole("tabpanel", { name: "Verification" }),
    ).toBeVisible()
    await userEvent.keyboard("{ArrowUp}{ArrowUp}")
    await expect(
      canvas.getByRole("tabpanel", { name: "Reviews" }),
    ).toBeVisible()
    await userEvent.click(
      canvas.getByRole("checkbox", { name: "Include past reviews" }),
    )
    await expect(getRouter().replace).toHaveBeenCalledWith(
      `/en/apps/manage/${appId}?reviewHistory=true`,
      { scroll: false },
    )
  },
}
export const ReviewHistory: Story = {
  parameters: {
    nextjs: {
      navigation: {
        pathname: `/apps/manage/${appId}`,
        query: { reviewHistory: "true" },
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(await canvas.findByText("Tim Kosse")).toBeVisible()
    await expect(
      canvas.getByRole("checkbox", { name: "Include past reviews" }),
    ).toBeChecked()
    await userEvent.click(
      canvas.getByRole("checkbox", { name: "Include past reviews" }),
    )
    await expect(getRouter().replace).toHaveBeenCalledWith(
      `/en/apps/manage/${appId}?`,
      { scroll: false },
    )
  },
}
export const LongName: Story = {
  args: {
    app: { ...meta.args.app, name: "ExpressLRS Configurator", icon: "" },
  },
}

export const EndOfLifeRuntime: Story = {
  parameters: {
    msw: {
      handlers: [
        http.get("*/apps/:appId/checker-health", () => HttpResponse.json({})),
        http.get("*/summary/:appId", () =>
          HttpResponse.json({
            metadata: {
              runtime: "org.gnome.Platform/x86_64/47",
              runtimeIsEol: true,
            },
          }),
        ),
        ...handlers.filter(
          (handler) => handler.info.path !== "*/summary/:appId",
        ),
      ],
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const screen = within(canvasElement.ownerDocument.body)
    const warning = "This runtime is end of life"
    await expect(
      await canvas.findByRole("heading", { name: warning }),
    ).toBeVisible()
    for (const section of ["Maintenance", "Reviews"]) {
      const tab = canvas.queryByRole("tab", { name: section })
      if (tab) {
        await userEvent.click(tab)
      } else {
        await userEvent.click(
          canvas.getByRole("combobox", { name: "Manage app" }),
        )
        await userEvent.click(
          await screen.findByRole("option", { name: section }),
        )
      }
      const panel = await canvas.findByRole("tabpanel", { name: section })
      await expect(panel).toBeVisible()
      await expect(
        await canvas.findByRole("heading", { name: warning }),
      ).toBeVisible()
    }
  },
}

export const VerifiedApp: Story = {
  parameters: {
    msw: {
      handlers: [
        http.get("*/verification/:appId/status", () =>
          HttpResponse.json({ verified: true, method: "manual" }),
        ),
        ...handlers.filter(
          (handler) => handler.info.path !== "*/verification/:appId/status",
        ),
      ],
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole("tab", { name: "Verification" }))
    await expect(
      await canvas.findByRole("button", { name: "Mark as manually verified" }),
    ).toBeDisabled()
    await expect(
      canvas.getByText("Your app is currently verified by the Flathub team"),
    ).toBeVisible()
  },
}

export const OutOfRangePendingPage: Story = {
  parameters: {
    nextjs: {
      navigation: {
        pathname: `/apps/manage/${appId}`,
        query: { page: "2", source: "bookmark" },
      },
    },
    msw: {
      handlers: [
        http.get("*/moderation/apps/:appId", () =>
          HttpResponse.json({ requests: [], requests_count: 1 }),
        ),
        ...handlers.filter(
          (handler) => handler.info.path !== "*/moderation/apps/:appId",
        ),
      ],
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitFor(() =>
      expect(getRouter().replace).toHaveBeenCalledWith(
        `/en/apps/manage/${appId}?page=1&source=bookmark`,
        { scroll: false },
      ),
    )
    await expect(
      canvas.queryByText("No changes awaiting review"),
    ).not.toBeInTheDocument()
  },
}

export const OutOfRangeHistoryPage: Story = {
  parameters: {
    nextjs: {
      navigation: {
        pathname: `/apps/manage/${appId}`,
        query: { reviewHistory: "true", page: "9" },
      },
    },
    msw: {
      handlers: [
        http.get("*/moderation/apps/:appId", () =>
          HttpResponse.json({ requests: [], requests_count: 11 }),
        ),
        ...handlers.filter(
          (handler) => handler.info.path !== "*/moderation/apps/:appId",
        ),
      ],
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitFor(() =>
      expect(getRouter().replace).toHaveBeenCalledWith(
        `/en/apps/manage/${appId}?reviewHistory=true&page=2`,
        { scroll: false },
      ),
    )
    await expect(
      canvas.queryByText("No reviews to show for this app."),
    ).not.toBeInTheDocument()
  },
}
export const DirectUpload: Story = {
  parameters: {
    msw: {
      handlers: [
        http.get("*/invites/:appId", () =>
          HttpResponse.json({ is_pending: false, is_direct_upload_app: true }),
        ),
        ...handlers.filter(
          (handler) => handler.info.path !== "*/invites/:appId",
        ),
      ],
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(
      await canvas.findByRole("tab", { name: "Developers" }),
    ).toBeInTheDocument()
    await userEvent.click(canvas.getByRole("tab", { name: "Developers" }))
    const invite = await canvas.findByRole("button", {
      name: "Invite developer",
    })
    await expect(
      canvas.getAllByRole("heading", { name: "Developers" }),
    ).toHaveLength(1)
    await userEvent.click(invite)
    const dialog = within(await within(document.body).findByRole("dialog"))
    await waitFor(() =>
      expect(
        dialog.getByRole("textbox", { name: /developer's invite code/i }),
      ).toBeVisible(),
    )
    await expect(
      dialog.getByRole("link", { name: "Developer Portal" }),
    ).toHaveAttribute("href", "/en/developer-portal#invite-code")
    await userEvent.click(dialog.getByRole("button", { name: "Cancel" }))
    await waitFor(() =>
      expect(
        within(document.body).queryByRole("dialog"),
      ).not.toBeInTheDocument(),
    )
    await userEvent.click(canvas.getByRole("tab", { name: "Maintenance" }))
    await expect(
      await canvas.findByRole("link", { name: "Packaging repository" }),
    ).toHaveAttribute("href", `https://github.com/flathub/${appId}`)
  },
}

export const Runtime = {
  args: {
    app: {
      ...meta.args.app,
      id: "org.freedesktop.Sdk.Extension.node20",
      name: "Node.js 20.x",
      icon: "",
      type: "runtime",
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(
      await canvas.findByRole("tab", { name: "Maintenance" }),
    ).toBeInTheDocument()
    await expect(
      canvas.queryByRole("tab", { name: "Verification" }),
    ).not.toBeInTheDocument()
  },
} satisfies Story

export const SdkExtension: Story = {
  args: {
    ...Runtime.args,
    app: {
      ...Runtime.args.app,
      type: "addon",
    },
  },
  play: async (context) => {
    await Runtime.play(context)
    const canvas = within(context.canvasElement)
    await userEvent.click(canvas.getByRole("tab", { name: "Maintenance" }))
    await expect(
      canvas.getByRole("heading", { name: "Maintenance" }),
    ).toBeVisible()
    await expect(
      canvas.getByRole("link", { name: "Packaging repository" }),
    ).toHaveAttribute(
      "href",
      "https://github.com/flathub/org.freedesktop.Sdk.Extension.node20",
    )
  },
}

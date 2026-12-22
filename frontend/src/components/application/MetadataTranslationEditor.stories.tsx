import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { http, HttpResponse } from "msw"
import { expect, userEvent, waitFor, within } from "storybook/test"
import { type ReactNode, useState } from "react"
import MetadataTranslationEditor, {
  TranslationForm,
} from "./MetadataTranslationEditor"
import { UserContext } from "src/context/user-info"
import { Permission } from "src/codegen/model/permission"
import AppTranslations from "../../../app/[locale]/metainfo-translations/[[...language]]/workspace"
import IndexStatus from "../../../app/[locale]/metainfo-translations/index-status/status"

const meta = {
  component: TranslationForm,
  title: "Components/Application/Listing translations",
  decorators: [
    (Story, context) =>
      context.name === "Editor" || context.name === "Source Changed" ? (
        <Story />
      ) : (
        <div className="mx-auto max-w-6xl p-4">
          <Story />
        </div>
      ),
  ],
  args: {
    appId: "net.filebot.FileBot",
    source: {
      revision: "a".repeat(40),
      path: "net.filebot.FileBot.appdata.xml",
      source_url: "https://github.com/flathub/net.filebot.FileBot",
      metadata_license: "CC0-1.0",
      locale: "de",
      can_submit: true,
      units: [
        {
          id: "/component/summary",
          field: "summary",
          context: "",
          source: "Rename media files perfectly",
          translation: "",
        },
        {
          id: "/component/description/p",
          field: "description",
          context: "",
          source:
            "FileBot is a comprehensive tool for renaming and organizing your TV shows, movies, and anime collections.",
          translation:
            "FileBot ist ein umfassendes Werkzeug zum Umbenennen und Organisieren Ihrer Serien-, Film- und Anime-Sammlungen.",
          markup: true,
        },
        {
          id: "/component/name",
          field: "name",
          context: "",
          source: "FileBot",
          translation: "",
        },
        {
          id: "/component/screenshots/screenshot/caption",
          field: "caption",
          context: "1",
          source: "FileBot rename frontend",
          translation: "",
        },
        {
          id: "/component/keywords",
          field: "keywords",
          context: "",
          source: "media\nrename",
          translation: "",
        },
        {
          id: "/component/releases/release/description/p",
          field: "release",
          context: "5.3.0",
          source: "Improved movie / series / episode auto-detection",
          translation: "",
          markup: true,
        },
      ].map((unit) => ({ ...unit, version: "initial" })),
    },
  },
  parameters: {
    layout: "fullscreen",
    nextjs: { appDirectory: true },
    msw: {
      handlers: [
        http.post(
          "*/metadata-translations/:appId",
          async ({ request }): Promise<HttpResponse> => {
            const { changes } = (await request.json()) as {
              changes: Record<string, string>
            }
            return HttpResponse.json({
              url: null,
              state: "queued",
              units: meta.args.source.units.map((unit) =>
                unit.id in changes
                  ? {
                      ...unit,
                      translation: changes[unit.id],
                      version: crypto.randomUUID(),
                      last_editor_id: 42,
                    }
                  : unit,
              ),
            })
          },
        ),
      ],
    },
  },
} satisfies Meta<typeof TranslationForm>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const QueueSaveAndNext: Story = {
  args: { onNextApp: () => {} },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const skip = canvas.getByRole("button", { name: "Skip", exact: true })
    await userEvent.click(skip)
    await userEvent.click(skip)
    await userEvent.click(skip)
    await userEvent.type(canvas.getByRole("textbox"), "Dateien umbenennen")
    await userEvent.click(canvas.getByRole("button", { name: "Save and next" }))

    const first = await canvas.findByRole("textbox", {
      name: "Keyword 1 in German",
    })
    await expect(
      canvas.queryByText("Translation saved."),
    ).not.toBeInTheDocument()
    await userEvent.type(first, "Medien{Enter}")
    await expect(
      canvas.getByRole("textbox", { name: "Keyword 2 in German" }),
    ).toHaveFocus()
    await userEvent.paste("Dateien umbenennen\nSerie")
    await userEvent.keyboard("n")
    await userEvent.keyboard("{Control>}{Enter}{/Control}")
    await expect(
      await canvas.findByRole("heading", { name: /\(5\.3\.0\)$/ }),
    ).toBeVisible()
    await userEvent.click(canvas.getByRole("button", { name: "Previous text" }))
    await expect(
      canvas.getByRole("textbox", { name: "Keyword 1 in German" }),
    ).toHaveValue("Medien")
    await expect(
      canvas.getByRole("textbox", { name: "Keyword 2 in German" }),
    ).toHaveValue("Dateien umbenennen")
    await expect(
      canvas.getByRole("textbox", { name: "Keyword 3 in German" }),
    ).toHaveValue("Serien")
    const empty = canvas.getByRole("textbox", { name: "Keyword 4 in German" })
    await userEvent.click(empty)
    await userEvent.paste("\nFilme")
    await userEvent.keyboard("{Control>}a{/Control}")
    await userEvent.paste("\n")
    await expect(empty).toHaveFocus()
    const second = canvas.getByRole("textbox", { name: "Keyword 2 in German" })
    await userEvent.clear(second)
    await userEvent.clear(
      canvas.getByRole("textbox", { name: "Keyword 3 in German" }),
    )
    await expect(second).toHaveFocus()
    await userEvent.keyboard("Video")
    await expect(second).toHaveValue("Video")
  },
}

function TranslationAdmin({
  login,
  children,
}: {
  login: string
  children: ReactNode
}) {
  return (
    <UserContext
      value={{
        loading: false,
        info: {
          default_account: { login, provider: "github" },
          auths: {},
          invite_code: "",
          accepted_publisher_agreement_at: null,
          permissions: [Permission["manage-apps"]],
        },
      }}
    >
      {children}
    </UserContext>
  )
}

export const Editor: Story = {
  render: () => (
    <TranslationAdmin login="contributor">
      <MetadataTranslationEditor appId="net.filebot.FileBot" />
    </TranslationAdmin>
  ),
  parameters: {
    msw: {
      handlers: [
        http.get("*/metadata-translations/:appId", () =>
          HttpResponse.json(meta.args.source),
        ),
        ...meta.parameters.msw.handlers,
      ],
    },
  },
}

export const SourceChanged: Story = {
  render: Editor.render,
  parameters: {
    msw: {
      handlers: [
        http.get("*/metadata-translations/:appId", () =>
          HttpResponse.json(meta.args.source),
        ),
        http.post("*/metadata-translations/:appId", () =>
          HttpResponse.json({ detail: "source_changed" }, { status: 409 }),
        ),
      ],
    },
  },
}

export const RightToLeft: Story = {
  args: { source: { ...meta.args.source, locale: "ar" } },
}

export const ReturnToDraft: Story = {
  render: function Navigation(args) {
    const [open, setOpen] = useState(true)
    return (
      <>
        <button onClick={() => setOpen(!open)}>
          {open ? "Leave editor" : "Return to editor"}
        </button>
        {open && (
          <TranslationForm {...args} draftKey="storybook-return-to-draft" />
        )}
      </>
    )
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const field = canvas.getByRole("textbox", { name: "Translation in German" })
    await userEvent.clear(field)
    await userEvent.type(field, "Mein Entwurf")
    await userEvent.click(canvas.getByRole("button", { name: "Leave editor" }))
    await userEvent.click(
      canvas.getByRole("button", { name: "Return to editor" }),
    )
    await expect(
      canvas.getByRole("textbox", { name: "Translation in German" }),
    ).toHaveValue("Mein Entwurf")
  },
}

export const LanguagePicker: Story = {
  render: () => (
    <TranslationAdmin login="translator">
      <AppTranslations />
    </TranslationAdmin>
  ),
}

function renderWorkspace() {
  return (
    <TranslationAdmin login="translator">
      <AppTranslations language="de" />
    </TranslationAdmin>
  )
}

const queueHandler = http.get("*/metadata-translations/queue", () =>
  HttpResponse.json({
    apps: [
      { app_id: "net.filebot.FileBot", name: "FileBot" },
      { app_id: "org.example.Reader", name: "Reader" },
    ],
    attention: [],
    indexing: false,
  }),
)

export const TranslationWorkspace: Story = {
  render: renderWorkspace,
  parameters: {
    msw: {
      handlers: [
        queueHandler,
        http.get("*/appstream/:appId", () =>
          HttpResponse.json({ name: "FileBot", developer_name: "rednoah" }),
        ),
        http.get("*/metadata-translations/:appId", () =>
          HttpResponse.json(meta.args.source),
        ),
        ...meta.parameters.msw.handlers,
      ],
    },
  },
}

export const ListingPreview: Story = {
  ...TranslationWorkspace,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const summary = await canvas.findByRole("textbox", {
      name: "Translation in German",
    })
    await userEvent.type(summary, "Mediendateien umbenennen")
    await userEvent.click(canvas.getByRole("button", { name: "Next text" }))
    await userEvent.click(canvas.getByRole("button", { name: "Preview" }))
    const preview = await within(canvasElement.ownerDocument.body).findByRole(
      "dialog",
    )
    await waitFor(() => expect(preview).toBeVisible())
    const dialog = within(preview)
    await expect(
      dialog.getByRole("heading", { name: "Mediendateien umbenennen" }),
    ).toBeVisible()
    await expect(
      dialog.getByText(meta.args.source.units[1].translation),
    ).toBeVisible()
    await expect(dialog.getByRole("heading", { name: "FileBot" })).toBeVisible()
    await expect(dialog.getByText("media")).toBeVisible()
    await expect(preview.getBoundingClientRect().bottom).toBeLessThanOrEqual(
      canvasElement.ownerDocument.documentElement.clientHeight,
    )
  },
}

export const LanguageQueue: Story = {
  render: renderWorkspace,
  parameters: {
    msw: {
      handlers: [
        queueHandler,
        http.get("*/metadata-translations/:appId", () =>
          HttpResponse.json({
            ...meta.args.source,
            units: meta.args.source.units.slice(0, 2).reverse(),
          }),
        ),
        http.post("*/metadata-translations/:appId", async ({ request }) => {
          const { changes } = (await request.json()) as {
            changes: Record<string, string>
          }
          return HttpResponse.json({
            url: null,
            state: "queued",
            units: meta.args.source.units
              .slice(0, 2)
              .reverse()
              .map((u) => ({
                ...u,
                translation: changes[u.id] ?? u.translation,
              })),
          })
        }),
      ],
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(
      await canvas.findByRole("heading", { name: "FileBot" }),
    ).toBeVisible()
    const field = await canvas.findByRole("textbox", {
      name: "Translation in German",
    })
    await userEvent.type(field, "Mediendateien umbenennen")
    await userEvent.click(
      canvas.getByRole("button", { name: "Save and open next app" }),
    )
    await expect(
      await canvas.findByRole("heading", { name: "Reader" }),
    ).toBeVisible()
    await userEvent.click(canvas.getByRole("button", { name: "Skip app" }))
    await userEvent.click(
      await canvas.findByRole("button", { name: "Revisit skipped apps (1)" }),
    )
    await expect(
      await canvas.findByRole("heading", { name: "Reader" }),
    ).toBeVisible()
  },
}

export const TranslationIndexStatus: Story = {
  render: () => (
    <TranslationAdmin login="admin">
      <IndexStatus />
    </TranslationAdmin>
  ),
  parameters: {
    msw: {
      handlers: [
        http.get("*/metadata-translations/index-status", () =>
          HttpResponse.json({
            eligible_apps: 120,
            never_checked: 4,
            due_for_recheck: 3,
            publication_issues: [
              {
                app_id: "org.example.Reader",
                locale: "fr",
                error: "pull_request_closed",
                url: "https://github.com/flathub/org.example.Reader/pull/1",
              },
              {
                app_id: "org.example.Editor",
                locale: "de",
                error: "unsupported_metadata",
                url: null,
              },
            ],
          }),
        ),
        http.get(
          "*/metadata-translations/index-status/net.filebot.FileBot",
          () =>
            HttpResponse.json({
              eligibility: "eligible",
              disabled: false,
              checked_at: "2026-11-26T12:00:00Z",
              outcome: "indexed",
              http_status: null,
              queue_state: "listed",
              missing: 15,
            }),
        ),
      ],
    },
  },
}

export const SharedEditConflict: Story = {
  render: Editor.render,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.selectOptions(
      canvas.getByRole("combobox", { name: "Translation language" }),
      "de",
    )
    await userEvent.click(
      canvas.getByRole("button", { name: "Load translations" }),
    )
    const draft = await canvas.findByRole("textbox", {
      name: "Translation in German",
    })
    await userEvent.type(draft, "Mein Entwurf")
    await userEvent.click(canvas.getByRole("button", { name: "Save and next" }))
    await expect(await canvas.findByText("Gemeinsam umbenennen")).toBeVisible()
    await expect(draft).toHaveValue("Mein Entwurf")
    await userEvent.click(
      canvas.getByRole("button", { name: "Keep editing my draft" }),
    )
    await userEvent.click(canvas.getByRole("button", { name: "Save and next" }))
    await expect(await canvas.findByText("Text 2 of 6")).toBeVisible()
    await expect(
      canvas.queryByText("Translation saved."),
    ).not.toBeInTheDocument()
  },
  parameters: {
    msw: {
      handlers: [
        http.get("*/metadata-translations/:appId", () =>
          HttpResponse.json(meta.args.source),
        ),
        http.post(
          "*/metadata-translations/:appId",
          () =>
            HttpResponse.json(
              {
                detail: {
                  code: "text_conflict",
                  unit: {
                    ...meta.args.source.units[0],
                    translation: "Gemeinsam umbenennen",
                    version: "other-save",
                    last_editor_id: 43,
                  },
                },
              },
              { status: 409 },
            ),
          { once: true },
        ),
        ...meta.parameters.msw.handlers,
      ],
    },
  },
}

export const Queued: Story = {
  render: Editor.render,
  parameters: {
    msw: {
      handlers: [
        http.get("*/metadata-translations/:appId", () =>
          HttpResponse.json({ ...meta.args.source, batch_state: "queued" }),
        ),
        ...meta.parameters.msw.handlers,
      ],
    },
  },
}

export const PublicationFailed: Story = {
  render: Editor.render,
  parameters: {
    msw: {
      handlers: [
        http.get(
          "*/metadata-translations/:appId",
          () =>
            HttpResponse.json({
              ...meta.args.source,
              batch_state: "failed",
              batch_error: "source_changed",
              can_submit: false,
            }),
          { once: true },
        ),
        ...meta.parameters.msw.handlers,
      ],
    },
  },
}

export const Recovered: Story = {
  render: function RecoveredForm(args) {
    const [items, setItems] = useState(args.source.previous_translations)
    return (
      <TranslationForm
        {...args}
        source={{ ...args.source, previous_translations: items }}
        review
        onReviewed={async (history) => setItems(history)}
      />
    )
  },
  parameters: {
    msw: {
      handlers: [
        http.post(
          "*/metadata-translations/:appId/dismiss",
          async ({ request }) => {
            const item = (await request.json()) as Record<string, unknown>
            return HttpResponse.json([{ ...item, reviewed: true }])
          },
        ),
        ...meta.parameters.msw.handlers,
      ],
    },
  },
  args: {
    source: {
      ...meta.args.source,
      previous_translations: [
        {
          ...meta.args.source.units[0],
          translation: "Mediendateien perfekt umbenennen",
        },
      ],
    },
  },
}

export const PullRequestClosed: Story = {
  render: Editor.render,
  parameters: {
    msw: {
      handlers: [
        http.get(
          "*/metadata-translations/:appId",
          () =>
            HttpResponse.json({
              ...meta.args.source,
              batch_state: "failed",
              batch_error: "pull_request_closed",
              can_submit: false,
              pull_request_url:
                "https://github.com/flathub/net.filebot.FileBot/pull/1",
            }),
          { once: true },
        ),
        ...meta.parameters.msw.handlers,
      ],
    },
  },
}

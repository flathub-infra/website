import { FunctionComponent, type JSX } from "react"

import { useTranslations } from "next-intl"
import clsx from "clsx"
import React from "react"
import { useMatomo } from "@mitresthen/matomo-tracker-react"
import { ProjectUrl } from "src/types/ProjectUrl"
import { appstreamUrl, packagingLink } from "./appstream-url"
import {
  Code2Icon,
  CodeIcon,
  ExternalLinkIcon,
  FlagIcon,
  GlobeIcon,
  InboxIcon,
  LanguagesIcon,
  LifeBuoyIcon,
  MessagesSquareIcon,
  WrenchIcon,
} from "lucide-react"
import { GetAppstreamAppstreamAppIdGet200 } from "src/codegen"

interface Props {
  app: Pick<GetAppstreamAppstreamAppIdGet200, "id" | "urls"> & {
    metadata?: Pick<
      GetAppstreamAppstreamAppIdGet200["metadata"],
      | "flathub::manifest"
      | "flathub::direct_upload"
      | "flathub::verification::verified"
    >
  }
}

const Links: FunctionComponent<Props> = ({ app }) => {
  const t = useTranslations()
  const { trackEvent } = useMatomo()

  const links: {
    content: { text: string; trackAsEvent: ProjectUrl }
    icon: JSX.Element
    name: string
  }[] = []

  if (app.urls?.homepage) {
    links.push({
      content: {
        text: appstreamUrl(app.urls.homepage),
        trackAsEvent: "Homepage",
      },
      icon: <GlobeIcon />,
      name: t("project-website"),
    })
  }

  if (app.urls?.contact) {
    links.push({
      content: {
        text: appstreamUrl(app.urls.contact, true),
        trackAsEvent: "Contact",
      },
      icon: <InboxIcon />,
      name: t("contact"),
    })
  }

  if (app.urls?.help) {
    links.push({
      content: {
        text: appstreamUrl(app.urls.help),
        trackAsEvent: "Help",
      },
      icon: <LifeBuoyIcon />,
      name: t("help"),
    })
  }

  if (app.urls?.faq) {
    links.push({
      content: {
        text: appstreamUrl(app.urls.faq),
        trackAsEvent: "Faq",
      },
      icon: <MessagesSquareIcon />,
      name: t("frequently-asked-questions"),
    })
  }

  if (app.urls?.translate) {
    links.push({
      content: {
        text: appstreamUrl(app.urls.translate),
        trackAsEvent: "Translate",
      },
      icon: <LanguagesIcon />,
      name: t("contribute-translations"),
    })
  }

  links.push({
    content: {
      text:
        (app.metadata?.["flathub::verification::verified"] ||
        app.metadata?.["flathub::direct_upload"]
          ? appstreamUrl(app.urls?.bugtracker)
          : undefined) ?? `https://github.com/flathub/${app.id}/issues`,
      trackAsEvent: "Bugtracker",
    },
    icon: <FlagIcon />,
    name: t("report-an-issue"),
  })

  if (app.urls?.vcs_browser) {
    links.push({
      content: {
        text: appstreamUrl(app.urls.vcs_browser),
        trackAsEvent: "VCS_Browser",
      },
      icon: <Code2Icon />,
      name: t("vcs_browser"),
    })
  }

  if (app.urls?.contribute) {
    links.push({
      content: {
        text: appstreamUrl(app.urls.contribute),
        trackAsEvent: "Contribute",
      },
      icon: <WrenchIcon />,
      name: t("contribute"),
    })
  }

  links.push({
    content: {
      text: packagingLink(
        app.id,
        app.metadata?.["flathub::direct_upload"]
          ? app.metadata?.["flathub::manifest"]
          : undefined,
      ).href,
      trackAsEvent: "Manifest",
    },
    icon: <CodeIcon />,
    name: t("manifest"),
  })

  const visibleLinks = links.filter((link) => link.content.text)
  const middle = Math.ceil(visibleLinks.length / 2)

  return (
    <div className="@container">
      <div className="grid items-start rounded-xl bg-flathub-white shadow-md dark:bg-flathub-arsenic @3xl:grid-cols-2 @3xl:gap-4 @3xl:bg-transparent @3xl:shadow-none dark:@3xl:bg-transparent">
        {[visibleLinks.slice(0, middle), visibleLinks.slice(middle)].map(
          (group) => (
            <div
              key={group[0]?.content.trackAsEvent}
              className="overflow-hidden divide-y divide-foreground/10 first:rounded-t-xl last:rounded-b-xl not-first:border-t not-first:border-foreground/10 @3xl:rounded-xl @3xl:bg-flathub-white @3xl:shadow-md @3xl:not-first:border-0 dark:@3xl:bg-flathub-arsenic"
            >
              {group.map((link) => {
                const linkClicked = () => {
                  trackEvent({
                    category: "App",
                    action: link.content.trackAsEvent,
                    name: app.id,
                  })
                }

                return (
                  <a
                    key={link.name}
                    href={link.content.text}
                    target="_blank"
                    rel="noreferrer"
                    onClick={linkClicked}
                    title={t("open-in-new-tab")}
                    className={clsx(
                      "flex items-center gap-3 px-4 py-3 text-start text-flathub-dark-gunmetal dark:text-flathub-gainsborow",
                      "hover:bg-foreground/5 active:bg-foreground/10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                    )}
                  >
                    {React.createElement(
                      link.icon.type,
                      {
                        className: clsx(
                          "shrink-0 w-6 h-6 text-flathub-granite-gray dark:text-flathub-spanish-gray",
                        ),
                      },
                      null,
                    )}
                    <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                      <span className="block font-semibold">{link.name}</span>
                      <span className="block text-sm leading-5 text-flathub-granite-gray dark:text-flathub-spanish-gray">
                        {link.content.text.replace(
                          /^(?:https?:\/\/|mailto:)/i,
                          "",
                        )}
                      </span>
                    </div>
                    <ExternalLinkIcon className="ms-auto size-5 shrink-0 text-flathub-granite-gray rtl:-rotate-90 dark:text-flathub-spanish-gray" />
                  </a>
                )
              })}
            </div>
          ),
        )}
      </div>
    </div>
  )
}

export default Links

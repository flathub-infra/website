"use client"

import { pageContent } from "src/components/page-styles"
import { useLocale, useTranslations } from "next-intl"
import UserApps from "../../../../src/components/user/UserApps"
import { IS_PRODUCTION } from "../../../../src/env"
import VendingLink from "../../../../src/components/user/VendingLink"
import { useUserContext } from "../../../../src/context/user-info"
import CodeCopy from "../../../../src/components/application/CodeCopy"
import { PlusIcon } from "@heroicons/react/20/solid"
import Breadcrumbs from "../../../../src/components/Breadcrumbs"
import { format } from "date-fns"
import { Permission } from "../../../../src/codegen"
import { Button } from "@/components/ui/button"
import { Card, CardFooter, CardHeader } from "@/components/ui/card"
import { UTCDate } from "@date-fns/utc"
import type { JSX } from "react"
import { Link } from "src/i18n/navigation"
import DeveloperStats from "src/components/user/DeveloperStats"

type DocusaurusFeed = {
  version: string
  title: string
  home_page_url: string
  description: string
  items: {
    id: string
    content_html: string
    url: string
    title: string
    summary: string
    date_modified: string
    author: { name: string; url: string }
    tags: string[]
  }[]
}

interface DeveloperPortalClientProps {
  feed: DocusaurusFeed
}

const InviteCode = ({ locale }: { locale: string }) => {
  const t = useTranslations()
  const user = useUserContext()

  if (user.loading) {
    return null
  }

  if (!user.info?.permissions.some((a) => a === Permission["direct-upload"])) {
    return null
  }

  const inviteCode = user.info?.invite_code.replace(/(.{3})(?!$)/g, "$1-")

  return (
    <div>
      <UserApps variant="invited" locale={locale} />
      <div
        id="invite-code"
        className="mt-4 mb-2 flex scroll-mt-24 flex-wrap items-center gap-x-3 gap-y-2"
      >
        <span>{t("invite-code")}</span>
        <CodeCopy className="mb-0 w-max max-w-full" text={inviteCode} />
      </div>
      <div className="text-sm text-flathub-sonic-silver dark:text-flathub-spanish-gray">
        {t("invite-code-hint")}
      </div>
    </div>
  )
}

const AcceptingPayment = () => {
  const t = useTranslations()
  const user = useUserContext()

  if (user.loading) {
    return null
  }

  if (
    IS_PRODUCTION ||
    !user.info?.dev_flatpaks ||
    user.info.dev_flatpaks.length === 0
  ) {
    return null
  }

  return (
    <div className="my-auto">
      <h3 className="my-4 text-xl font-semibold" id="accepting-payment">
        {t("accepting-payment")}
      </h3>
      <VendingLink />
    </div>
  )
}

const News = ({ feed }: { feed: DocusaurusFeed }) => {
  const t = useTranslations()

  return (
    <div>
      <h2 className="text-2xl font-bold mb-3" id="news">
        {t("news")}
      </h2>
      <div className="grid gap-4 lg:grid-cols-3">
        {feed.items.slice(0, 3).map((feedItem) => (
          <article key={feedItem.id} className="min-w-0">
            <Card className="h-full gap-3 py-4 transition-colors duration-500 hover:bg-flathub-lotion dark:hover:bg-flathub-arsenic/90">
              <CardHeader className="px-4">
                <h3 className="text-lg leading-snug font-semibold text-pretty">
                  <a
                    href={feedItem.url}
                    target="_blank"
                    rel="noreferrer"
                    className="no-underline underline-offset-4 hover:underline focus-visible:underline"
                  >
                    {feedItem.title}
                  </a>
                </h3>
                <p className="line-clamp-2 max-w-prose text-sm leading-6 text-flathub-granite-gray dark:text-flathub-spanish-gray">
                  {feedItem.summary}
                </p>
              </CardHeader>
              <CardFooter className="mt-auto flex-wrap justify-between gap-2 px-4">
                <time
                  dateTime={feedItem.date_modified}
                  className="text-xs text-flathub-granite-gray dark:text-flathub-spanish-gray"
                >
                  {format(new UTCDate(feedItem.date_modified), "P")}
                </time>
                <Button
                  render={
                    <a href={feedItem.url} target="_blank" rel="noreferrer">
                      {t("read-more")}
                      <span className="sr-only">: {feedItem.title}</span>
                    </a>
                  }
                  size="sm"
                  variant="secondary"
                />
              </CardFooter>
            </Card>
          </article>
        ))}
      </div>
    </div>
  )
}

const DeveloperApps = ({ locale }: { locale: string }) => {
  const t = useTranslations()
  const user = useUserContext()

  if (user.loading) {
    return null
  }

  return (
    <UserApps
      locale={locale}
      variant="dev"
      renderItemFooter={(application) => (
        <DeveloperStats application={application} />
      )}
      customButtons={
        (!IS_PRODUCTION ||
          user.info?.permissions.some((a) => a === Permission.moderation)) && (
          <Button
            size="lg"
            className="w-full sm:w-auto"
            render={<Link href="/apps/new" />}
          >
            <PlusIcon className="size-5" />
            {t("new-app")}
          </Button>
        )
      }
    />
  )
}

const DeveloperPortalClient = ({
  feed,
}: DeveloperPortalClientProps): JSX.Element => {
  const t = useTranslations()
  const locale = useLocale()

  const pages = [
    {
      name: t("developer-portal.title"),
      current: true,
      href: "/developer-portal",
    },
  ]

  return (
    <div className={pageContent}>
      <Breadcrumbs pages={pages} />
      <h1 className="sr-only">{t("developer-portal.title")}</h1>
      <div className="mt-8 space-y-12">
        <News feed={feed} />
        <DeveloperApps locale={locale} />
        <InviteCode locale={locale} />
        <AcceptingPayment />
      </div>
    </div>
  )
}

export default DeveloperPortalClient

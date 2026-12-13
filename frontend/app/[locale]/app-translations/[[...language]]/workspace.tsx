"use client"

import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { useLocale, useTranslations } from "next-intl"
import { useSearchParams } from "next/navigation"
import { ArrowRightIcon, LanguagesIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DisclosureCard } from "@/components/ui/disclosure-card"
import { appCardBase } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { isValidAppId } from "@/lib/helpers"
import { getLanguageName, languages } from "src/localize"
import TranslationLanguageSelect from "src/components/application/TranslationLanguageSelect"
import { resolveTranslationLanguage } from "src/components/application/translationLanguages"
import { Link, useRouter } from "src/i18n/navigation"
import { useUserContext } from "src/context/user-info"
import { Permission } from "src/codegen/model/permission"
import HeaderLoginLink from "src/components/layout/HeaderLoginLink"
import type { QueueApp } from "src/codegen/model/queueApp"
import {
  translationAccountKey,
  useTranslationQueue,
} from "src/components/application/useTranslationQueue"
import MetadataTranslationEditor from "src/components/application/MetadataTranslationEditor"
import { attentionReason } from "src/components/application/MetadataTranslationEditor.messages"
import {
  readPreference,
  writePreference,
} from "src/components/application/translationStorage"

export default function AppTranslations({ language }: { language?: string }) {
  const router = useRouter()
  const locale = useLocale()
  const t = useTranslations()
  const user = useUserContext()
  const canTranslate = Boolean(user.info)
  const canManageApps = user.info?.permissions.includes(
    Permission["manage-apps"],
  )
  const account = translationAccountKey(user.info?.default_account)
  const knownLanguage = languages.find((l) => l === language)
  const [choice, setChoice] = useState<string>(() => {
    const last = readPreference("app-translations.language")
    return (
      resolveTranslationLanguage(last) ??
      resolveTranslationLanguage(locale) ??
      ""
    )
  })
  useEffect(() => {
    if (language) {
      writePreference("app-translations.language", language)
    }
  }, [language])
  return (
    <main className="admin-page-content flex flex-col gap-6 [--muted-foreground:var(--flathub-granite-gray)] dark:[--muted-foreground:var(--flathub-gray-x11)] [&_p]:mb-0">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            {language && canTranslate
              ? `Translate into ${knownLanguage ? getLanguageName(knownLanguage) : language}`
              : "App translations"}
          </h1>
          {canTranslate && language && (
            <p className="max-w-prose text-muted-foreground">
              Translate the app names, summaries, and descriptions in this
              queue.
            </p>
          )}
        </div>
        {canTranslate && language && (
          <Button variant="secondary" asChild>
            <Link href="/app-translations">
              <LanguagesIcon className="size-4" aria-hidden />
              Change language
            </Link>
          </Button>
        )}
      </header>
      {!canTranslate ? (
        !user.loading && (
          <Button asChild className="w-fit">
            <HeaderLoginLink>{t("login")}</HeaderLoginLink>
          </Button>
        )
      ) : language ? (
        <Queue
          key={`${account}:${language}`}
          language={language}
          account={account}
        />
      ) : (
        <form
          className={`${appCardBase} max-w-3xl space-y-4 p-5 sm:p-7`}
          onSubmit={(e) => {
            e.preventDefault()
            router.push(`/app-translations/${choice}`)
          }}
        >
          <label
            className="block text-xl font-semibold"
            htmlFor="queue-language"
          >
            Choose a translation language
          </label>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <TranslationLanguageSelect
              id="queue-language"
              value={choice}
              onChange={(e) => setChoice(e.target.value)}
            />
            <Button type="submit" className="h-11">
              Open translation queue
            </Button>
          </div>
        </form>
      )}
      <p className="flex flex-wrap gap-x-6 gap-y-3 border-t pt-4 text-sm text-muted-foreground">
        {canManageApps && (
          <Link
            className="block w-fit underline underline-offset-4"
            href="/app-translations/index-status"
          >
            Translation index status
          </Link>
        )}
        <a
          href="https://hosted.weblate.org/engage/flathub/"
          className="underline underline-offset-4"
        >
          Translate the Flathub website on Weblate
        </a>
      </p>
    </main>
  )
}

type Pass = { current: string; skipped: string[] }
const emptyPass: Pass = { current: "", skipped: [] }
type AppGroup = { title: string; apps: QueueApp[] }

function editorHref(appId: string, language: string, review = false) {
  const params = new URLSearchParams({ language })
  if (review) {
    params.set("review", "1")
  }
  return `/apps/${appId}/translate?${params}`
}

function reviewReasons(reasons: string[] | undefined) {
  return reasons?.length
    ? reasons.map((reason) => (
        <span className="block" key={reason}>
          {attentionReason(reason)}
        </span>
      ))
    : "Open the editor to review this app."
}

function AppPicker({
  groups,
  language,
  appId,
}: {
  groups: AppGroup[]
  language: string
  appId?: string
}) {
  const [filter, setFilter] = useState("")
  const [choosing, setChoosing] = useState(false)
  const locale = useLocale()
  const search = filter.trim().toLowerCase()
  const matching = choosing
    ? groups
        .map(({ title, apps }) => ({
          title,
          apps: apps.filter((a) =>
            `${a.name} ${a.app_id}`.toLowerCase().includes(search),
          ),
        }))
        .filter(({ apps }) => apps.length)
    : []
  return (
    <DisclosureCard
      title="Choose an app"
      count={groups
        .reduce((count, group) => count + group.apps.length, 0)
        .toLocaleString(locale)}
      onToggle={(event) => setChoosing(event.currentTarget.open)}
      summaryClassName="px-4 py-3"
    >
      {choosing && (
        <div className="space-y-3 px-4 pb-4">
          <Input
            aria-label="Find an app by name or ID"
            placeholder="Find an app by name or ID"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          />
          <div className="max-h-72 overflow-y-auto">
            {matching.map(({ title, apps }) => (
              <section key={title}>
                <h2 className="py-2 text-sm font-semibold text-muted-foreground">
                  {title}
                </h2>
                <ul>
                  {apps.map((a) => (
                    <li key={a.app_id}>
                      <Link
                        prefetch={false}
                        scroll={false}
                        href={`/app-translations/${language}?app=${encodeURIComponent(a.app_id)}`}
                        aria-current={a.app_id === appId ? "page" : undefined}
                        className="flex flex-wrap items-baseline justify-between gap-x-4 rounded-md px-2 py-2 hover:bg-foreground/5 aria-[current=page]:bg-foreground/10 aria-[current=page]:font-semibold"
                      >
                        <span>{a.name}</span>
                        <span className="break-all text-sm text-muted-foreground">
                          {a.app_id}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            {!matching.length && <p role="status">No matching apps.</p>}
          </div>
        </div>
      )}
    </DisclosureCard>
  )
}

function Queue({ language, account }: { language: string; account: string }) {
  const requested = useSearchParams()?.get("app")
  const { info } = useUserContext()
  const mine = new Set(info?.dev_flatpaks)
  const storageKey = `app-translations.pass:${account}:${language}`
  const [pass, setPass] = useState<Pass>(() => {
    try {
      const stored = JSON.parse(readPreference(storageKey) ?? "null")
      return typeof stored?.current === "string" &&
        Array.isArray(stored.skipped)
        ? stored
        : emptyPass
    } catch {
      return emptyPass
    }
  })
  const [finished, setFinished] = useState<string[]>([])
  const queue = useTranslationQueue(language, account)
  async function refreshQueue() {
    if ((await queue.refetch()).isSuccess) {
      setFinished([])
    }
  }
  const maintained: QueueApp[] = []
  const recent: QueueApp[] = []
  for (const app of queue.data?.apps ?? []) {
    if (finished.includes(app.app_id)) {
      continue
    }
    const group = mine.has(app.app_id) ? maintained : recent
    group.push(app)
  }
  const groups = [
    { title: "My apps", apps: maintained },
    { title: "Recently updated", apps: recent },
  ]
  const ordered = [...maintained, ...recent]
  const available = ordered.filter((a) => !pass.skipped.includes(a.app_id))
  const [selected, setSelected] = useState<QueueApp>()
  const app = requested
    ? (ordered.find((a) => a.app_id === requested) ??
      (selected?.app_id === requested ? selected : undefined))
    : (available.find((a) => a.app_id === pass.current) ?? available[0])
  useLayoutEffect(() => setSelected(app), [app])
  const appId = app?.app_id
  const activeApp = useRef<string | undefined>(undefined)
  useLayoutEffect(() => {
    activeApp.current = appId
    return () => {
      activeApp.current = undefined
    }
  }, [appId])
  function updateAddress(id?: string) {
    const url = new URL(window.location.href)
    if (id) {
      url.searchParams.set("app", id)
    } else {
      url.searchParams.delete("app")
    }
    window.history.replaceState(null, "", url)
  }
  useEffect(() => {
    if (!requested && appId) {
      updateAddress(appId)
    }
    writePreference(
      storageKey,
      JSON.stringify({ ...pass, current: appId ?? pass.current }),
    )
  }, [appId, requested, pass, storageKey])
  if (queue.isError && !queue.data) {
    return (
      <div role="alert">
        Could not load app translations.{" "}
        <Button variant="secondary" onClick={refreshQueue}>
          Try again
        </Button>
      </div>
    )
  }
  if (!queue.data) {
    return <p role="status">Loading translations…</p>
  }
  const skipped = ordered.filter((a) => pass.skipped.includes(a.app_id))
  const flagged = queue.data.attention.find((a) => a.app_id === requested)
  function finish(id: string) {
    setFinished((previous) => [...previous, id])
    setPass((previous) => ({
      current: activeApp.current === id ? "" : previous.current,
      skipped: previous.skipped.filter((skippedId) => skippedId !== id),
    }))
  }
  return (
    <>
      {queue.isRefetchError && (
        <p role="alert">
          Could not refresh the queue. Showing the last loaded apps.
        </p>
      )}
      {queue.data.first_checks_pending && (
        <p role="status" className="text-sm text-muted-foreground">
          Flathub is still checking other apps.
        </p>
      )}
      <div
        className={
          !app && queue.data.attention.length
            ? "grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(20rem,2fr)]"
            : "flex flex-col gap-6"
        }
      >
        <div className="flex min-w-0 flex-col gap-4">
          {ordered.length > 0 && (
            <AppPicker groups={groups} language={language} appId={appId} />
          )}
          {app ? (
            <MetadataTranslationEditor
              key={app.app_id}
              appId={app.app_id}
              queue={{
                language,
                name: app.name,
                finishInBackground: () => {
                  if (activeApp.current !== app.app_id) {
                    finish(app.app_id)
                  }
                },
                advance: (skip) => {
                  const stillActive = activeApp.current === app.app_id
                  if (stillActive) {
                    updateAddress()
                  }
                  if (skip) {
                    setPass((previous) => ({
                      current: stillActive ? "" : previous.current,
                      skipped: [...new Set([...previous.skipped, app.app_id])],
                    }))
                  } else {
                    finish(app.app_id)
                  }
                },
              }}
            />
          ) : requested ? (
            <div
              className={`${appCardBase} flex flex-wrap items-center justify-between gap-4 p-5`}
            >
              <div role="status">
                <h2 className="text-xl font-semibold wrap-anywhere">
                  {flagged?.name ?? requested}
                </h2>
                <p className="mt-1 wrap-anywhere text-sm text-muted-foreground">
                  {flagged
                    ? reviewReasons(flagged.reasons)
                    : "This app is not in the translation queue for this language."}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="secondary" onClick={() => updateAddress()}>
                  Return to queue
                </Button>
                {isValidAppId(requested) && (
                  <Link
                    className="text-sm underline underline-offset-4"
                    href={editorHref(requested, language, !!flagged)}
                  >
                    {flagged ? "Review translations" : "Open editor"}
                  </Link>
                )}
              </div>
            </div>
          ) : (
            <div
              className={`${appCardBase} max-w-3xl space-y-4 p-5 sm:p-7`}
              role="status"
            >
              {skipped.length > 0 ? (
                <p>You skipped the remaining apps in this queue.</p>
              ) : !queue.data.first_checks_pending ? (
                <p>No more apps in this queue.</p>
              ) : null}
              <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                {skipped.length > 0 && (
                  <Button
                    className="[--primary:var(--flathub-celestial-blue-dark)] dark:[--primary:var(--flathub-celestial-blue-light)] dark:[--primary-foreground:var(--flathub-dark-gunmetal)]"
                    onClick={() => setPass(emptyPass)}
                  >
                    Revisit skipped apps ({skipped.length})
                  </Button>
                )}
                <Button
                  variant="secondary"
                  disabled={queue.isFetching}
                  onClick={refreshQueue}
                >
                  Refresh queue
                </Button>
              </div>
            </div>
          )}
        </div>
        {queue.data.attention.length > 0 && (
          <DisclosureCard
            open
            title="Needs attention"
            count={String(queue.data.attention.length)}
          >
            <ul className="divide-y border-t">
              {queue.data.attention.map((a) => (
                <li key={a.app_id}>
                  <Link
                    className="group/row flex items-center justify-between gap-4 px-5 py-3 text-foreground hover:bg-foreground/5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                    href={editorHref(a.app_id, language, true)}
                  >
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="font-semibold wrap-anywhere">
                        {a.name}
                      </span>
                      <span className="text-sm text-muted-foreground">
                        {reviewReasons(a.reasons)}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2 text-sm font-medium group-hover/row:underline">
                      Review{" "}
                      <ArrowRightIcon
                        className="size-4 rtl:rotate-180"
                        aria-hidden
                      />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </DisclosureCard>
        )}
      </div>
    </>
  )
}

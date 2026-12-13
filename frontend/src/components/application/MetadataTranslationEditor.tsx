"use client"

import { contrastSurface } from "src/components/page-styles"
import { useEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { useLocale, useTranslations } from "next-intl"
import { useSearchParams } from "next/navigation"
import {
  useIsMutating,
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import type { AxiosResponse } from "axios"
import { isAxiosError } from "axios"
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CircleIcon,
  CircleCheckIcon,
  EyeIcon,
  GitPullRequestIcon,
  LanguagesIcon,
} from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { DisclosureCard } from "@/components/ui/disclosure-card"
import { appCardBase } from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import TranslationLanguageSelect from "./TranslationLanguageSelect"
import {
  isTranslationLanguage,
  resolveTranslationLanguage,
} from "./translationLanguages"
import { Textarea } from "@/components/ui/textarea"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { sanitizeAppstreamDescription } from "@/lib/helpers"
import {
  saveListingTranslationsMetadataTranslationsAppIdPost,
  dismissRecoveredTranslationMetadataTranslationsAppIdDismissPost,
  getTranslationSourceMetadataTranslationsAppIdGet,
  rebaseTranslationSourceMetadataTranslationsAppIdRebasePost,
} from "src/codegen/metadata-translations/metadata-translations"
import type { TranslationSource } from "src/codegen/model/translationSource"
import type { TranslationUnit } from "src/codegen/model/translationUnit"
import type { SharedTranslationUnit } from "src/codegen/model/sharedTranslationUnit"
import { useUserContext } from "src/context/user-info"
import {
  translationAccountKey,
  translationQueueKey,
  useTranslationQueue,
} from "./useTranslationQueue"
import { Link } from "src/i18n/navigation"
import LoginGuard from "../login/LoginGuard"
import Spinner from "../Spinner"
import {
  attentionReason,
  metadataTranslationText as t,
} from "./MetadataTranslationEditor.messages"
import {
  type Draft,
  discardTranslationDrafts,
  hasTranslationDrafts,
  useTranslationDrafts,
} from "./translationDrafts"

export const workspaceStyles = `${contrastSurface} dark:scheme-dark [&_p]:mb-0 [&_p]:leading-[1.6] [&_[data-icon]]:size-4`

const maxTranslationLength = 20000
const translationInputStyles =
  "border-0 bg-primary/10 shadow-none focus-visible:ring-2 focus-visible:ring-primary dark:bg-flathub-dark-gunmetal"

function errorCode(error: unknown): string {
  if (isAxiosError(error) && typeof error.response?.data?.detail === "string") {
    return error.response.data.detail
  }
  return "request_failed"
}

function missingQueueText(unit: TranslationUnit, fields?: string[]) {
  return (fields?.includes(unit.field) ?? true) && !unit.translation.trim()
}

type EditorProps = {
  appId: string
  initialLanguage?: string
  queue?: {
    language: string
    name: string
    advance: (skip: boolean) => void
    finishInBackground: () => void
  }
}

export default function MetadataTranslationEditor(props: EditorProps) {
  const params = useSearchParams()
  const language =
    props.queue?.language ??
    (params
      ? resolveTranslationLanguage(params.get("language"))
      : props.initialLanguage)
  return (
    <LoginGuard returnLanguage={language}>
      <ListingEditor
        key={JSON.stringify([props.appId, language])}
        {...props}
        initialLanguage={language}
      />
    </LoginGuard>
  )
}

function ListingEditor({ appId, queue, initialLanguage }: EditorProps) {
  const review =
    useSearchParams()?.get("review") === "1" && !queue && !!initialLanguage
  const uiLocale = useLocale()
  const user = useUserContext()
  const userKey = translationAccountKey(user.info?.default_account)
  const [language, setLanguage] = useState(
    initialLanguage ?? (isTranslationLanguage(uiLocale) ? uiLocale : ""),
  )
  const [selectedLanguage, setSelectedLanguage] = useState(
    queue?.language ?? initialLanguage ?? "",
  )
  const [dirty, setDirty] = useState(false)
  const draftKey = userKey && JSON.stringify([userKey, appId, selectedLanguage])
  const confirmDiscard = () =>
    (!dirty && !hasTranslationDrafts(draftKey)) ||
    window.confirm(t("discard-unsaved"))
  const queryClient = useQueryClient()
  const refreshQueue = () =>
    queryClient.invalidateQueries({
      queryKey: translationQueueKey(selectedLanguage, userKey),
      exact: true,
    })
  const queryKey = ["listing-translations", appId, selectedLanguage, userKey]
  const dismissalKey = ["dismiss-listing-translation", ...queryKey]
  const saveKey = ["save-listing-translation", ...queryKey]
  const savingFields = useMutationState({
    filters: { mutationKey: saveKey, exact: true, status: "pending" },
    select: (mutation) =>
      (mutation.state.variables as { field: SharedTranslationUnit }).field.id,
  })
  const isSaving = savingFields.length > 0
  const isDismissing =
    useIsMutating({ mutationKey: dismissalKey, exact: true }) > 0
  const query = useQuery({
    queryKey,
    queryFn: () =>
      getTranslationSourceMetadataTranslationsAppIdGet(
        appId,
        { locale: selectedLanguage },
        { withCredentials: true },
      ),
    enabled: Boolean(selectedLanguage),
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
  const languageControls = (
    <Field className={review ? "px-5 pb-4" : undefined}>
      <FieldLabel htmlFor="translation-language">{t("language")}</FieldLabel>
      <div className="grid items-center gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
        <TranslationLanguageSelect
          id="translation-language"
          className="h-10"
          value={language}
          onChange={(event) => setLanguage(event.target.value)}
        />
        <Button
          type="submit"
          size="lg"
          disabled={query.isFetching || isDismissing || isSaving}
        >
          <LanguagesIcon data-icon="inline-start" />
          {t("load")}
        </Button>
      </div>
    </Field>
  )

  return (
    <section
      data-translation-workspace
      className={cn(
        workspaceStyles,
        "flex flex-col",
        queue
          ? "gap-3"
          : "mx-auto w-full max-w-6xl gap-8 px-4 py-8 sm:px-6 sm:py-12",
      )}
    >
      {queue ? (
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-2xl font-bold tracking-tight wrap-anywhere sm:text-3xl">
              <Link
                href={`/apps/${appId}`}
                className="text-foreground underline-offset-4 hover:underline"
              >
                {queue.name}
              </Link>
            </h2>
            {queue.name !== appId && (
              <p className="text-sm wrap-anywhere text-muted-foreground">
                {appId}
              </p>
            )}
          </div>
          <Button
            variant="secondary"
            disabled={isSaving || isDismissing}
            onClick={() => {
              if (confirmDiscard()) {
                discardTranslationDrafts(draftKey)
                queue.advance(true)
              }
            }}
          >
            Skip app
          </Button>
        </header>
      ) : (
        <>
          <Link
            href={
              review && initialLanguage
                ? `/app-translations/${initialLanguage}`
                : `/apps/${appId}`
            }
            className="flex items-center gap-2 self-start break-all text-sm underline-offset-4 hover:underline"
          >
            <ArrowLeftIcon
              className="size-4 shrink-0 rtl:rotate-180"
              aria-hidden
            />
            {review && initialLanguage ? "Back to translation queue" : appId}
          </Link>
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-12">
            <header className="flex max-w-2xl flex-col gap-3">
              <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
                {review ? "Review saved translations" : t("title")}
              </h1>
              <p className="wrap-anywhere text-muted-foreground">
                {review ? (
                  <Link className="underline" href={`/apps/${appId}`}>
                    {appId}
                  </Link>
                ) : (
                  t("intro")
                )}
              </p>
            </header>
            <form
              onSubmit={(event) => {
                event.preventDefault()
                if (isDismissing || isSaving) {
                  return
                }
                if (!confirmDiscard()) {
                  return
                }
                discardTranslationDrafts(draftKey)
                const url = new URL(window.location.href)
                url.searchParams.set("language", language)
                if (language !== selectedLanguage) {
                  url.searchParams.delete("review")
                }
                window.history.replaceState(null, "", url)
                if (language === selectedLanguage) {
                  void query.refetch()
                } else {
                  setSelectedLanguage(language)
                }
              }}
              className={review ? undefined : `${appCardBase} p-4 sm:p-5`}
            >
              {review ? (
                <DisclosureCard title="Change language">
                  {languageControls}
                </DisclosureCard>
              ) : (
                languageControls
              )}
            </form>
          </div>
        </>
      )}
      {query.isFetching && <Spinner size="m" />}
      {query.error && (
        <TranslationError code={errorCode(query.error)} appId={appId} />
      )}
      {review && (
        <QueueReviewStatus
          appId={appId}
          language={selectedLanguage}
          account={userKey}
          source={query.data?.data}
        />
      )}
      {queue &&
      query.data &&
      !query.data.data.batch_error &&
      !query.data.data.previous_translations?.length &&
      !query.data.data.units.some((u) =>
        missingQueueText(u, query.data?.data.queue_fields),
      ) &&
      !dirty &&
      !hasTranslationDrafts(draftKey) ? (
        <div className="space-y-3">
          <p>No more listing texts in this queue.</p>
          <Button onClick={() => queue.advance(false)}>
            Continue to next app
          </Button>
        </div>
      ) : (
        query.data && (
          <TranslationForm
            key={`${userKey}:${query.data.data.locale}:${query.data.data.revision}:${query.dataUpdatedAt}`}
            appId={appId}
            draftKey={draftKey}
            source={query.data.data}
            review={review}
            onNextApp={queue && (() => queue.advance(false))}
            dismissalKey={dismissalKey}
            saveKey={saveKey}
            savingFields={savingFields}
            isReloading={query.isFetching}
            onRecovered={() => Promise.all([query.refetch(), refreshQueue()])}
            onDirtyChange={setDirty}
            onSharedSave={async (result, revision) => {
              if (review || query.data.data.batch_error) {
                await refreshQueue()
              }
              await queryClient.cancelQueries({ queryKey, exact: true })
              const current =
                queryClient.getQueryData<AxiosResponse<TranslationSource>>(
                  queryKey,
                )
              if (current?.data.revision !== revision) {
                await queryClient.invalidateQueries({ queryKey, exact: true })
                return
              }
              queryClient.setQueryData<AxiosResponse<TranslationSource>>(
                queryKey,
                (current) =>
                  current && {
                    ...current,
                    data: {
                      ...current.data,
                      units: result.units,
                      batch_state: result.state,
                      batch_error: null,
                      pull_request_url: result.url,
                    },
                  },
                {
                  updatedAt: queryClient.getQueryState(queryKey)?.dataUpdatedAt,
                },
              )
              if (
                !result.units.some((u) =>
                  missingQueueText(u, current.data.queue_fields),
                ) &&
                !hasTranslationDrafts(draftKey)
              ) {
                queue?.finishInBackground()
              }
            }}
            onDismissed={async (previous_translations) => {
              await queryClient.cancelQueries({ queryKey, exact: true })
              queryClient.setQueryData<AxiosResponse<TranslationSource>>(
                queryKey,
                (current) =>
                  current && {
                    ...current,
                    data: { ...current.data, previous_translations },
                  },
                // The form key includes this timestamp. Changing it would reset the editor.
                {
                  updatedAt: queryClient.getQueryState(queryKey)?.dataUpdatedAt,
                },
              )
              await refreshQueue()
            }}
          />
        )
      )}
    </section>
  )
}

function QueueReviewStatus({
  appId,
  language,
  account,
  source,
}: {
  appId: string
  language: string
  account: string
  source?: TranslationSource
}) {
  const queue = useTranslationQueue(language, account)
  if (queue.isError && !queue.data) {
    return (
      <p role="status">
        Could not load the latest queue check.{" "}
        <Button variant="link" onClick={() => queue.refetch()}>
          Try again
        </Button>
      </p>
    )
  }
  const reasons =
    queue.data?.attention.find((app) => app.app_id === appId)?.reasons ?? []
  const additional = reasons.filter(
    (reason) =>
      reason !== source?.batch_error &&
      !(
        reason === "previous_translations" &&
        source?.previous_translations?.length
      ),
  )
  if (additional.length) {
    return (
      <section>
        <h2 className="font-semibold">Last queue check</h2>
        <ul className="text-sm text-muted-foreground">
          {additional.map((reason) => (
            <li key={reason}>{attentionReason(reason)}</li>
          ))}
        </ul>
      </section>
    )
  }
  if (!source || source.batch_error || source.previous_translations?.length) {
    return null
  }
  if (queue.isPending) {
    return null
  }
  return (
    <p role="status">
      {source.batch_state === "queued"
        ? "Saved translations are waiting to be sent to GitHub."
        : "There are no saved translations to review in the current listing."}
    </p>
  )
}

function TranslationError({ code, appId }: { code: string; appId: string }) {
  return (
    <Alert variant="destructive">
      <AlertTitle role="heading" aria-level={2}>
        {t("error-title")}
      </AlertTitle>
      <AlertDescription>
        <p>
          {t.has(`errors.${code}`)
            ? t(`errors.${code}`)
            : t("errors.request_failed")}
        </p>
        {[
          "metadata_not_found",
          "unsupported_metadata",
          "unsupported_repository",
        ].includes(code) && (
          <a href={`https://github.com/flathub/${appId}`} className="underline">
            {t("open-repository")}
          </a>
        )}
      </AlertDescription>
    </Alert>
  )
}

export function TranslationForm({
  review,
  draftKey,
  onNextApp,
  appId,
  source,
  onRecovered,
  onDirtyChange,
  onSharedSave,
  onDismissed,
  dismissalKey,
  saveKey,
  savingFields = [],
  isReloading = false,
}: {
  appId: string
  source: TranslationSource
  review?: boolean
  draftKey?: string
  onNextApp?: () => void
  onRecovered?: () => Promise<unknown>
  onDirtyChange?: (value: boolean) => void
  onSharedSave?: (
    result: {
      units: SharedTranslationUnit[]
      state: string
      url?: string | null
    },
    revision: string,
  ) => Promise<void>
  onDismissed?: (items: TranslationUnit[]) => Promise<void>
  dismissalKey?: string[]
  saveKey?: string[]
  savingFields?: string[]
  isReloading?: boolean
}) {
  const uiLocale = useLocale()
  const languageTag = source.locale.replaceAll("_", "-").split("@")[0]
  const workspaceText = useTranslations("translation-workspace")
  let languageName = source.locale
  try {
    languageName =
      new Intl.DisplayNames([uiLocale], { type: "language" }).of(languageTag) ??
      source.locale
  } catch {
    // Preserve AppStream locale identifiers that Intl does not recognize.
  }
  const drafts = useTranslationDrafts(draftKey)
  const [selected, setSelected] = useState(() => {
    const restored = source.units.findIndex((u) => drafts.get(u))
    if (restored >= 0) {
      return restored
    }
    return onNextApp
      ? Math.max(
          0,
          source.units.findIndex((u) =>
            missingQueueText(u, source.queue_fields),
          ),
        )
      : 0
  })
  const [showList, setShowList] = useState(false)
  const unmatched = drafts.unmatched(source.units)
  const [localUnits, setLocalUnits] = useState<{
    base: typeof source.units
    units: typeof source.units
  }>()
  const latest =
    localUnits?.base === source.units ? localUnits.units : source.units
  const [conflicts, setConflicts] = useState<
    Record<string, SharedTranslationUnit>
  >({})
  const [preview, setPreview] = useState(false)
  const editor = useRef<HTMLInputElement | HTMLTextAreaElement>(null)
  const unit = latest[selected]
  const draft = unit && drafts.get(unit)
  const value = draft?.text ?? unit?.translation ?? ""
  const isKeywords = unit?.field === "keywords"
  const changed = Boolean(unit && value.trim() !== unit.translation)
  const needsAttention = (u: SharedTranslationUnit) =>
    drafts.isEdited(u) || missingQueueText(u, source.queue_fields)
  function destination(units: SharedTranslationUnit[], predictSave = false) {
    const index = units.findIndex((u) => u.id === unit.id)
    const remaining = onNextApp
      ? units.findIndex((u) =>
          predictSave && u.id === unit.id
            ? missingQueueText(
                { ...u, translation: value },
                source.queue_fields,
              )
            : needsAttention(u),
        )
      : -1
    if (onNextApp && remaining < 0 && !unmatched.length) {
      return "next-app"
    }
    if (index + 1 < units.length) {
      return index + 1
    }
    return remaining >= 0 ? remaining : index
  }
  const saveDestination = unit && destination(latest, true)
  const unsaved = unmatched.length > 0 || latest.some(drafts.isEdited)
  const translatedCount = latest.filter((item) =>
    item.translation.trim(),
  ).length
  const label = (field: string) =>
    t.has(`fields.${field}`) ? t(`fields.${field}`) : field
  const mutation = useMutation({
    mutationKey: saveKey,
    mutationFn: ({
      field,
      text,
      version,
    }: {
      text: string
      version: string
      field: SharedTranslationUnit
      draft?: Draft
    }) =>
      saveListingTranslationsMetadataTranslationsAppIdPost(
        appId,
        {
          revision: source.revision,
          changes: { [field.id]: text },
          versions: { [field.id]: version },
        },
        { locale: source.locale },
        { withCredentials: true },
      ),
    onSuccess: async ({ data }, { field, draft }) => {
      drafts.acknowledgeSave(
        field,
        draft,
        data.units.find((unit) => unit.id === field.id),
      )
      await onSharedSave?.(data, source.revision)
    },
    onError: (error, { field: { id } }) => {
      const detail = isAxiosError(error) && error.response?.data?.detail
      if (detail?.code === "text_conflict" && detail.unit?.id === id) {
        setConflicts((current) => ({ ...current, [id]: detail.unit }))
        setLocalUnits({
          base: source.units,
          units: latest.map((item) => (item.id === id ? detail.unit : item)),
        })
      }
    },
    retry: false,
  })
  const recovery = useMutation({
    mutationFn: () =>
      rebaseTranslationSourceMetadataTranslationsAppIdRebasePost(
        appId,
        { revision: source.revision },
        { locale: source.locale },
        { withCredentials: true },
      ),
    onSuccess: async () => {
      await onRecovered?.()
    },
    retry: false,
  })
  const dismissal = useMutation({
    mutationKey: dismissalKey,
    mutationFn: (item: TranslationUnit) =>
      dismissRecoveredTranslationMetadataTranslationsAppIdDismissPost(
        appId,
        item,
        { locale: source.locale },
        { withCredentials: true },
      ),
    onSuccess: ({ data }) => onDismissed?.(data),
    retry: false,
  })

  useEffect(() => {
    onDirtyChange?.(unsaved)
    return () => {
      onDirtyChange?.(false)
    }
  }, [onDirtyChange, unsaved])

  useEffect(() => {
    if (!unsaved) {
      return
    }
    const beforeUnload = (event: BeforeUnloadEvent) => event.preventDefault()
    const beforeLink = (event: MouseEvent) => {
      if (
        event.button ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return
      }
      const link =
        event.target instanceof Element ? event.target.closest("a[href]") : null
      if (
        !(link instanceof HTMLAnchorElement) ||
        link.origin !== location.origin ||
        (link.target && link.target !== "_self") ||
        link.hasAttribute("download") ||
        (link.pathname === location.pathname && link.search === location.search)
      ) {
        return
      }
      if (!window.confirm(t("discard-unsaved"))) {
        event.preventDefault()
        event.stopPropagation()
      } else {
        discardTranslationDrafts(draftKey)
      }
    }
    document.addEventListener("click", beforeLink, true)
    const beforeExternalSubmit = (event: SubmitEvent) => {
      if (
        event.target instanceof Element &&
        !event.target.closest("[data-translation-workspace]") &&
        !window.confirm(t("discard-unsaved"))
      ) {
        event.preventDefault()
        event.stopPropagation()
      }
    }
    document.addEventListener("submit", beforeExternalSubmit, true)
    window.addEventListener("beforeunload", beforeUnload)
    return () => {
      document.removeEventListener("click", beforeLink, true)
      document.removeEventListener("submit", beforeExternalSubmit, true)
      window.removeEventListener("beforeunload", beforeUnload)
    }
  }, [unsaved, draftKey])

  function selectUnit(index: number) {
    setSelected(index)
    setShowList(false)
    if (mutation.isError) {
      mutation.reset()
    }
  }

  function editText(text: string) {
    drafts.edit(unit, text, undefined, savingFields.includes(unit.id))
    if (mutation.isError) {
      mutation.reset()
    }
  }

  const nextFieldProps = {
    disabled: selected === source.units.length - 1 || mutation.isPending,
    onClick: () => selectUnit(selected + 1),
  }
  const editorProps = {
    variant: "surface",
    lang: languageTag,
    dir: "auto",
    disabled: mutation.isPending,
    readOnly: isReloading || recovery.isPending || !source.can_submit,
    onKeyDown: (event: React.KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault()
        save()
      }
    },
  } as const

  function setEditor(node: HTMLInputElement | HTMLTextAreaElement | null) {
    editor.current = node
  }

  function save() {
    if (
      !unit ||
      !changed ||
      !source.can_submit ||
      isReloading ||
      recovery.isPending ||
      savingFields.length > 0 ||
      mutation.isPending ||
      conflicts[unit.id]
    ) {
      return
    }
    mutation.mutate(
      {
        text: value.trim(),
        version: draft?.version ?? unit.version,
        field: unit,
        draft,
      },
      {
        onSuccess: ({ data }) => {
          setLocalUnits({ base: source.units, units: data.units })
          const next = destination(data.units)
          if (next === "next-app") {
            onNextApp()
          } else {
            setSelected(next)
          }
          requestAnimationFrame(() => editor.current?.focus())
        },
      },
    )
  }

  const recoveryDisabled =
    !onRecovered ||
    isReloading ||
    recovery.isPending ||
    mutation.isPending ||
    dismissal.isPending ||
    (unsaved && !draftKey)
  return (
    <section
      data-translation-workspace
      className={cn(workspaceStyles, "flex min-w-0 flex-col gap-4")}
      aria-label={t("editor")}
    >
      <div className="flex flex-wrap items-center justify-between gap-4 empty:hidden">
        {!onNextApp && (
          <h2 className="text-2xl font-semibold tracking-tight">
            {t("language-heading", { language: languageName })}
          </h2>
        )}
        {(mutation.data?.data.url || source.pull_request_url) && (
          <a
            href={
              mutation.data?.data.url || source.pull_request_url || undefined
            }
            className="flex items-center gap-2 text-sm underline underline-offset-4"
          >
            <GitPullRequestIcon className="size-4" aria-hidden />
            {source.batch_state === "closed"
              ? "Closed without merging"
              : t("view-contribution")}
          </a>
        )}
      </div>
      {source.batch_state === "closed" && (
        <details className="text-sm">
          <summary className="w-fit cursor-pointer">
            Resubmit these translations
          </summary>
          <p className="mt-2 text-muted-foreground">
            No newer edits are waiting to be sent. Prepare a new pull request
            only if you want to submit these translations again.
          </p>
          <Button
            className="mt-3"
            variant="secondary"
            disabled={recoveryDisabled}
            onClick={() => recovery.mutate()}
          >
            {t("restart")}
          </Button>
        </details>
      )}
      {unmatched.map(([id, draft]) => (
        <div key={id}>
          <p>Draft for a changed text</p>
          <p dir="auto">{draft.source}</p>
          <p dir="auto">{draft.text}</p>
          <Button variant="secondary" onClick={() => drafts.discard(id)}>
            Dismiss draft
          </Button>
        </div>
      ))}
      {source.batch_error === "source_changed" ||
      source.batch_error === "pull_request_closed" ? (
        <Alert variant="warning">
          <AlertTitle role="heading" aria-level={2}>
            {attentionReason(source.batch_error)}
          </AlertTitle>
          <AlertDescription>
            <p>
              {t(
                source.batch_error === "pull_request_closed"
                  ? "restart-help"
                  : "recovery-help",
              )}
            </p>
            {unsaved && <p>{t("recovery-unsaved")}</p>}
            <Button
              className="mt-3"
              variant="secondary"
              disabled={recoveryDisabled}
              onClick={() => recovery.mutate()}
            >
              {t(
                source.batch_error === "pull_request_closed"
                  ? "restart"
                  : "recover",
              )}
            </Button>
          </AlertDescription>
        </Alert>
      ) : source.batch_error === "source_unavailable" ? (
        <TranslationError code="source_unavailable" appId={appId} />
      ) : (
        source.batch_error &&
        !mutation.isSuccess && (
          <Alert variant="warning">
            <AlertTitle>{t("batch-failed")}</AlertTitle>
            <AlertDescription>
              {attentionReason(source.batch_error)}
            </AlertDescription>
          </Alert>
        )
      )}
      {recovery.error && (
        <TranslationError code={errorCode(recovery.error)} appId={appId} />
      )}
      {dismissal.error && (
        <TranslationError code={errorCode(dismissal.error)} appId={appId} />
      )}
      {!!source.previous_translations?.length && (
        <DisclosureCard
          open={review || undefined}
          title={t("previous-translations")}
        >
          <p className="px-5 text-sm text-muted-foreground">
            {attentionReason("previous_translations")} {t("previous-help")}
          </p>
          <div className="mx-5 my-4 flex flex-col gap-4">
            {source.previous_translations.map((item, index) => (
              <div
                key={`${item.id}:${index}`}
                className="min-w-0 rounded-lg bg-muted p-4"
              >
                <h3 className="font-medium">{label(item.field)}</h3>
                <p className="mt-2 text-sm text-muted-foreground">
                  {t("original-text")}
                </p>
                <p dir="auto" className="whitespace-pre-wrap break-words">
                  {item.source}
                </p>
                <p className="mt-2 text-sm text-muted-foreground">
                  {t("translation-label", { language: languageName })}
                </p>
                <p dir="auto" className="whitespace-pre-wrap break-words">
                  {item.translation || t("removed-translation")}
                </p>
                <Button
                  className="mt-2"
                  variant="secondary"
                  size="sm"
                  disabled={
                    !onDismissed ||
                    isReloading ||
                    unsaved ||
                    mutation.isPending ||
                    dismissal.isPending ||
                    recovery.isPending
                  }
                  onClick={() => {
                    if (window.confirm(t("dismiss-recovered-confirm"))) {
                      dismissal.mutate(item)
                    }
                  }}
                >
                  {t("dismiss-recovered")}
                </Button>
              </div>
            ))}
          </div>
        </DisclosureCard>
      )}
      <div className="grid min-w-0 overflow-hidden rounded-2xl bg-card md:grid-cols-[15rem_minmax(0,1fr)] xl:grid-cols-[17rem_minmax(0,1fr)] dark:bg-flathub-arsenic">
        <div className="min-w-0 bg-foreground/5 dark:bg-black/15">
          <div className="flex items-center gap-2 p-3 md:p-5">
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <span className="text-sm font-semibold tabular-nums">
                {t("translated-count", {
                  count: translatedCount,
                  total: source.units.length,
                })}
              </span>
              <progress
                aria-hidden
                value={translatedCount}
                max={source.units.length || 1}
                className="h-1.5 w-full appearance-none overflow-hidden rounded-full bg-foreground/10 [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:bg-primary"
              />
            </div>
            <Button
              variant="ghost"
              className="md:hidden"
              onClick={() => setShowList(!showList)}
              aria-expanded={showList}
              aria-controls="translation-unit-navigation"
            >
              {t("browse-fields")}
              <ChevronDownIcon
                data-icon="inline-end"
                className={showList ? "rotate-180" : undefined}
              />
            </Button>
          </div>
          <nav
            id="translation-unit-navigation"
            aria-label={t("browse-fields")}
            className={cn(
              "max-h-64 overflow-y-auto md:max-h-[42rem]",
              !showList && "hidden md:block",
            )}
          >
            <ol className="flex flex-col gap-1 p-2 pt-0">
              {latest.map((item, index) => {
                const stored = item.translation
                const edited = drafts.isEdited(item)
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      className="flex w-full items-start gap-2.5 rounded-lg px-3 py-2.5 text-start text-foreground hover:bg-foreground/5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:opacity-50 aria-[current=true]:bg-card aria-[current=true]:text-primary"
                      aria-current={selected === index ? "true" : undefined}
                      disabled={mutation.isPending}
                      onClick={() => selectUnit(index)}
                    >
                      <span className="mt-0.5 shrink-0">
                        {stored ? (
                          <CircleCheckIcon
                            className="size-4 text-primary"
                            aria-hidden
                          />
                        ) : (
                          <CircleIcon
                            className="size-4 text-muted-foreground"
                            aria-hidden
                          />
                        )}
                        <span className="sr-only">
                          {edited
                            ? t("not-saved")
                            : stored
                              ? t("translated")
                              : t("untranslated")}
                        </span>
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="text-sm font-semibold">
                          {label(item.field)}
                          {item.context ? ` (${item.context})` : ""}
                          {edited ? " *" : ""}
                        </span>
                        <span
                          className="truncate text-sm text-muted-foreground"
                          lang="en"
                        >
                          {item.source}
                        </span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ol>
          </nav>
        </div>
        <div className="@container flex min-w-0 flex-col">
          {unit ? (
            <form
              onSubmit={(event) => {
                event.preventDefault()
                save()
              }}
              className="flex min-w-0 flex-col gap-4 px-4 pb-5 sm:px-6 sm:pb-6"
            >
              <div
                className={cn(
                  "flex flex-col",
                  onNextApp && "h-[clamp(22rem,47svh,29rem)]",
                )}
              >
                <div className="flex flex-col items-start gap-1 py-2 @min-[26rem]:flex-row @min-[26rem]:gap-5 @min-[26rem]:py-3">
                  <div className="-ms-2 flex shrink-0 items-center">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={t("previous-field")}
                      disabled={selected === 0 || mutation.isPending}
                      onClick={() => selectUnit(selected - 1)}
                    >
                      <ChevronLeftIcon
                        data-icon="inline-start"
                        className="rtl:rotate-180"
                      />
                    </Button>
                    <span className="grid text-center text-sm text-muted-foreground tabular-nums [&>span]:col-start-1 [&>span]:row-start-1">
                      <span aria-hidden className="invisible">
                        {t("field-position", {
                          current: source.units.length,
                          total: source.units.length,
                        })}
                      </span>
                      <span>
                        {t("field-position", {
                          current: selected + 1,
                          total: source.units.length,
                        })}
                      </span>
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={t("next-field")}
                      {...nextFieldProps}
                    >
                      <ChevronRightIcon
                        data-icon="inline-start"
                        className="rtl:rotate-180"
                      />
                    </Button>
                  </div>
                  <h3 className="text-lg font-semibold tracking-tight wrap-anywhere @min-[26rem]:pt-1 @min-[26rem]:text-xl">
                    {label(unit.field)}
                    {unit.context ? ` (${unit.context})` : ""}
                  </h3>
                </div>
                <div key={unit.id} className="flex min-h-0 grow flex-col gap-4">
                  <figure
                    className={cn(
                      "flex min-w-0 flex-col gap-2",
                      onNextApp && "max-h-2/5 shrink-0 overflow-y-auto",
                    )}
                  >
                    <figcaption className="text-sm font-semibold text-muted-foreground">
                      {t("original-text")}
                    </figcaption>
                    {isKeywords ? (
                      <ul
                        id="translation-original"
                        lang="en"
                        dir="ltr"
                        className="flex flex-wrap gap-1.5"
                      >
                        {unit.source.split("\n").map((term, index) => (
                          <li
                            key={index}
                            className="max-w-full rounded-full bg-muted px-3 py-1 text-sm wrap-anywhere"
                          >
                            {term}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p
                        id="translation-original"
                        className="max-w-prose text-lg leading-relaxed wrap-anywhere whitespace-pre-wrap"
                        lang="en"
                        dir="ltr"
                      >
                        {unit.source}
                      </p>
                    )}
                  </figure>
                  <FieldGroup
                    className={cn(
                      "-mx-1 min-w-0 grow p-1 w-auto",
                      onNextApp && "overflow-y-auto",
                    )}
                  >
                    <Field className="grow" data-disabled={mutation.isPending}>
                      {conflicts[unit.id] && (
                        <h4 role="alert" className="font-semibold">
                          {t("text-conflict")}
                        </h4>
                      )}
                      <div
                        className={cn(
                          "grid grow gap-4",
                          conflicts[unit.id] && "@min-[34rem]:grid-cols-2",
                        )}
                      >
                        <div className="flex min-w-0 flex-col gap-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <FieldLabel
                              className="font-semibold text-primary"
                              htmlFor="translation-text"
                            >
                              {conflicts[unit.id]
                                ? t("your-draft")
                                : t("translation-label", {
                                    language: languageName,
                                  })}
                            </FieldLabel>
                            {changed && (
                              <span className="text-xs font-medium text-muted-foreground">
                                {t("not-saved")}
                              </span>
                            )}
                          </div>
                          {isKeywords ? (
                            <KeywordInputs
                              {...editorProps}
                              firstInputRef={setEditor}
                              value={value}
                              onEdit={editText}
                              languageName={languageName}
                            />
                          ) : (
                            <Textarea
                              {...editorProps}
                              ref={setEditor}
                              className={cn(
                                translationInputStyles,
                                "min-h-28 w-full grow field-sizing-content rounded-lg px-4 py-3 text-lg leading-relaxed",
                              )}
                              id="translation-text"
                              value={value}
                              rows={unit.markup ? 5 : 3}
                              maxLength={maxTranslationLength}
                              placeholder={t("translation-placeholder", {
                                language: languageName,
                              })}
                              aria-describedby={
                                unit.markup
                                  ? "translation-original translation-format-help"
                                  : "translation-original"
                              }
                              onChange={(event) => editText(event.target.value)}
                            />
                          )}
                        </div>
                        {conflicts[unit.id] && (
                          <div className="flex min-w-0 flex-col gap-2">
                            <span className="text-sm font-medium">
                              {t("current-translation")}
                            </span>
                            <div className="flex flex-1 flex-col justify-between gap-3 rounded-lg bg-muted px-3 py-2">
                              <p
                                lang={languageTag}
                                dir="auto"
                                className="whitespace-pre-wrap break-words"
                              >
                                {conflicts[unit.id].translation ||
                                  t("removed-translation")}
                              </p>
                              {conflicts[unit.id].last_editor_id != null && (
                                <p className="text-xs text-muted-foreground">
                                  {t("last-editor", {
                                    id: String(
                                      conflicts[unit.id].last_editor_id,
                                    ),
                                  })}
                                </p>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                      {!conflicts[unit.id] && unit.last_editor_id != null && (
                        <p className="text-sm text-muted-foreground">
                          {t("last-editor", {
                            id: String(unit.last_editor_id),
                          })}
                        </p>
                      )}
                      {conflicts[unit.id] && (
                        <div className="flex flex-wrap gap-2">
                          {([true, false] as const).map((keepDraft) => (
                            <Button
                              key={String(keepDraft)}
                              type="button"
                              variant={keepDraft ? "default" : "secondary"}
                              onClick={() => {
                                if (keepDraft) {
                                  drafts.edit(
                                    unit,
                                    value,
                                    conflicts[unit.id].version,
                                  )
                                } else {
                                  drafts.discard(unit)
                                }
                                setConflicts((current) => {
                                  const updated = { ...current }
                                  delete updated[unit.id]
                                  return updated
                                })
                                mutation.reset()
                                editor.current?.focus()
                              }}
                            >
                              {t(keepDraft ? "keep-draft" : "use-saved")}
                            </Button>
                          ))}
                        </div>
                      )}
                      {unit.markup && (
                        <p
                          id="translation-format-help"
                          className="text-xs text-muted-foreground"
                        >
                          {t("markup-help")}
                        </p>
                      )}
                    </Field>
                  </FieldGroup>
                </div>
              </div>
              <div className="grid grid-cols-2 items-center gap-3 @min-[32rem]:flex @min-[32rem]:flex-wrap">
                <Button
                  type="button"
                  variant={preview ? "default" : "secondary"}
                  className="@min-[32rem]:me-auto"
                  aria-pressed={preview}
                  onClick={() => setPreview(!preview)}
                >
                  <EyeIcon data-icon="inline-start" />
                  {t("preview")}
                </Button>
                <Button type="button" variant="ghost" {...nextFieldProps}>
                  {t("skip")}
                </Button>
                <kbd className="hidden font-sans text-xs text-muted-foreground @min-[40rem]:inline">
                  {workspaceText("save-shortcut")}
                </kbd>
                <Button
                  type="submit"
                  size="lg"
                  aria-keyshortcuts="Control+Enter Meta+Enter"
                  className="col-span-2 h-auto min-h-10 whitespace-normal @min-[32rem]:w-64"
                  disabled={
                    !source.can_submit ||
                    !changed ||
                    savingFields.length > 0 ||
                    Boolean(conflicts[unit.id]) ||
                    mutation.isPending ||
                    recovery.isPending ||
                    isReloading
                  }
                >
                  {mutation.isPending
                    ? t("saving")
                    : saveDestination === "next-app"
                      ? "Save and open next app"
                      : saveDestination === selected
                        ? t("save")
                        : t("save-next")}
                  <ArrowRightIcon
                    data-icon="inline-end"
                    className="rtl:rotate-180"
                  />
                </Button>
              </div>
              {preview && (
                <div className="flex flex-col gap-2 rounded-lg bg-muted p-4">
                  <span className="text-xs font-semibold">
                    {t("preview-label")}
                  </span>
                  <div dir="auto" lang={value ? languageTag : "en"}>
                    {unit.markup ? (
                      <div
                        dangerouslySetInnerHTML={{
                          __html: sanitizeAppstreamDescription(
                            value || unit.source,
                          ),
                        }}
                      />
                    ) : (
                      <p className="whitespace-pre-wrap break-words">
                        {value || unit.source}
                      </p>
                    )}
                  </div>
                </div>
              )}
              {mutation.error && !conflicts[unit.id] && (
                <TranslationError
                  code={errorCode(mutation.error)}
                  appId={appId}
                />
              )}
              {!source.can_submit && !source.batch_error && (
                <Alert>
                  <AlertTitle role="heading" aria-level={2}>
                    {t("saving-unavailable")}
                  </AlertTitle>
                  <AlertDescription>
                    {t("submission-unavailable")}
                  </AlertDescription>
                </Alert>
              )}
              <p className="text-sm text-muted-foreground" role="status">
                {mutation.isSuccess &&
                mutation.variables.field.id === unit.id &&
                !changed
                  ? t("saved")
                  : source.batch_state === "queued"
                    ? t("queued")
                    : t("automatic-pr-help")}
              </p>
            </form>
          ) : (
            <p className="p-8">{t("no-fields")}</p>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <p>{t("editing-help")}</p>
        <p>
          {t("license", {
            license: source.metadata_license || t("license-missing"),
          })}
        </p>
        <a
          href={source.source_url}
          className="self-start break-all underline underline-offset-4"
        >
          {source.path}
        </a>
      </div>
    </section>
  )
}

function KeywordInputs({
  value,
  onEdit,
  languageName,
  firstInputRef,
  onKeyDown,
  ...editorProps
}: Pick<
  React.ComponentProps<typeof Input>,
  "variant" | "lang" | "dir" | "disabled" | "readOnly" | "onKeyDown"
> & {
  value: string
  onEdit: (text: string) => void
  languageName: string
  firstInputRef: React.RefCallback<HTMLInputElement>
}) {
  const keywords = value.split("\n")
  function editKeyword(index: number, term: string) {
    const updated = [...keywords]
    updated[index] = term
    onEdit(updated.join("\n").replace(/\n+$/, ""))
  }

  return (
    <>
      <p id="translation-format-help" className="text-sm text-muted-foreground">
        {t("keywords-help", { language: languageName })}
      </p>
      {(keywords.at(-1) ? [...keywords, ""] : keywords).map((term, index) => (
        <Input
          key={index}
          {...editorProps}
          className={translationInputStyles}
          ref={index === 0 ? firstInputRef : undefined}
          id={index === 0 ? "translation-text" : undefined}
          aria-label={t("keyword-label", {
            number: index + 1,
            language: languageName,
          })}
          aria-describedby="translation-original translation-format-help"
          placeholder={t("keyword-placeholder")}
          value={term}
          maxLength={Math.max(
            0,
            maxTranslationLength -
              value.length +
              term.length -
              (index === keywords.length ? 1 : 0),
          )}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              !event.ctrlKey &&
              !event.metaKey &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault()
              const next = event.currentTarget.nextElementSibling
              if (next instanceof HTMLInputElement) {
                next.focus()
              }
            } else {
              onKeyDown(event)
            }
          }}
          onPaste={(event) => {
            const pasted = event.clipboardData
              .getData("text")
              .replace(/\r\n?/g, "\n")
            if (!pasted.includes("\n") || editorProps.readOnly) {
              return
            }
            event.preventDefault()
            const input = event.currentTarget
            const container = input.parentElement
            const start = input.selectionStart ?? term.length
            const end = input.selectionEnd ?? start
            const available = input.maxLength - term.length + end - start
            const beforeCaret =
              term.slice(0, start) + pasted.slice(0, available)
            flushSync(() => editKeyword(index, beforeCaret + term.slice(end)))
            const lines = beforeCaret.split("\n")
            const inputs = container.querySelectorAll("input")
            const target =
              inputs[Math.min(index + lines.length - 1, inputs.length - 1)]
            target.focus()
            const caret = lines.at(-1).length
            target.setSelectionRange(caret, caret)
          }}
          onChange={(event) => {
            const input = event.currentTarget
            if (input.value) {
              editKeyword(index, input.value)
            } else {
              const container = input.parentElement
              flushSync(() => editKeyword(index, ""))
              if (!container.contains(input)) {
                container
                  .querySelector<HTMLInputElement>("input:last-of-type")
                  ?.focus()
              }
            }
          }}
        />
      ))}
    </>
  )
}

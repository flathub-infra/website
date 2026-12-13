"use client"

import axios from "axios"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useLocale, useTranslations } from "next-intl"
import {
  FormEvent,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import AdminLayoutClient from "src/components/AdminLayoutClient"
import {
  ApplicationCard,
  ApplicationCardButton,
} from "src/components/application/ApplicationCard"
import { ScheduledAppSelectionSection } from "src/components/application/ScheduledAppSelectionSection"
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@ui-sdk/react/collapsible"
import {
  ArrowUp,
  ArrowDown,
  Trash2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Plus,
  Search,
} from "lucide-react"
import Spinner from "src/components/Spinner"
import { useUserContext } from "src/context/user-info"
import {
  createCuratedAppSelectionAdminAppPicksAdminCuratedAppSelectionsPost,
  deleteCuratedAppSelectionAdminAppPicksAdminCuratedAppSelectionsSelectionIdDelete,
  getCuratedAppSelectionThemesAdminAppPicksAdminCuratedAppSelectionThemesGet,
  getCuratedAppSelectionsAdminAppPicksAdminCuratedAppSelectionsGet,
  getAppPickRecommendationsQualityModerationAppPickRecommendationsGet,
  getAppstreamAppstreamAppIdGet,
  GetUserinfoAuthUserinfoGet200,
  Permission,
  ScheduledSelectionAdmin,
  ScheduledSelectionInput,
  updateCuratedAppSelectionAdminAppPicksAdminCuratedAppSelectionsSelectionIdPut,
} from "src/codegen"
import {
  HOMEPAGE_CURATED_APP_SELECTION_LAYOUTS,
  HOMEPAGE_CURATED_APP_SELECTION_SLOTS,
  type HomepageCuratedAppSelectionLayout,
  type HomepageCuratedAppSelectionSlot,
} from "src/types/CuratedAppSelection"
import { getUtcDateString } from "src/utils/date"
import {
  canReplaceDirtyForm,
  createFormResetState,
  createInitialForm,
  isSelectionFormDirty,
  matchesAppSearch,
  partitionAndSortSelections,
  resolveThemeLabel,
  type SelectableApp,
  type SelectionFormState,
  type ThemeLabel,
} from "./homepage-selections"

const SLOT_LABELS: Record<HomepageCuratedAppSelectionSlot, string> = {
  "after-hero": "After hero",
  "after-top-apps": "After Top Apps",
  "after-first-category-block": "After first category block",
}

const LAYOUT_LABELS: Record<HomepageCuratedAppSelectionLayout, string> = {
  grid: "Grid",
  featured: "Featured screenshots",
}

const FIELD_CLASS =
  "h-12 w-full rounded-xl border-0 bg-flathub-gainsborow px-3 text-sm shadow-xs dark:bg-field-background-dark"
const SELECT_TRIGGER_CLASS = `${FIELD_CLASS} mt-2 text-flathub-dark-gunmetal hover:bg-flathub-gainsborow data-open:bg-flathub-gainsborow dark:text-flathub-lotion dark:hover:bg-field-background-dark dark:data-open:bg-field-background-dark [&>svg]:text-flathub-granite-gray dark:[&>svg]:text-flathub-gainsborow [&>svg]:opacity-100`
const SELECT_CONTENT_CLASS =
  "border-0 bg-flathub-white text-flathub-dark-gunmetal shadow-xl dark:bg-field-background-dark dark:text-flathub-lotion"
const SELECT_ITEM_CLASS =
  "cursor-pointer text-flathub-dark-gunmetal hover:bg-flathub-celestial-blue-dark hover:text-flathub-white focus:bg-flathub-celestial-blue-dark focus:text-flathub-white data-[highlighted]:bg-flathub-celestial-blue-dark data-[highlighted]:text-flathub-white dark:text-flathub-lotion"

type ScheduledSelectionView = Omit<
  ScheduledSelectionAdmin,
  "slot" | "layout"
> & {
  slot: HomepageCuratedAppSelectionSlot
  layout: HomepageCuratedAppSelectionLayout
  appDetails: SelectableApp[]
}

interface SaveSelectionVariables {
  selectionId?: number
  body: ScheduledSelectionInput
  appDetails: SelectableApp[]
}

function todayString() {
  return getUtcDateString()
}

function appFallback(appId: string): SelectableApp {
  return {
    id: appId,
    name: appId,
    subtitle: "Appstream data unavailable",
    missingAppstream: true,
    icon: "",
    keywords: [],
  }
}

function toSelectionView(
  selection: ScheduledSelectionAdmin,
  appDetails: SelectableApp[],
): ScheduledSelectionView {
  const appDetailsById = new Map(appDetails.map((app) => [app.id, app]))
  const sortedApps = selection.apps
    .slice()
    .sort((a, b) => a.position - b.position)

  return {
    ...selection,
    slot: selection.slot as HomepageCuratedAppSelectionSlot,
    layout: selection.layout as HomepageCuratedAppSelectionLayout,
    apps: sortedApps,
    appDetails: sortedApps.map(
      (app) => appDetailsById.get(app.app_id) ?? appFallback(app.app_id),
    ),
  }
}

async function getSelectableApp(
  appId: string,
  locale: string,
): Promise<SelectableApp> {
  try {
    const response = await getAppstreamAppstreamAppIdGet(appId, {
      locale,
    })
    const appstream = response.data

    if (!("summary" in appstream) || typeof appstream.summary !== "string") {
      return appFallback(appId)
    }

    return {
      id: appstream.id,
      name: appstream.name,
      subtitle: appstream.summary,
      metadata: appstream.metadata,
      screenshots:
        "screenshots" in appstream ? appstream.screenshots : undefined,
      icon: "icon" in appstream && appstream.icon ? appstream.icon : "",
      keywords:
        "keywords" in appstream && Array.isArray(appstream.keywords)
          ? appstream.keywords
          : [],
    }
  } catch {
    return appFallback(appId)
  }
}

function getErrorMessage(error: unknown) {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail
    if (typeof detail === "string") {
      return detail
    }

    if (Array.isArray(detail)) {
      const messages = detail
        .map((item) => {
          if (typeof item === "string") {
            return item
          }

          if (item && typeof item === "object" && "msg" in item) {
            return String(item.msg)
          }

          return null
        })
        .filter((message): message is string => !!message)

      if (messages.length > 0) {
        return messages.join(" ")
      }
    }
  }

  if (error instanceof Error) {
    return error.message
  }

  return "An unexpected error occurred."
}

export default function HomepageSelectionsClient() {
  const locale = useLocale()
  const t = useTranslations()
  const user = useUserContext()
  const queryClient = useQueryClient()
  const canModerate = !!user.info?.permissions.some(
    (permission) => permission === Permission["quality-moderation"],
  )

  const recommendationDate = todayString()
  const initialForm = useMemo(
    () => createInitialForm(recommendationDate),
    [recommendationDate],
  )
  const [form, setForm] = useState<SelectionFormState>(initialForm)
  const [pristineForm, setPristineForm] =
    useState<SelectionFormState>(initialForm)
  const [pickerResetGeneration, setPickerResetGeneration] = useState(0)
  const [formError, setFormError] = useState<string | null>(null)
  const [formSuccess, setFormSuccess] = useState<string | null>(null)

  const resetForm = (successMessage: string | null = null) => {
    const reset = createFormResetState(
      todayString(),
      pickerResetGeneration,
      successMessage,
    )
    setForm(reset.form)
    setPristineForm(reset.pristineForm)
    setPickerResetGeneration(reset.pickerResetGeneration)
    setFormError(reset.formError)
    setFormSuccess(reset.formSuccess)
  }

  const themesQuery = useQuery({
    queryKey: ["curated-app-selection-themes"],
    queryFn: async () => {
      const response =
        await getCuratedAppSelectionThemesAdminAppPicksAdminCuratedAppSelectionThemesGet(
          { withCredentials: true },
        )

      return response.data
    },
    enabled: canModerate,
  })

  const selectionsQuery = useQuery({
    queryKey: ["curated-app-selections-admin", locale],
    queryFn: async (): Promise<ScheduledSelectionView[]> => {
      const response =
        await getCuratedAppSelectionsAdminAppPicksAdminCuratedAppSelectionsGet({
          withCredentials: true,
        })
      const selections = response.data
      const appIds = Array.from(
        new Set(
          selections.flatMap((selection) =>
            selection.apps.map((app) => app.app_id),
          ),
        ),
      )
      const appDetails = await Promise.all(
        appIds.map(async (appId): Promise<[string, SelectableApp]> => [
          appId,
          await getSelectableApp(appId, locale),
        ]),
      )
      const appDetailsById = new Map(appDetails)

      return selections.map((selection) =>
        toSelectionView(
          selection,
          selection.apps.map(
            (app) => appDetailsById.get(app.app_id) ?? appFallback(app.app_id),
          ),
        ),
      )
    },
    enabled: canModerate,
  })

  const recommendationsQuery = useQuery({
    queryKey: [
      "curated-app-selection-recommendations",
      recommendationDate,
      locale,
    ],
    queryFn: async (): Promise<SelectableApp[]> => {
      const recommendations =
        await getAppPickRecommendationsQualityModerationAppPickRecommendationsGet(
          { recommendation_date: recommendationDate },
          { withCredentials: true },
        )
      const apps = await Promise.allSettled(
        recommendations.data.recommendations.map((app) =>
          getSelectableApp(app.app_id, locale),
        ),
      )

      return apps
        .filter(
          (result): result is PromiseFulfilledResult<SelectableApp> =>
            result.status === "fulfilled",
        )
        .map((result) => result.value)
        .sort((a, b) => a.name.localeCompare(b.name))
    },
    enabled: canModerate,
  })

  const themesById = useMemo(
    () => new Map((themesQuery.data ?? []).map((theme) => [theme.id, theme])),
    [themesQuery.data],
  )

  const themeLabelsById = useMemo(
    () =>
      new Map(
        (themesQuery.data ?? []).map((theme) => [
          theme.id,
          resolveThemeLabel(theme, t.has, t),
        ]),
      ),
    [t, themesQuery.data],
  )
  const availableApps = useMemo(() => {
    const selectedAppIds = new Set(form.apps.map((app) => app.id))
    return (recommendationsQuery.data ?? []).filter(
      (app) => !selectedAppIds.has(app.id),
    )
  }, [form.apps, recommendationsQuery.data])

  const partitionedSelections = useMemo(
    () =>
      partitionAndSortSelections(
        selectionsQuery.data ?? [],
        recommendationDate,
      ),
    [recommendationDate, selectionsQuery.data],
  )

  const saveSelection = useMutation({
    mutationFn: async ({ selectionId, body }: SaveSelectionVariables) => {
      if (selectionId) {
        const response =
          await updateCuratedAppSelectionAdminAppPicksAdminCuratedAppSelectionsSelectionIdPut(
            selectionId,
            body,
            { withCredentials: true },
          )

        return response.data
      }

      const response =
        await createCuratedAppSelectionAdminAppPicksAdminCuratedAppSelectionsPost(
          body,
          { withCredentials: true },
        )

      return response.data
    },
    onSuccess: async (selection, variables) => {
      const selectionView = toSelectionView(selection, variables.appDetails)
      queryClient.setQueryData<ScheduledSelectionView[]>(
        ["curated-app-selections-admin", locale],
        (currentSelections = []) => [
          selectionView,
          ...currentSelections.filter(
            (currentSelection) => currentSelection.id !== selectionView.id,
          ),
        ],
      )
      resetForm(
        variables.selectionId ? "Selection saved." : "Selection created.",
      )
      await queryClient.invalidateQueries({
        queryKey: ["curated-app-selections-admin"],
      })
    },
    onError: (error) => {
      setFormSuccess(null)
      setFormError(getErrorMessage(error))
    },
  })

  const deleteSelection = useMutation({
    mutationFn: async (selectionId: number) => {
      await deleteCuratedAppSelectionAdminAppPicksAdminCuratedAppSelectionsSelectionIdDelete(
        selectionId,
        { withCredentials: true },
      )
    },
    onSuccess: async (_data, selectionId) => {
      if (form.editingId === selectionId) {
        resetForm("Selection deleted.")
      } else {
        setFormError(null)
        setFormSuccess("Selection deleted.")
      }
      await queryClient.invalidateQueries({
        queryKey: ["curated-app-selections-admin"],
      })
    },
    onError: (error) => {
      setFormSuccess(null)
      setFormError(getErrorMessage(error))
    },
  })

  const chooseApp = (app: SelectableApp, replaceId?: string) => {
    setForm((current) => {
      if (current.apps.some((selectedApp) => selectedApp.id === app.id)) {
        return current
      }

      return {
        ...current,
        apps: replaceId
          ? current.apps.map((selected) =>
              selected.id === replaceId ? app : selected,
            )
          : [...current.apps, app],
      }
    })
  }

  const moveApp = (index: number, offset: -1 | 1) => {
    setForm((current) => {
      const targetIndex = index + offset
      if (targetIndex < 0 || targetIndex >= current.apps.length) {
        return current
      }

      const apps = current.apps.slice()
      const app = apps[index]
      apps[index] = apps[targetIndex]
      apps[targetIndex] = app

      return { ...current, apps }
    })
  }

  const removeApp = (appId: string) => {
    setForm((current) => ({
      ...current,
      apps: current.apps.filter((app) => app.id !== appId),
    }))
  }

  const editSelection = (selection: ScheduledSelectionView) => {
    if (
      !canReplaceDirtyForm(isSelectionFormDirty(form, pristineForm), () =>
        window.confirm("Discard the current unsaved selection draft?"),
      )
    ) {
      return
    }

    const nextForm: SelectionFormState = {
      editingId: selection.id,
      themeId: selection.theme_id.toString(),
      slot: selection.slot,
      layout: selection.layout,
      startsAt: selection.starts_at,
      endsAt: selection.ends_at,
      enabled: selection.enabled,
      apps: selection.appDetails,
    }
    setForm(nextForm)
    setPristineForm(nextForm)
    setPickerResetGeneration((generation) => generation + 1)
    setFormError(null)
    setFormSuccess(null)
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  const blockedSelections = (selectionsQuery.data ?? []).filter(
    (item) =>
      item.slot === form.slot && item.enabled && item.id !== form.editingId,
  )
  const overlap = blockedSelections.find(
    (item) => item.starts_at <= form.endsAt && form.startsAt <= item.ends_at,
  )

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFormError(null)
    setFormSuccess(null)

    if (!form.themeId) {
      setFormError("Choose a selection theme.")
      return
    }

    if (!form.startsAt || !form.endsAt) {
      setFormError("Choose a start and end date.")
      return
    }

    if (form.startsAt > form.endsAt) {
      setFormError("Start date must not be after end date.")
      return
    }

    if (form.apps.length === 0) {
      setFormError("Choose at least one app.")
      return
    }

    if (form.layout === "featured" && form.apps.length > 3) {
      setFormError("Featured selections can contain at most three apps.")
      return
    }

    if (form.enabled && overlap) {
      setFormError(
        "Choose dates that are not blocked in this slot, or leave this selection disabled.",
      )
      return
    }

    saveSelection.mutate({
      selectionId: form.editingId,
      appDetails: form.apps,
      body: {
        theme_id: Number(form.themeId),
        slot: form.slot,
        layout: form.layout,
        starts_at: form.startsAt,
        ends_at: form.endsAt,
        enabled: form.enabled,
        apps: form.apps.map((app, position) => ({
          app_id: app.id,
          position,
        })),
      },
    })
  }

  const isLoading =
    themesQuery.isPending ||
    selectionsQuery.isPending ||
    recommendationsQuery.isPending
  const isError =
    themesQuery.isError ||
    selectionsQuery.isError ||
    recommendationsQuery.isError

  return (
    <AdminLayoutClient
      condition={(info: GetUserinfoAuthUserinfoGet200) =>
        info.permissions.some(
          (permission) => permission === Permission["quality-moderation"],
        )
      }
    >
      <div className="admin-page-content space-y-6 dark:scheme-dark">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
              Homepage selections
            </h1>
            {!isLoading && !isError && (
              <a
                href="#scheduled-selections"
                className="mt-3 inline-block text-sm font-semibold underline underline-offset-4 xl:hidden"
              >
                View schedule
              </a>
            )}
          </div>
          {!isLoading && !isError && (
            <div className="flex flex-wrap gap-3">
              <label className="flex items-center gap-2 text-sm font-semibold">
                <Switch
                  checked={form.enabled}
                  onCheckedChange={(enabled) =>
                    setForm((current) => ({ ...current, enabled }))
                  }
                />{" "}
                Enabled on public homepage
              </label>
              <Button
                type="submit"
                form="homepage-selection-editor"
                className="bg-flathub-celestial-blue-dark text-white hover:bg-flathub-celestial-blue-dark/90"
                disabled={saveSelection.isPending}
              >
                {saveSelection.isPending
                  ? "Saving..."
                  : form.editingId
                    ? "Save selection"
                    : "Create selection"}
              </Button>
              {form.editingId && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    resetForm()
                  }}
                >
                  Cancel edit
                </Button>
              )}
            </div>
          )}
        </div>

        {isLoading ? (
          <Spinner size="m" />
        ) : isError ? (
          <Card className="p-6">
            <h2 className="text-2xl font-bold">Could not load selections</h2>
            <p className="text-sm text-flathub-granite-gray dark:text-flathub-gainsborow">
              Refresh the page and try again.
            </p>
          </Card>
        ) : (
          <div className="grid min-w-0 gap-6">
            <Card className="min-w-0 p-4 sm:p-6">
              <form
                aria-label={
                  form.editingId ? "Edit selection" : "Create selection"
                }
                id="homepage-selection-editor"
                className="space-y-6"
                onSubmit={handleSubmit}
              >
                {formError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-destructive/10 p-3 text-sm text-error-text"
                  >
                    {formError}
                  </div>
                )}

                {formSuccess && (
                  <div
                    role="status"
                    className="rounded-xl bg-flathub-status-green/15 p-3 text-sm text-foreground"
                  >
                    {formSuccess}
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2 sm:gap-4">
                  <div className="block min-w-0 text-sm font-semibold">
                    <span>Theme</span>
                    <Select
                      value={form.themeId || null}
                      placeholder="Select a theme"
                      onValueChange={(value) =>
                        setForm((current) => ({
                          ...current,
                          themeId: value,
                        }))
                      }
                    >
                      <SelectTrigger
                        className={SELECT_TRIGGER_CLASS}
                        aria-label="Theme"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className={SELECT_CONTENT_CLASS}>
                        <SelectGroup>
                          {(themesQuery.data ?? []).map((theme) => {
                            const label = themeLabelsById.get(theme.id)
                            const title = `${label?.title ?? theme.name}${theme.enabled ? "" : " (disabled)"}`

                            return (
                              <SelectItem
                                key={theme.id}
                                value={theme.id.toString()}
                                label={title}
                                disabled={!theme.enabled}
                                className={SELECT_ITEM_CLASS}
                                description={
                                  label?.subtitle ? (
                                    <span className="text-xs opacity-75">
                                      {label.subtitle}
                                    </span>
                                  ) : undefined
                                }
                              >
                                {title}
                              </SelectItem>
                            )
                          })}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="block min-w-0 text-sm font-semibold">
                    <span>Homepage slot</span>
                    <Select
                      value={form.slot}
                      onValueChange={(value) =>
                        setForm((current) => ({
                          ...current,
                          slot: value as HomepageCuratedAppSelectionSlot,
                        }))
                      }
                    >
                      <SelectTrigger
                        className={SELECT_TRIGGER_CLASS}
                        aria-label="Homepage slot"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className={SELECT_CONTENT_CLASS}>
                        <SelectGroup>
                          {HOMEPAGE_CURATED_APP_SELECTION_SLOTS.map((slot) => (
                            <SelectItem
                              key={slot}
                              value={slot}
                              className={SELECT_ITEM_CLASS}
                            >
                              {SLOT_LABELS[slot]}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="block min-w-0 text-sm font-semibold">
                    <span>Layout</span>
                    <Select
                      value={form.layout}
                      onValueChange={(value) =>
                        setForm((current) => ({
                          ...current,
                          layout: value as HomepageCuratedAppSelectionLayout,
                        }))
                      }
                    >
                      <SelectTrigger
                        className={SELECT_TRIGGER_CLASS}
                        aria-label="Layout"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className={SELECT_CONTENT_CLASS}>
                        <SelectGroup>
                          {HOMEPAGE_CURATED_APP_SELECTION_LAYOUTS.map(
                            (layout) => (
                              <SelectItem
                                key={layout}
                                value={layout}
                                className={SELECT_ITEM_CLASS}
                              >
                                {LAYOUT_LABELS[layout]}
                              </SelectItem>
                            ),
                          )}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                    {form.layout === "featured" ? (
                      <p className="mt-2 text-xs font-normal text-flathub-granite-gray dark:text-flathub-gainsborow">
                        Up to three apps with screenshots, side by side on
                        desktop and stacked on mobile.
                      </p>
                    ) : null}
                  </div>
                </div>
                <DaySchedule
                  key={`calendar-${pickerResetGeneration}-${form.slot}`}
                  initialDay={form.startsAt || recommendationDate}
                  draft={form}
                  onRangeChange={(startsAt, endsAt) =>
                    setForm((current) => ({ ...current, startsAt, endsAt }))
                  }
                  scheduled={blockedSelections}
                  rangeBlocked={form.enabled && !!overlap}
                  themeLabelsById={themeLabelsById}
                  onEdit={editSelection}
                />
                <SelectionApps
                  themeLabel={themeLabelsById.get(Number(form.themeId))}
                  key={`apps-${pickerResetGeneration}`}
                  form={form}
                  themeKey={themesById.get(Number(form.themeId))?.key}
                  availableApps={availableApps}
                  onChoose={chooseApp}
                  onMove={moveApp}
                  onRemove={removeApp}
                />
              </form>
            </Card>

            <section
              id="scheduled-selections"
              className="scroll-mt-20 space-y-4"
            >
              <h2 className="text-2xl font-bold">Scheduled selections</h2>
              <h3 className="text-lg font-semibold">Active and upcoming</h3>
              {partitionedSelections.current.length === 0 ? (
                <Card className="p-6">
                  <p className="text-sm text-flathub-granite-gray dark:text-flathub-gainsborow">
                    {(selectionsQuery.data ?? []).length === 0
                      ? "No homepage selections have been scheduled yet."
                      : "No active or upcoming homepage selections."}
                  </p>
                </Card>
              ) : (
                <ScheduledSelectionCards
                  selections={partitionedSelections.current}
                  themesById={themesById}
                  themeLabelsById={themeLabelsById}
                  deleting={deleteSelection.isPending}
                  onEdit={editSelection}
                  onDelete={(selectionId) =>
                    deleteSelection.mutate(selectionId)
                  }
                />
              )}

              {partitionedSelections.past.length > 0 ? (
                <details className="rounded-xl border-0 bg-flathub-white dark:bg-flathub-arsenic">
                  <summary className="cursor-pointer px-6 py-4 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2">
                    Past selections ({partitionedSelections.past.length})
                  </summary>
                  <div className="p-4">
                    <ScheduledSelectionCards
                      selections={partitionedSelections.past}
                      themesById={themesById}
                      themeLabelsById={themeLabelsById}
                      deleting={deleteSelection.isPending}
                      onEdit={editSelection}
                      onDelete={(selectionId) =>
                        deleteSelection.mutate(selectionId)
                      }
                    />
                  </div>
                </details>
              ) : null}
            </section>
          </div>
        )}
      </div>
    </AdminLayoutClient>
  )
}

function offsetDay(day: string, offset: number) {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}

const CALENDAR_KEY_OFFSETS: Record<string, number> = {
  ArrowRight: 7,
  ArrowLeft: -7,
  ArrowUp: -1,
  ArrowDown: 1,
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

function shiftMonth(month: string, offset: number) {
  const date = new Date(`${month}-01T00:00:00Z`)
  date.setUTCMonth(date.getUTCMonth() + offset)
  return date.toISOString().slice(0, 7)
}

function DaySchedule({
  onRangeChange,
  initialDay,
  draft,
  scheduled,
  rangeBlocked,
  themeLabelsById,
  onEdit,
}: {
  onRangeChange: (start: string, end: string) => void
  initialDay: string
  draft: SelectionFormState
  scheduled: ScheduledSelectionView[]
  rangeBlocked: boolean
  themeLabelsById: Map<number, ThemeLabel>
  onEdit: (selection: ScheduledSelectionView) => void
}) {
  const locale = useLocale()
  const [focusedDay, setDay] = useState(initialDay)
  const [month, setMonth] = useState(initialDay.slice(0, 7))
  const grid = useRef<HTMLDivElement>(null)
  const [months, setMonths] = useState(4)
  const [anchor, setAnchor] = useState<string | null>(null)
  useEffect(() => {
    const el = grid.current
    if (!el) {
      return
    }
    const observer = new ResizeObserver(([entry]) =>
      setMonths(
        Math.max(
          2,
          Math.min(12, Math.floor((entry.contentRect.width - 48) / 100)),
        ),
      ),
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const start = `${month}-01`
  const end = `${shiftMonth(month, months)}-01`
  const day = focusedDay >= start && focusedDay < end ? focusedDay : start
  const monday = offsetDay(start, -((new Date(start).getUTCDay() + 6) % 7))
  const weeks: string[] = []
  for (let week = monday; week < end; week = offsetDay(week, 7)) {
    weeks.push(week)
  }
  const monthFormat = new Intl.DateTimeFormat(locale, {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  })
  const selectionAt = (date: string) =>
    scheduled.find((item) => item.starts_at <= date && date <= item.ends_at)
  const active = selectionAt(day)
  const titleOf = (item: ScheduledSelectionView) =>
    themeLabelsById.get(item.theme_id)?.title ?? item.theme_key
  const pickDate = (date: string) => {
    setDay(date)
    const first = anchor && anchor < date ? anchor : date
    const last = anchor && anchor > date ? anchor : date
    onRangeChange(first, last)
    setAnchor(anchor || (draft.enabled && selectionAt(date)) ? null : date)
  }
  const page = (offset: number) => {
    const next = shiftMonth(month, offset)
    setMonth(next)
    setDay(`${next}-01`)
  }
  return (
    <section
      aria-label="Slot calendar"
      className="w-full min-w-0 rounded-xl bg-card p-3 sm:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{SLOT_LABELS[draft.slot]}</h3>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Previous months"
            onClick={() => page(-months)}
          >
            <ChevronLeft />
          </Button>
          <span className="text-sm font-semibold">
            {monthFormat.format(new Date(start))} to{" "}
            {monthFormat.format(new Date(offsetDay(end, -1)))}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Next months"
            onClick={() => page(months)}
          >
            <ChevronRight />
          </Button>
        </div>
      </div>
      <div ref={grid} className="mt-3 overflow-x-auto">
        <div
          className="grid grid-cols-[auto_repeat(var(--weeks),minmax(1rem,1fr))] items-center gap-1 p-1"
          style={{ "--weeks": weeks.length } as React.CSSProperties}
        >
          {Array.from({ length: months }, (_, offset) => {
            const first = `${shiftMonth(month, offset)}-01`
            const col = weeks.findIndex((week) => offsetDay(week, 6) >= first)
            return (
              <span
                key={first}
                className="col-span-3 col-start-(--column) row-start-1 text-xs font-semibold whitespace-nowrap"
                style={{ "--column": col + 2 } as React.CSSProperties}
              >
                {monthFormat.format(new Date(first))}
              </span>
            )
          })}
          {WEEKDAYS.map((name, index) => (
            <span
              key={name}
              className="sticky start-0 z-10 col-start-1 row-start-(--row) flex items-center bg-card pe-2 text-xs"
              style={{ "--row": index + 2 } as React.CSSProperties}
            >
              {index === 0 || index === 2 || index === 4 ? name : ""}
            </span>
          ))}
          {weeks.flatMap((week, col) =>
            WEEKDAYS.map((_, row) => {
              const date = offsetDay(week, row)
              if (date < start || date >= end) {
                return null
              }
              const item = selectionAt(date)
              const inDraft =
                !!draft.startsAt &&
                draft.startsAt <= date &&
                date <= draft.endsAt
              const label = `${date}: ${item ? `Blocked by ${titleOf(item)}` : "Available"}${inDraft ? ", draft range" : ""}`
              return (
                <button
                  type="button"
                  key={date}
                  style={
                    {
                      "--column": col + 2,
                      "--row": row + 2,
                    } as React.CSSProperties
                  }
                  tabIndex={day === date ? 0 : -1}
                  data-day={date}
                  onKeyDown={(event) => {
                    const offset = CALENDAR_KEY_OFFSETS[event.key]
                    if (!offset) {
                      return
                    }
                    event.preventDefault()
                    const next = offsetDay(date, offset)
                    const button =
                      event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(
                        `[data-day="${next}"]`,
                      )
                    if (button) {
                      setDay(next)
                      button.focus()
                    }
                  }}
                  aria-pressed={day === date}
                  aria-label={label}
                  title={label}
                  onClick={() => pickDate(date)}
                  className={`relative col-start-(--column) row-start-(--row) aspect-square w-full cursor-pointer rounded-sm hover:outline-2 focus-visible:outline-2 aria-pressed:outline-2 aria-pressed:outline-offset-1 ${item ? "bg-flathub-celestial-blue-dark dark:bg-flathub-celestial-blue-light" : "bg-flathub-gainsborow dark:bg-flathub-granite-gray"}`}
                >
                  {inDraft && (
                    <span
                      aria-hidden
                      className="absolute inset-0 m-auto size-2 rounded-full bg-flathub-status-yellow dark:bg-flathub-status-yellow-dark"
                    />
                  )}
                </button>
              )
            }),
          )}
        </div>
      </div>
      <div className="mt-3 flex flex-col gap-2 text-sm">
        <div className="flex flex-wrap gap-4">
          <span className="flex items-center gap-2">
            <span className="size-3 rounded-sm bg-flathub-gainsborow dark:bg-flathub-granite-gray" />
            Available
          </span>
          <span className="flex items-center gap-2">
            <span className="size-3 rounded-sm bg-flathub-celestial-blue-dark dark:bg-flathub-celestial-blue-light" />
            Blocked
          </span>
          <span className="flex items-center gap-2">
            <span className="size-2 rounded-full bg-flathub-status-yellow dark:bg-flathub-status-yellow-dark" />
            Draft range
          </span>
        </div>
        <p aria-live="polite">
          <strong>
            {draft.startsAt} to {draft.endsAt} UTC
          </strong>
          {" · "}
          {anchor
            ? "Choose the end date, or keep this single day."
            : "Choose a start date, then an end date."}
        </p>
        {rangeBlocked && (
          <p role="alert" className="text-sm font-semibold">
            This range includes blocked dates. Choose an available range.
          </p>
        )}
        <p aria-live="polite">
          {day}:{" "}
          {active ? (
            <button
              type="button"
              className="font-semibold underline"
              onClick={() => onEdit(active)}
            >
              {titleOf(active)}
            </button>
          ) : (
            "Available"
          )}
        </p>
      </div>
    </section>
  )
}

function SelectionApps({
  themeLabel,
  themeKey,
  form,
  availableApps,
  onChoose,
  onMove,
  onRemove,
}: {
  themeLabel?: ThemeLabel
  themeKey?: string
  form: SelectionFormState
  availableApps: SelectableApp[]
  onChoose: (app: SelectableApp, replaceId?: string) => void
  onMove: (index: number, offset: -1 | 1) => void
  onRemove: (id: string) => void
}) {
  const [expanded, setExpanded] = useState<string | null>(null)
  const focusAfterChoice = useRef<string | null>(null)
  const selectedApps = form.apps
  const addApp =
    form.layout === "featured" && selectedApps.length >= 3 ? null : (
      <div>
        <AppPicker
          apps={availableApps}
          position={selectedApps.length + 1}
          open={expanded === "add"}
          onOpenChange={(open) => setExpanded(open ? "add" : null)}
          onChoose={(app) => {
            if (form.layout === "featured" && selectedApps.length === 2) {
              focusAfterChoice.current = app.id
            }
            onChoose(app)
          }}
        />
      </div>
    )
  return (
    <section aria-label="Editable homepage preview" className="space-y-2">
      <h3 className="font-semibold">Homepage preview</h3>
      <ScheduledAppSelectionSection
        selection={{
          id: form.editingId ?? 0,
          themeKey: themeKey ?? "",
          slot: form.slot,
          layout: form.layout,
          apps: selectedApps.map((app) => ({ ...app, summary: app.subtitle })),
        }}
        editor={{
          title: themeLabel?.title ?? "Choose a theme",
          description: themeLabel?.subtitle,
          addApp,
          renderItem: (index, card, media) => {
            const app = selectedApps[index]
            const featured = form.layout === "featured"
            const replacing = expanded === app.id
            return (
              <div
                className={cn(
                  "min-w-0",
                  featured && "@container",
                  replacing && "col-span-full",
                )}
              >
                <div
                  className={cn(
                    featured && "grid gap-x-5 gap-y-2 py-2",
                    featured &&
                      !replacing &&
                      "md:grid-cols-[minmax(0,1fr)_auto]",
                  )}
                >
                  <div
                    className={cn(
                      "grid min-w-0",
                      featured && "row-start-2",
                      featured && !replacing && "md:col-start-1 md:row-start-1",
                    )}
                  >
                    {card}
                  </div>
                  <div
                    className={cn(
                      "flex flex-wrap items-start gap-1",
                      featured ? "row-start-1 justify-end" : "my-2",
                      featured &&
                        !replacing &&
                        "md:col-start-2 md:grid md:grid-cols-3 md:self-start md:[&>:first-child]:col-span-3",
                    )}
                  >
                    <AppPicker
                      selected={app}
                      open={expanded === app.id}
                      onOpenChange={(open) => setExpanded(open ? app.id : null)}
                      position={index + 1}
                      apps={availableApps}
                      onTriggerMount={(button) => {
                        if (focusAfterChoice.current === app.id) {
                          button.focus()
                          focusAfterChoice.current = null
                        }
                      }}
                      onChoose={(next) => {
                        focusAfterChoice.current = next.id
                        onChoose(next, app.id)
                      }}
                    />

                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Move up"
                      title="Move up"
                      disabled={index === 0}
                      onClick={() => onMove(index, -1)}
                    >
                      <ArrowUp className="size-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Move down"
                      title="Move down"
                      disabled={index === selectedApps.length - 1}
                      onClick={() => onMove(index, 1)}
                    >
                      <ArrowDown className="size-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Remove"
                      title="Remove"
                      onClick={() => onRemove(app.id)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>
                {media}
              </div>
            )
          },
        }}
      />
      {form.layout === "featured" && selectedApps.length > 3 && (
        <p role="alert" className="text-sm">
          Remove apps until three remain, or choose Grid.
        </p>
      )}
      {selectedApps.some((app) => app.missingAppstream) && (
        <p className="text-sm">
          Apps without Appstream data are omitted from the public homepage.
        </p>
      )}
    </section>
  )
}

function focusSearch(input: HTMLInputElement | null) {
  input?.focus()
}

function AppPicker({
  open,
  onOpenChange,
  apps,
  position,
  selected,
  onChoose,
  onTriggerMount,
}: {
  apps: SelectableApp[]
  open: boolean
  onOpenChange: (open: boolean) => void
  position: number
  selected?: SelectableApp
  onChoose: (app: SelectableApp) => void
  onTriggerMount?: (button: HTMLButtonElement) => void
}) {
  const trigger = useRef<HTMLButtonElement>(null)
  const [query, setQuery] = useState("")
  const deferredQuery = useDeferredValue(query)
  const matchingApps = open
    ? apps.filter((app) => matchesAppSearch(app, deferredQuery))
    : []
  const close = () => {
    onOpenChange(false)
    trigger.current?.focus()
  }
  const label = selected ? `Replace ${selected.name}` : "Add app"
  return (
    <Collapsible
      className={selected && !open ? "w-auto" : "w-full"}
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next)
        setQuery("")
      }}
    >
      <CollapsibleTrigger
        ref={(button) => {
          trigger.current = button
          if (button) {
            onTriggerMount?.(button)
          }
        }}
        render={
          selected ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              aria-label={label}
              className="bg-current/15 hover:bg-current/15 hover:underline dark:hover:bg-current/15"
            >
              Replace
              <ChevronDown className="size-4" />
            </Button>
          ) : (
            <Button
              type="button"
              variant="secondary"
              size="lg"
              title="Add app"
              aria-label="Add app"
              className="absolute end-4 top-4 h-11 gap-2 rounded-full bg-current/15 px-4 font-semibold hover:bg-current/15 hover:underline sm:end-6 sm:top-6 dark:hover:bg-current/15"
            >
              <Plus aria-hidden className="size-6" />
              Add app
            </Button>
          )
        }
      />
      <CollapsiblePanel
        role="region"
        aria-label={label}
        className="mt-3 rounded-xl bg-muted p-3"
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault()
            close()
          }
          if (
            event.key === "Enter" &&
            event.target instanceof HTMLInputElement
          ) {
            event.preventDefault()
          }
        }}
      >
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3">
            <h4 className="font-semibold">
              {selected ? label : `Add to position ${position}`}
            </h4>
            <Button type="button" size="sm" variant="secondary" onClick={close}>
              Cancel
            </Button>
          </div>
          <div className="relative">
            <Search
              aria-hidden
              className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2"
            />
            <Input
              ref={focusSearch}
              type="search"
              aria-label="Search recommended apps"
              placeholder="Search recommended apps"
              value={query}
              className="h-10 border-0 ps-9 focus-visible:ring-2"
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
        </div>
        <div className="mt-3 grid max-h-96 gap-3 overflow-auto p-1 sm:grid-cols-2">
          {matchingApps.map((app) => (
            <ApplicationCardButton
              key={app.id}
              application={{ ...app, summary: app.subtitle }}
              className="h-auto"
              onClick={() => {
                close()
                onChoose(app)
              }}
            />
          ))}
          {!matchingApps.length && (
            <p className="p-2 text-sm">
              {apps.length
                ? "No recommended apps match this search."
                : "No more recommended apps available."}
            </p>
          )}
        </div>
      </CollapsiblePanel>
    </Collapsible>
  )
}

function ScheduledSelectionCards({
  selections,
  themesById,
  themeLabelsById,
  deleting,
  onEdit,
  onDelete,
}: {
  selections: ScheduledSelectionView[]
  themesById: Map<number, { name: string }>
  themeLabelsById: Map<number, ThemeLabel>
  deleting: boolean
  onEdit: (selection: ScheduledSelectionView) => void
  onDelete: (selectionId: number) => void
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {selections.map((selection) => {
        const theme = themesById.get(selection.theme_id)
        const label = themeLabelsById.get(selection.theme_id)

        return (
          <Card key={selection.id}>
            <CardHeader>
              <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
                <div>
                  <h3 className="text-xl font-bold">
                    {label?.title ?? theme?.name ?? selection.theme_key}
                  </h3>
                  {label?.subtitle ? (
                    <p className="mt-1 text-sm text-flathub-granite-gray dark:text-flathub-gainsborow">
                      {label.subtitle}
                    </p>
                  ) : null}
                  <p className="mt-2 text-sm text-flathub-granite-gray dark:text-flathub-gainsborow">
                    {SLOT_LABELS[selection.slot]} ·{" "}
                    {LAYOUT_LABELS[selection.layout]} · {selection.starts_at} to{" "}
                    {selection.ends_at}
                  </p>
                </div>
                <Badge variant="static" className="w-fit border-0">
                  {selection.enabled ? "Enabled" : "Disabled"}
                </Badge>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => onEdit(selection)}
                >
                  Edit
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={deleting}
                  onClick={() => {
                    if (
                      window.confirm("Delete this homepage selection schedule?")
                    ) {
                      onDelete(selection.id)
                    }
                  }}
                >
                  Delete
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <ol className="space-y-2">
                {selection.appDetails.map((app) => (
                  <li key={app.id}>
                    <ApplicationCard
                      application={{ ...app, summary: app.subtitle }}
                      className="h-auto"
                    />
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}

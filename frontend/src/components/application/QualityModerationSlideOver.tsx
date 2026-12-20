import {
  UseQueryResult,
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import Spinner from "../Spinner"
import clsx from "clsx"
import { useId, useState } from "react"
import { AxiosResponse } from "axios"
import {
  CheckIcon,
  CheckCircleIcon,
  ChevronUpIcon,
  ExclamationTriangleIcon,
  QuestionMarkCircleIcon,
  XMarkIcon,
} from "@heroicons/react/24/solid"
import { WindowIcon, ArrowsPointingOutIcon } from "@heroicons/react/20/solid"
import newGithubIssueUrl from "new-github-issue-url"
import MultiToggle from "../MultiToggle"
import SlideOver from "../SlideOver"
import ThemeToggle from "./ThemeToggle"
import LogoImage from "../LogoImage"
import { IconGridOverlay } from "./IconGridOverlay"
import { useLocale, useTranslations } from "next-intl"
import { formatDistanceToNow, isFuture, parseISO } from "date-fns"
import { chooseBrandingColor, getContrastColor } from "@/lib/helpers"
import {
  Branding,
  DesktopAppstream,
  Guideline,
  QualityModerationResponse,
  QualityModerationModeratorResponse,
  QualityModerationModeratorType,
  QualityModerationStatus,
  QualityModerationType,
} from "src/codegen/model"
import {
  deleteReviewRequestForAppQualityModerationAppIdRequestReviewDelete,
  getGetQualityModerationStatusForAppQualityModerationAppIdStatusGetQueryKey,
  getQualityModerationForAppQualityModerationAppIdGet,
  getQualityModerationForAppAsModeratorQualityModerationAppIdModeratorGet,
  setFullscreenAppQualityModerationAppIdFullscreenPost,
  setQualityModerationForAppQualityModerationAppIdPost,
} from "src/codegen"
import { Button } from "@/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { Link } from "src/i18n/navigation"
import { ExternalLinkIcon } from "lucide-react"

type QualityPanelMode = "readOnly" | "qualityModerator"

const ShowIconButton = ({ app }: { app: Pick<DesktopAppstream, "icon"> }) => {
  const t = useTranslations()
  const previewId = useId()
  const [isExpanded, setIsExpanded] = useState(false)

  return (
    <div>
      <Button
        size="lg"
        variant="secondary"
        className="flex items-center gap-1"
        aria-expanded={isExpanded}
        aria-controls={previewId}
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <span>
          {t(
            isExpanded
              ? "quality-guideline.hide-icon"
              : "quality-guideline.show-icon",
          )}
        </span>
        <ChevronUpIcon
          className={clsx(
            "size-6",
            "transition",
            !isExpanded ? "transform rotate-180" : "",
          )}
        />
      </Button>
      <section
        id={previewId}
        aria-hidden={!isExpanded}
        className={clsx(
          "grid transition-all duration-300 ease-in-out",
          isExpanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className="flex flex-col sm:flex-row overflow-hidden">
          <div
            className={clsx(
              "relative m-2 flex h-64 min-w-64 self-center border",
              "text-flathub-black",
              "bg-flathub-white",
            )}
          >
            <LogoImage iconUrl={app.icon} appName="" size={256} quality={100} />
            <div className="z-10 absolute">
              <IconGridOverlay />
            </div>
          </div>
          <div
            className={clsx(
              "relative m-2 flex h-64 min-w-64 self-center border",
              "text-flathub-white",
              "bg-flathub-dark-gunmetal",
            )}
          >
            <LogoImage iconUrl={app.icon} appName="" size={256} quality={100} />
            <div className="z-10 absolute">
              <IconGridOverlay />
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}

const BrandingPreview = ({
  app,
  color,
  name,
}: {
  app: Pick<DesktopAppstream, "icon" | "name" | "summary">
  color: Branding | undefined
  name: string
}) => {
  const textColor = color
    ? getContrastColor(color.value) === "black"
      ? "text-flathub-dark-gunmetal"
      : "text-flathub-lotion"
    : "text-flathub-dark-gunmetal dark:text-flathub-lotion"

  return (
    <div className="flex flex-col pt-4 text-center">
      {name}
      <div
        style={{ "--branding-color": color?.value } as React.CSSProperties}
        className={clsx(
          "relative m-2 flex h-64 min-w-64 self-center border bg-(--branding-color)",
          "text-flathub-white",
        )}
      >
        <div className="flex flex-col justify-center items-center h-auto w-full">
          <div className="relative flex shrink-0 flex-wrap items-center justify-center drop-shadow-md lg:size-32">
            <LogoImage
              iconUrl={app.icon}
              appName={app.name}
              quality={100}
              size={128}
            />
          </div>
          <div className="flex pt-3">
            <span
              className={clsx(
                "truncate whitespace-nowrap text-2xl font-black",
                textColor,
              )}
            >
              {app.name}
            </span>
          </div>
          <div
            className={clsx(
              "line-clamp-2 text-sm text-center",
              textColor,
              "lg:line-clamp-3 pb-8",
            )}
          >
            {app.summary}
          </div>
          <div
            className={clsx(
              "line-clamp-2 text-sm text-center",
              textColor,
              "lg:line-clamp-3 pb-8",
            )}
          >
            {color?.value ?? "No branding color"}
          </div>
        </div>
      </div>
    </div>
  )
}

const ShowBrandingButton = ({
  app,
}: {
  app: Pick<DesktopAppstream, "branding" | "icon" | "name" | "summary">
}) => {
  const t = useTranslations()
  const previewId = useId()
  const [isExpanded, setIsExpanded] = useState(false)

  if (!app.branding || app.branding?.length === 0) {
    return null
  }

  const primaryLight: Branding | undefined = chooseBrandingColor(
    app.branding,
    "light",
  )
  const primaryDark: Branding | undefined = chooseBrandingColor(
    app.branding,
    "dark",
  )

  return (
    <div>
      <Button
        size="lg"
        variant="secondary"
        className="flex items-center gap-1"
        aria-expanded={isExpanded}
        aria-controls={previewId}
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <span>
          {t(
            isExpanded
              ? "quality-guideline.hide-branding-preview"
              : "quality-guideline.show-branding-preview",
          )}
        </span>
        <ChevronUpIcon
          className={clsx(
            "size-6",
            "transition",
            !isExpanded ? "transform rotate-180" : "",
          )}
        />
      </Button>
      <section
        id={previewId}
        aria-hidden={!isExpanded}
        className={clsx(
          "grid transition-all duration-300 ease-in-out",
          isExpanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className="flex flex-col sm:flex-row overflow-hidden">
          <BrandingPreview
            app={app}
            color={primaryLight}
            name={t("quality-guideline.light")}
          />
          <BrandingPreview
            app={app}
            color={primaryDark}
            name={t("quality-guideline.dark")}
          />
        </div>
      </section>
    </div>
  )
}

const QualityCategories = ({
  app,
  query,
  mode,
}: {
  app: Pick<DesktopAppstream, "id" | "name" | "summary" | "icon" | "branding">
  query: UseQueryResult<
    AxiosResponse<
      QualityModerationResponse | QualityModerationModeratorResponse,
      any
    >,
    unknown
  >
  mode: QualityPanelMode
}) => {
  const t = useTranslations()

  const queryClient = useQueryClient()

  const passAllKey = ["passAll", app.id]
  const isPassingAll = useIsMutating({ mutationKey: passAllKey }) > 0
  const passAllMutation = useMutation({
    mutationKey: passAllKey,
    mutationFn: async (ids: string[]) => {
      const results = await Promise.allSettled(
        ids.map((id) =>
          setQualityModerationForAppQualityModerationAppIdPost(
            app.id,
            { guideline_id: id, passed: true },
            { withCredentials: true },
          ),
        ),
      )
      return ids.filter((_, index) => results[index].status === "rejected")
    },
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["qualityModeration", { appId: app.id, mode }],
        }),
        queryClient.invalidateQueries({
          queryKey:
            getGetQualityModerationStatusForAppQualityModerationAppIdStatusGetQueryKey(
              app.id,
            ),
        }),
      ])
    },
  })
  const editableIds = query.data.data.guidelines
    .filter((item) => !item.guideline.read_only)
    .map((item) => item.guideline_id)
  const failedIds = editableIds.filter((id) =>
    passAllMutation.data?.includes(id),
  )

  const dismissKey = ["dismissReview", app.id]
  const isDismissing = useIsMutating({ mutationKey: dismissKey }) > 0
  const dismissReviewMutation = useMutation({
    mutationKey: dismissKey,
    mutationFn: () =>
      deleteReviewRequestForAppQualityModerationAppIdRequestReviewDelete(
        app.id,
        {
          withCredentials: true,
        },
      ),
    onSuccess: (result) => {
      queryClient.setQueryData<
        AxiosResponse<QualityModerationModeratorResponse>
      >(["qualityModeration", { appId: app.id, mode }], (current) =>
        result.data
          ? { ...result, data: result.data }
          : current && {
              ...current,
              data: { ...current.data, review_requested_at: null },
            },
      )
      queryClient.setQueryData<AxiosResponse<QualityModerationStatus>>(
        getGetQualityModerationStatusForAppQualityModerationAppIdStatusGetQueryKey(
          app.id,
        ),
        (status) =>
          status && {
            ...status,
            data: { ...status.data, review_requested_at: null },
          },
      )
    },
  })

  const categories = new Set<string>(
    query.data.data.guidelines.map((guideline) => guideline.guideline.category),
  )

  const issueLink = newGithubIssueUrl({
    title: `Quality guideline problems for ${app.name}`,
    template: "1-quality-mod.md",
    user: "flathub",
    repo: "flathub",
    body: `### Flathub store page link

https://flathub.org/apps/details/${app.id}


### Questions or Feedback
`,
  })

  return (
    <div className="flex flex-col gap-4 dark:divide-flathub-granite-gray">
      {mode === "qualityModerator" && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))] gap-3">
          {query.data.data.review_requested_at && (
            <div>
              <Button
                size="lg"
                className="w-full"
                disabled={isDismissing}
                onClick={() => dismissReviewMutation.mutate()}
              >
                Dismiss review request
              </Button>
              {dismissReviewMutation.isError && (
                <div role="alert" className="mt-2 text-sm text-error-text">
                  Could not dismiss request. Try again.
                </div>
              )}
            </div>
          )}
          <Button
            size="lg"
            disabled={isPassingAll || editableIds.length === 0}
            variant="secondary"
            className="w-full self-start"
            onClick={() => {
              passAllMutation.mutate(failedIds.length ? failedIds : editableIds)
            }}
          >
            {isPassingAll
              ? "Updating checks…"
              : failedIds.length
                ? "Retry failed checks"
                : "Pass all"}
          </Button>
          {failedIds.length > 0 && (
            <div role="alert" className="col-span-full text-sm text-error-text">
              Some checks could not be updated.
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          className="w-fit"
          variant="secondary"
          render={
            <Link
              target="_blank"
              rel="noreferrer"
              className="text-secondary-foreground"
              href={`${app.id}/bannerpreview`}
            />
          }
        >
          {t("quality.banner-preview")}
        </Button>
        <ThemeToggle />
      </div>
      <div>
        {t.rich("quality-guideline.problems", {
          link: (chunks) => (
            <a href={issueLink} target="_blank" rel="noreferrer">
              {chunks}
            </a>
          ),
        })}
      </div>

      {Array.from(categories).map((category) => {
        const categoryGuidelines = query.data.data.guidelines.filter(
          (guideline) => guideline.guideline.category === category,
        )
        const metadataChangedAt =
          query.data.data.metadata_changed_at?.[category]
        const parsedMetadataChangedAt = metadataChangedAt
          ? parseISO(
              metadataChangedAt.endsWith("Z")
                ? metadataChangedAt
                : `${metadataChangedAt}Z`,
            )
          : null
        const latestModeration = categoryGuidelines
          .filter(
            (guideline) =>
              guideline.passed !== null && !guideline.guideline.read_only,
          )
          .reduce<Date | null>((latest, guideline) => {
            if (!("updated_at" in guideline) || !guideline.updated_at) {
              return latest
            }
            const updatedAt = parseISO(`${guideline.updated_at}Z`)
            return !latest || updatedAt > latest ? updatedAt : latest
          }, null)
        const metadataIsNewer =
          mode === "qualityModerator" &&
          parsedMetadataChangedAt !== null &&
          (!latestModeration || parsedMetadataChangedAt > latestModeration)

        return (
          <div className="flex flex-col" key={category}>
            <div className="flex flex-wrap items-center justify-between">
              <div className="pb-2 pt-4 first:pt-0">
                <h3 className="font-semibold">
                  {t(`quality-guideline.${category}`)}
                </h3>
                {category === "app-name" && (
                  <p className="mt-1 wrap-anywhere" dir="auto">
                    {app.name}
                  </p>
                )}
                {category === "app-summary" && (
                  <p className="mt-1 wrap-anywhere" dir="auto">
                    {app.summary}
                  </p>
                )}
                {category !== "general" && parsedMetadataChangedAt && (
                  <div
                    className={clsx(
                      "mt-1 flex items-center gap-1 text-xs",
                      metadataIsNewer
                        ? "text-flathub-electric-red"
                        : "text-flathub-sonic-silver",
                    )}
                  >
                    {metadataIsNewer && (
                      <ExclamationTriangleIcon
                        className="size-4"
                        aria-hidden="true"
                      />
                    )}
                    <span
                      title={parsedMetadataChangedAt.toLocaleString()}
                      aria-label={
                        metadataIsNewer
                          ? t("quality-metadata-changed-since-review")
                          : undefined
                      }
                    >
                      {t("quality-metadata-changed", {
                        time: formatDistanceToNow(parsedMetadataChangedAt, {
                          addSuffix: true,
                        }),
                      })}
                      {metadataIsNewer &&
                        ` · ${t("quality-metadata-changed-since-review")}`}
                    </span>
                  </div>
                )}
              </div>
              {category === "screenshots" && (
                <ScreenShotTypeItem
                  mode={mode}
                  key={category}
                  appId={app.id}
                  is_fullscreen_app={query.data.data.is_fullscreen_app}
                />
              )}
            </div>
            <div
              className={clsx(
                "flex flex-col text-sm gap-2 dark:text-flathub-spanish-gray leading-none text-flathub-granite-gray",
              )}
            >
              {category === "app-icon" && <ShowIconButton app={app} />}
              {category === "branding" && <ShowBrandingButton app={app} />}
              {categoryGuidelines.map((guideline) => (
                <QualityItem
                  mode={mode}
                  key={guideline.guideline_id}
                  appId={app.id}
                  qualityGuideline={guideline.guideline}
                  qualityModeration={guideline}
                  query={query}
                />
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}

const QualityItem = ({
  mode,
  appId,
  qualityModeration,
  qualityGuideline,
  query,
}: {
  mode: QualityPanelMode
  appId: string
  qualityModeration?: QualityModerationType | QualityModerationModeratorType
  qualityGuideline: Guideline | undefined
  query: UseQueryResult<
    AxiosResponse<
      QualityModerationResponse | QualityModerationModeratorResponse,
      any
    >,
    unknown
  >
}) => {
  const t = useTranslations()
  const locale = useLocale()
  const toggle = qualityModeration?.passed
  const name = t(`quality-guideline.${qualityGuideline.id}`)
  const mutationKey = ["qualityCheck", appId, qualityGuideline.id]
  const saving = useIsMutating({ mutationKey }) > 0

  const queryClient = useQueryClient()

  const mutation = useMutation({
    mutationKey,
    mutationFn: ({ passed }: { passed: boolean }) =>
      setQualityModerationForAppQualityModerationAppIdPost(
        appId,
        { guideline_id: qualityGuideline.id, passed },
        {
          withCredentials: true,
        },
      ),

    onSuccess: ({ data }) => {
      const updated = data.guidelines.find(
        (item) => item.guideline_id === qualityGuideline.id,
      )
      queryClient.setQueryData<
        AxiosResponse<QualityModerationModeratorResponse>
      >(["qualityModeration", { appId, mode }], (current) =>
        current && updated
          ? {
              ...current,
              data: {
                ...current.data,
                guidelines: current.data.guidelines.map((item) =>
                  item.guideline_id === updated.guideline_id ? updated : item,
                ),
              },
            }
          : current,
      )
      return queryClient.invalidateQueries({
        queryKey:
          getGetQualityModerationStatusForAppQualityModerationAppIdStatusGetQueryKey(
            appId,
          ),
      })
    },
  })

  const attribution =
    mode === "qualityModerator" &&
    qualityModeration &&
    "updated_by" in qualityModeration
      ? qualityModeration
      : null
  const editedAt = attribution?.updated_at
    ? parseISO(`${attribution.updated_at}Z`)
    : null
  const lastEdited = editedAt
    ? t("quality-guideline.last-edited", {
        editor: attribution.updated_by ?? t("quality-guideline.system-editor"),
        time: formatDistanceToNow(editedAt, { addSuffix: true }),
      })
    : null

  return (
    <div className={clsx("flex flex-col")}>
      <div className={clsx("flex items-center gap-1")}>
        <div>{name}</div>
        <a
          href={qualityGuideline.url}
          target="_blank"
          rel="noreferrer"
          aria-label={`${t("documentation")}: ${name}`}
        >
          <ExternalLinkIcon className="rtl:-rotate-90 h-5" />
        </a>
        <div className="ms-auto">
          {qualityGuideline.read_only || mode === "readOnly" ? (
            <ReadOnlyItem
              toggle={toggle}
              name={t(`quality-guideline.${qualityGuideline.id}`)}
            />
          ) : (
            <MultiToggle
              size="sm"
              layoutId={`quality-${qualityGuideline.id}`}
              items={[
                {
                  id: "not-set",
                  ariaLabel: `${t("quality-guideline.pending")}: ${name}`,
                  content: <QuestionMarkCircleIcon className="size-6" />,
                  selected: toggle == null,
                  onClick: () => {},
                  disabled: true,
                  color: "bg-flathub-gainsborow dark:bg-flathub-gainsborow",
                },
                {
                  id: "not_passed",
                  ariaLabel: `${t("quality-guideline.not-passed")}: ${name}`,
                  content: <XMarkIcon className="size-6" />,
                  disabled: saving,
                  onClick: () => mutation.mutate({ passed: false }),
                  selected: toggle === false,
                  color: "bg-flathub-electric-red dark:bg-flathub-electric-red",
                },
                {
                  id: "passed",
                  ariaLabel: `${t("quality-guideline.passed")}: ${name}`,
                  content: <CheckIcon className="size-6" />,
                  disabled: saving,
                  onClick: () => mutation.mutate({ passed: true }),
                  selected: toggle === true,
                },
              ]}
            />
          )}
        </div>
      </div>
      {mutation.isError && (
        <div role="alert" className="text-sm text-error-text">
          Could not update this check. Try again.
        </div>
      )}
      {isFuture(qualityGuideline.needed_to_pass_since) && (
        <div className="text-xs">
          {t("quality-guideline.needed-to-pass-x", {
            x: formatDistanceToNow(qualityGuideline.needed_to_pass_since, {
              addSuffix: true,
            }),
          })}
        </div>
      )}
      {mode === "qualityModerator" && (
        // Reserve one line before the first edit so the checklist doesn't shift.
        <div className="h-4 truncate text-xs leading-4 opacity-75">
          {editedAt && (
            <span title={`${lastEdited} · ${editedAt.toLocaleString(locale)}`}>
              {lastEdited}
            </span>
          )}
        </div>
      )}
    </div>
  )
}

const ScreenShotTypeItem = ({
  mode,
  appId,
  is_fullscreen_app,
}: {
  mode: QualityPanelMode
  appId: string
  is_fullscreen_app: boolean
}) => {
  const queryClient = useQueryClient()
  const mutationKey = ["screenshotType", appId]
  const saving = useIsMutating({ mutationKey }) > 0
  const mutation = useMutation({
    mutationKey,
    mutationFn: (fullscreen: boolean) =>
      setFullscreenAppQualityModerationAppIdFullscreenPost(
        appId,
        { is_fullscreen_app: fullscreen },
        { withCredentials: true },
      ),
    onSuccess: ({ data }) => {
      queryClient.setQueryData<
        AxiosResponse<QualityModerationModeratorResponse>
      >(
        ["qualityModeration", { appId, mode }],
        (current) =>
          current && {
            ...current,
            data: {
              ...current.data,
              is_fullscreen_app: data.is_fullscreen_app,
            },
          },
      )
    },
  })

  if (mode === "readOnly") {
    return null
  }

  return (
    <>
      <div className="ms-auto">
        <MultiToggle
          size="sm"
          layoutId={`screenshot-type-${appId}`}
          items={[
            {
              id: "default",
              ariaLabel: "Windowed screenshots",
              content: (
                <div className="size-6 flex items-center justify-center">
                  <WindowIcon className="size-5" />
                </div>
              ),
              disabled: saving,
              onClick: () => mutation.mutate(false),
              selected: !is_fullscreen_app,
            },
            {
              id: "fullscreen",
              ariaLabel: "Fullscreen screenshots",
              content: (
                <div className="size-6 flex items-center justify-center">
                  <ArrowsPointingOutIcon className="size-5" />
                </div>
              ),
              disabled: saving,
              onClick: () => mutation.mutate(true),
              selected: is_fullscreen_app,
            },
          ]}
        />
      </div>
      {mutation.isError && (
        <div role="alert" className="my-2 basis-full text-sm text-error-text">
          Could not save screenshot type. Try again.
        </div>
      )}
    </>
  )
}

const ReadOnlyItem = ({
  toggle,
  name,
}: {
  toggle: boolean | null
  name: string
}) => {
  const t = useTranslations()

  const status =
    toggle === null ? "pending" : toggle === true ? "passed" : "not-passed"

  let content = <QuestionMarkCircleIcon className="size-6" />
  if (status === "passed") {
    content = <CheckCircleIcon className="size-6 text-flathub-celestial-blue" />
  } else if (status === "not-passed") {
    content = (
      <ExclamationTriangleIcon className="size-6 text-flathub-electric-red" />
    )
  }

  const result = t(`quality-guideline.${status}`)

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            className="flex items-center justify-center"
            aria-label={`${result}: ${name}`}
          />
        }
      >
        {content}
      </TooltipTrigger>
      <TooltipContent className={clsx("max-w-xs")}>{result}</TooltipContent>
    </Tooltip>
  )
}

export const QualityModerationSlideOver = ({
  mode,
  app,
  isQualityModalOpen,
  setIsQualityModalOpen,
}: {
  mode: QualityPanelMode
  app: DesktopAppstream
  isQualityModalOpen: boolean
  setIsQualityModalOpen: (value: boolean) => void
}) => {
  const t = useTranslations()

  const query = useQuery({
    queryKey: ["qualityModeration", { appId: app.id, mode }],
    queryFn: ({ signal }) =>
      mode === "qualityModerator"
        ? getQualityModerationForAppAsModeratorQualityModerationAppIdModeratorGet(
            app.id,
            { withCredentials: true, signal },
          )
        : getQualityModerationForAppQualityModerationAppIdGet(app.id, {
            withCredentials: true,
            signal,
          }),
    enabled: isQualityModalOpen && !!app.id,
    retry: (failureCount, error: any) =>
      error?.response?.status !== 404 && failureCount < 3,
  })

  const errorStatus = (query.error as any)?.response?.status
  const errorDetail = (query.error as any)?.response?.data?.detail
  const is404 = query.isError && errorStatus === 404
  const isExcluded = is404 && errorDetail === "App excluded from app picks"

  return (
    <SlideOver
      shown={isQualityModalOpen}
      onClose={() => setIsQualityModalOpen(false)}
      title={t("app-listing-quality")}
    >
      <div className="overflow-y-auto">
        {query.isPending ? (
          <div className="flex justify-center">
            <Spinner size={"l"} />
          </div>
        ) : isExcluded ? (
          <div className="flex justify-center">
            <span>{t("quality-moderation-excluded")}</span>
          </div>
        ) : query.isError ? (
          <div role="alert" className="flex justify-center text-error-text">
            {t("server-error")}
          </div>
        ) : (
          <QualityCategories app={app} query={query} mode={mode} />
        )}
      </div>
    </SlideOver>
  )
}

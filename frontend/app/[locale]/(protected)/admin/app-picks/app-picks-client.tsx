"use client"

import { useMutation, useQuery } from "@tanstack/react-query"
import {
  addDays,
  endOfISOWeek,
  formatDistanceToNow,
  formatISO,
  getISOWeek,
  startOfISOWeek,
} from "date-fns"
import { ReactElement, useMemo, useState } from "react"
import { FlathubCombobox } from "src/components/Combobox"
import Spinner from "src/components/Spinner"
import { HeroBanner } from "src/components/application/HeroBanner"
import { useUserContext } from "src/context/user-info"
import {
  DesktopAppstream,
  getAppOfTheWeekAdminAppPicksAdminAppsOfTheWeekDateGet,
  getAppstreamAppstreamAppIdGet,
} from "src/codegen"
import { AppOfTheDayChanger } from "src/components/app-picks/AppOfTheDayChanger"
import clsx from "clsx"
import { CheckIcon } from "@heroicons/react/20/solid"
import LogoImage from "src/components/LogoImage"
import {
  GetUserinfoAuthUserinfoGet200,
  setAppOfTheWeekAppPicksAppOfTheWeekPost,
  Permission,
  getAppPickRecommendationsQualityModerationAppPickRecommendationsGet,
} from "src/codegen"
import { Button } from "@/components/ui/button"
import { appCardBase } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { UTCDate } from "@date-fns/utc"
import { useTranslations } from "next-intl"
import AdminLayoutClient from "src/components/AdminLayoutClient"

type SelectableApp = {
  id: string
  name: string
  subtitle: string
  icon: string
  lastTimeAppOfTheDay: UTCDate
  numberOfTimesAppOfTheDay: number
  lastTimeAppOfTheWeek: UTCDate
  numberOfTimesAppOfTheWeek: number
}

const weeklyPickPositions = [1, 2, 3, 4, 5]

function rankPicks(apps: SelectableApp[], period: "Day" | "Week") {
  const count = `numberOfTimesAppOfThe${period}` as const
  const lastPick = `lastTimeAppOfThe${period}` as const
  return apps.toSorted(
    (a, b) =>
      a[count] - b[count] || a[lastPick].getTime() - b[lastPick].getTime(),
  )
}

export default function AppPicksClient() {
  const t = useTranslations()
  const user = useUserContext()

  const [date, setDate] = useState(() => new Date())
  const [currentIndex, setCurrentIndex] = useState(-1)

  const [weeklyPicks, setWeeklyPicks] = useState<(SelectableApp | null)[]>([])

  const mutateAppForWeek = useMutation({
    mutationKey: ["app-of-the-week", date],
    mutationFn: async (app: { id: string; name: string; position: number }) => {
      await setAppOfTheWeekAppPicksAppOfTheWeekPost(
        {
          app_id: app.id,
          weekNumber: getISOWeek(date),
          year: date.getFullYear(),
          position: app.position,
        },
        {
          withCredentials: true,
        },
      )

      await queryAppsOfTheWeek.refetch()
      return app
    },
    onSuccess: (app) => {
      setCurrentIndex(app.position - 1)
    },
  })

  const queryAppsOfTheWeek = useQuery({
    queryKey: ["apps-of-the-week", date],
    queryFn: async () => {
      const response =
        await getAppOfTheWeekAdminAppPicksAdminAppsOfTheWeekDateGet(
          formatISO(date, { representation: "date" }),
          { withCredentials: true },
        )

      const heroBannerData = await Promise.all(
        response.data.apps.map(async (app) => {
          const res = await getAppstreamAppstreamAppIdGet(app.app_id, {
            locale: "en",
          })
          return { app, appstream: res.data as DesktopAppstream }
        }),
      )

      const defaultStats: Pick<
        SelectableApp,
        | "lastTimeAppOfTheDay"
        | "numberOfTimesAppOfTheDay"
        | "lastTimeAppOfTheWeek"
        | "numberOfTimesAppOfTheWeek"
      > = {
        lastTimeAppOfTheDay: new UTCDate(0),
        numberOfTimesAppOfTheDay: 0,
        lastTimeAppOfTheWeek: new UTCDate(0),
        numberOfTimesAppOfTheWeek: 0,
      }

      setWeeklyPicks(
        weeklyPickPositions.map((position) => {
          const app = heroBannerData.find(
            ({ app }) => app.position === position,
          )?.appstream
          return app
            ? {
                id: app.id,
                name: app.name,
                subtitle: app.summary,
                icon: app.icon ?? "",
                ...defaultStats,
              }
            : null
        }),
      )

      return heroBannerData
    },
    enabled: !!user.info?.permissions.some(
      (a) => a === Permission["quality-moderation"],
    ),
  })

  const queryQualityApps = useQuery({
    queryKey: ["potential-passing-apps", date],
    queryFn: async () => {
      const getAppsWithQuality =
        await getAppPickRecommendationsQualityModerationAppPickRecommendationsGet(
          {
            recommendation_date: formatISO(date, { representation: "date" }),
          },
          {
            withCredentials: true,
          },
        )

      const passingApps = await Promise.all(
        getAppsWithQuality.data.recommendations.map(async (app) => {
          const appstreamRes = await getAppstreamAppstreamAppIdGet(app.app_id, {
            locale: "en",
          })
          const appstream = appstreamRes.data

          return {
            id: app.app_id,
            lastTimeAppOfTheDay: app.lastTimeAppOfTheDay,
            lastTimeAppOfTheWeek: app.lastTimeAppOfTheWeek,
            numberOfTimesAppOfTheDay: app.numberOfTimesAppOfTheDay,
            numberOfTimesAppOfTheWeek: app.numberOfTimesAppOfTheWeek,
            appstream: appstream as any,
          }
        }),
      )

      return passingApps
    },
    enabled: !!user.info?.permissions.some(
      (a) => a === Permission["quality-moderation"],
    ),
  })

  const startOfThisWeek = startOfISOWeek(date)

  const selectableApps = useMemo(() => {
    if (!queryQualityApps.data) {
      return []
    }

    return queryQualityApps.data
      .filter((app) => !weeklyPicks.some((pick) => pick?.id === app.id))
      .map((app) => {
        return {
          id: app.id,
          name: app.appstream.name,
          subtitle: app.appstream.summary,
          icon: app.appstream.icon,
          lastTimeAppOfTheDay: new UTCDate(app.lastTimeAppOfTheDay),
          numberOfTimesAppOfTheDay: app.numberOfTimesAppOfTheDay,
          lastTimeAppOfTheWeek: new UTCDate(app.lastTimeAppOfTheWeek),
          numberOfTimesAppOfTheWeek: app.numberOfTimesAppOfTheWeek,
        }
      })
  }, [weeklyPicks, queryQualityApps.data])

  const selectableAppsAppOfTheDay = useMemo(
    () => rankPicks(selectableApps, "Day"),
    [selectableApps],
  )
  const selectableAppsAppsOfTheWeek = useMemo(
    () => rankPicks(selectableApps, "Week"),
    [selectableApps],
  )
  return (
    <AdminLayoutClient
      condition={(info: GetUserinfoAuthUserinfoGet200) =>
        info.permissions.some((a) => a === Permission["quality-moderation"])
      }
    >
      <div className="admin-page-content">
        {queryAppsOfTheWeek.isPending || queryQualityApps.isPending ? (
          <Spinner size="m" />
        ) : queryAppsOfTheWeek.isError || queryQualityApps.isError ? (
          <>
            <h1 className="my-8">{t("whoops")}</h1>

            <p>{t("an-error-occurred-server", { errorCode: "500" })}</p>
            <p>
              {t.rich("retry-or-go-home", {
                link: (chunk) => (
                  // oxlint-disable-next-line nextjs/no-html-link-for-pages -- Reload after an authorization failure.
                  <a className="no-underline hover:underline" href=".">
                    {chunk}
                  </a>
                ),
              })}
            </p>
          </>
        ) : (
          <>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
              App picks
            </h1>
            <p className="mt-2 text-muted-foreground">
              Choose up to five apps for the weekly homepage banner.
            </p>
            <section
              className={cn(
                appCardBase,
                "mt-6 p-4 sm:p-6 dark:border dark:bg-card dark:shadow-none",
              )}
            >
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-semibold">
                    Week {getISOWeek(date)}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {startOfThisWeek.toDateString()} to{" "}
                    {endOfISOWeek(date).toDateString()}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setDate(addDays(startOfISOWeek(date), -1))
                    }}
                  >
                    Previous week
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setDate(addDays(endOfISOWeek(date), 1))
                    }}
                  >
                    Next week
                  </Button>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
                {weeklyPickPositions.map((position, index) => (
                  <FlathubCombobox
                    key={position}
                    items={selectableAppsAppsOfTheWeek}
                    label={`Pick ${position}`}
                    placeholder="Choose an app"
                    selectedItem={weeklyPicks[index] ?? null}
                    renderItem={(active, selected, item) => (
                      <ComboboxItem
                        active={active}
                        selected={selected}
                        item={item}
                      />
                    )}
                    setSelectedItem={(app) => {
                      setWeeklyPicks((current) =>
                        current.map((pick, slot) =>
                          slot === index ? app : pick,
                        ),
                      )
                      if (app) {
                        mutateAppForWeek.mutateAsync({
                          id: app.id,
                          name: app.name,
                          position,
                        })
                      }
                    }}
                  />
                ))}
              </div>
            </section>
            <h2 className="mb-3 mt-7 text-xl font-semibold">
              Homepage preview
            </h2>
            {queryAppsOfTheWeek.data.length > 0 &&
            !queryAppsOfTheWeek.isPending ? (
              <HeroBanner
                heroBannerData={queryAppsOfTheWeek.data}
                currentIndex={currentIndex}
                autoplay={false}
              />
            ) : (
              <div className="text-sm">
                No apps for this week. Please select apps above.
              </div>
            )}

            <h2 className="mb-3 mt-7 text-xl font-semibold">Daily picks</h2>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <AppOfTheDayChanger
                day={addDays(startOfThisWeek, 0)}
                selectableApps={selectableAppsAppOfTheDay}
              />
              <AppOfTheDayChanger
                day={addDays(startOfThisWeek, 1)}
                selectableApps={selectableAppsAppOfTheDay}
              />
              <AppOfTheDayChanger
                day={addDays(startOfThisWeek, 2)}
                selectableApps={selectableAppsAppOfTheDay}
              />
              <AppOfTheDayChanger
                day={addDays(startOfThisWeek, 3)}
                selectableApps={selectableAppsAppOfTheDay}
              />
              <AppOfTheDayChanger
                day={addDays(startOfThisWeek, 4)}
                selectableApps={selectableAppsAppOfTheDay}
              />
              <AppOfTheDayChanger
                day={addDays(startOfThisWeek, 5)}
                selectableApps={selectableAppsAppOfTheDay}
              />
              <AppOfTheDayChanger
                day={addDays(startOfThisWeek, 6)}
                selectableApps={selectableAppsAppOfTheDay}
              />
            </div>
          </>
        )}
      </div>
    </AdminLayoutClient>
  )
}

const ComboboxItem = ({
  active,
  selected,
  item,
}: {
  active: boolean
  selected: boolean
  item: {
    id: string
    name: string
    subtitle: string
    icon: string
    lastTimeAppOfTheWeek?: UTCDate
    numberOfTimesAppOfTheWeek?: number
  }
}): ReactElement => {
  return (
    <div className="flex gap-2 items-center cursor-pointer">
      <LogoImage iconUrl={item.icon} appName={item.name} size={24} />
      <div className="flex flex-col">
        <span
          className={clsx(
            "block truncate font-semibold",
            active && "font-bold",
          )}
        >
          {item.name}
        </span>
        {item.subtitle && (
          <span className={clsx("block truncate text-sm opacity-70")}>
            {item.subtitle}
          </span>
        )}
        {item.numberOfTimesAppOfTheWeek > 0 && (
          <span
            className={clsx(
              "flex truncate gap-6 text-sm opacity-70 justify-between",
            )}
          >
            Last picked
            <strong>
              {formatDistanceToNow(item.lastTimeAppOfTheWeek, {
                addSuffix: true,
              })}
            </strong>
          </span>
        )}
        {item.numberOfTimesAppOfTheWeek > 0 && (
          <span
            className={clsx(
              "flex truncate gap-6 text-sm opacity-70 justify-between",
            )}
          >
            Times picked <strong>{item.numberOfTimesAppOfTheWeek}</strong>
          </span>
        )}
        {selected && (
          <span
            className={clsx(
              "absolute inset-y-0 end-0 flex items-center pe-4",
              active ? "text-white" : "text-flathub-bg-flathub-celestial-blue",
            )}
          >
            <CheckIcon className="size-5" aria-hidden="true" />
          </span>
        )}
      </div>
    </div>
  )
}

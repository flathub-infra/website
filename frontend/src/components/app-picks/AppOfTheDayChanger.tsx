import { useMutation, useQuery } from "@tanstack/react-query"
import { useNow } from "next-intl"
import {
  format,
  formatDistanceToNow,
  formatISO,
  isBefore,
  isSameDay,
} from "date-fns"
import {
  DesktopAppstream,
  getAppOfTheDayAdminAppPicksAdminAppOfTheDayDateGet,
  getAppstreamAppstreamAppIdGet,
} from "src/codegen"
import { AppOfTheDay } from "../application/AppOfTheDay"
import Spinner from "../Spinner"
import { FlathubCombobox } from "../Combobox"
import { useUserContext } from "src/context/user-info"
import { ReactElement } from "react"
import clsx from "clsx"
import { CheckIcon } from "@heroicons/react/20/solid"
import LogoImage from "../LogoImage"
import { setAppOfTheDayAppPicksAppOfTheDayPost, Permission } from "src/codegen"
import { UTCDate } from "@date-fns/utc"

export const AppOfTheDayChanger = ({ selectableApps, day }) => {
  const user = useUserContext()
  const now = useNow({ updateInterval: 60_000 })

  const queryAppOfTheDay = useQuery({
    queryKey: ["app-of-the-day", day],
    queryFn: async () => {
      try {
        const response =
          await getAppOfTheDayAdminAppPicksAdminAppOfTheDayDateGet(
            formatISO(day, { representation: "date" }),
            { withCredentials: true },
          )

        const getAppsOfTheDay = response.data

        const infoResponse = await getAppstreamAppstreamAppIdGet(
          getAppsOfTheDay.app_id,
          { locale: "en" },
        )

        const getAppOfTheDayInfo =
          infoResponse.data as unknown as DesktopAppstream

        return getAppOfTheDayInfo
      } catch (error) {
        throw new Error(
          `Failed to fetch app of the day for ${formatISO(day, { representation: "date" })}: ${error instanceof Error ? error.message : "Unknown error"}`,
        )
      }
    },
    enabled: !!user.info?.permissions.some(
      (a) => a === Permission["quality-moderation"],
    ),
  })

  const mutateAppOfTheDay = useMutation({
    mutationKey: ["app-of-the-day", day],
    mutationFn: async (app: { id: string; day: Date }) => {
      await setAppOfTheDayAppPicksAppOfTheDayPost(
        {
          app_id: app.id,
          day: formatISO(app.day, { representation: "date" }),
        },
        {
          withCredentials: true,
        },
      )

      await queryAppOfTheDay.refetch()
    },
  })

  const changeAppOfTheDay = async (app: {
    id: string
    name: string
  }): Promise<void> => {
    if (app) {
      mutateAppOfTheDay.mutateAsync({
        id: app.id,
        day: day,
      })
      await queryAppOfTheDay.refetch()
    }
  }

  return (
    <div>
      {format(day, "EEEE")}
      {queryAppOfTheDay.isPending ? (
        <Spinner size="m" />
      ) : (
        <AppOfTheDay appOfTheDay={queryAppOfTheDay.data} />
      )}
      <FlathubCombobox
        disabled={isBefore(day, now) && !isSameDay(day, now)}
        items={selectableApps}
        selectedItem={queryAppOfTheDay.data ?? null}
        setSelectedItem={changeAppOfTheDay}
        renderItem={(active, selected, item) => (
          <ComboboxItem active={active} selected={selected} item={item} />
        )}
      />
    </div>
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
    subtitle?: string
    icon?: string
    lastTimeAppOfTheDay?: UTCDate
    numberOfTimesAppOfTheDay?: number
  }
}): ReactElement => {
  return (
    <div className="flex gap-2 items-center cursor-pointer">
      <LogoImage iconUrl={item.icon} appName={item.name} size={24} />
      <div className="flex flex-col w-full pe-4">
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
        {item.numberOfTimesAppOfTheDay > 0 && (
          <span
            className={clsx(
              "flex truncate gap-6 text-sm opacity-70 justify-between",
            )}
          >
            Last picked
            <strong>
              {formatDistanceToNow(item.lastTimeAppOfTheDay, {
                addSuffix: true,
              })}
            </strong>
          </span>
        )}
        {item.numberOfTimesAppOfTheDay > 0 && (
          <span
            className={clsx(
              "flex truncate gap-6 text-sm opacity-70 justify-between",
            )}
          >
            Times picked <strong>{item.numberOfTimesAppOfTheDay}</strong>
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

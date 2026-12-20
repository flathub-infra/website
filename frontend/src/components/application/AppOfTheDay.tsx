import LogoImage from "../LogoImage"
import { StarIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useTheme } from "next-themes"
import { chooseBrandingColor, getContrastColor } from "@/lib/helpers"
import { cn } from "@/lib/utils"
import clsx from "clsx"
import { useEffect, useState } from "react"
import { Link } from "src/i18n/navigation"
import { DesktopAppstream } from "src/codegen"

export const AppOfTheDay = ({
  appOfTheDay,
  className,
}: {
  appOfTheDay:
    | Pick<DesktopAppstream, "id" | "name" | "branding" | "summary" | "icon">
    | undefined
  className?: string
}) => {
  const t = useTranslations()
  const [mounted, setMounted] = useState(false)
  const { resolvedTheme } = useTheme()

  useEffect(() => {
    setMounted(true)
  }, [])

  if (!appOfTheDay) {
    return null
  }

  const brandingColor = chooseBrandingColor(
    appOfTheDay.branding,
    mounted ? (resolvedTheme as "light" | "dark") : "dark",
  )?.value

  const textColor =
    mounted && brandingColor
      ? getContrastColor(brandingColor) === "black"
        ? "text-flathub-dark-gunmetal"
        : "text-flathub-lotion"
      : "text-flathub-dark-gunmetal dark:text-flathub-lotion"

  return (
    <Link
      href={`/apps/${appOfTheDay.id}`}
      passHref
      style={{ "--branding-color": brandingColor } as React.CSSProperties}
      className={cn(
        "rounded-xl",
        brandingColor ? "bg-(--branding-color)" : "bg-card",
        "flex min-w-0 items-center gap-4 p-8 pb-0 duration-500",
        "hover:cursor-pointer",
        "shadow-md",
        textColor,
        className,
      )}
    >
      <div className="grid grid-cols-2 grid-rows-[auto_1fr] w-full h-full">
        <div className="flex gap-1 col-span-2 items-center col-start-1 row-start-1">
          <StarIcon
            className={clsx(textColor, "size-4 shrink-0 fill-current")}
          />
          {t("app-of-the-day")}
        </div>
        <div className="flex flex-col gap-2 py-8 col-start-1 row-start-2">
          <span className="text-2xl break-words font-extrabold">
            {appOfTheDay.name}
          </span>
          <span className={clsx("line-clamp-2 text-sm", "lg:line-clamp-3")}>
            {appOfTheDay.summary}
          </span>
        </div>
        <div className="col-start-2 row-start-1 row-span-2 relative h-32 justify-center flex overflow-hidden">
          <div className="absolute drop-shadow-md">
            <LogoImage
              size={128}
              priority
              quality={100}
              iconUrl={appOfTheDay.icon}
              appName={appOfTheDay.name}
            />
          </div>
        </div>
      </div>
    </Link>
  )
}

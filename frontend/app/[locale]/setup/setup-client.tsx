"use client"

import { pageContent } from "src/components/page-styles"
import DistroLogo from "src/components/setup/DistroLogo"
import { useTranslations } from "next-intl"
import clsx from "clsx"
import type { DistroSetup } from "../../../src/distro-setup"
import { memo, useDeferredValue, useMemo, useState } from "react"
import { Search } from "lucide-react"
import { Input } from "../../../@/components/ui/input"
import { appCardSurface } from "@/components/ui/card"
import { Link } from "src/i18n/navigation"
import { motion, LayoutGroup, useReducedMotion } from "framer-motion"

import DistroValidity from "src/components/setup/DistroValidity" //changed

interface Props {
  instructions: DistroSetup[]
}

// Linux distros by approximate popularity or if setup is needed.
const distroOrder = [
  "Ubuntu",
  "Debian",
  "Chrome OS",
  "Fedora",
  "Arch",
  "Linux Mint",
  "openSUSE",
  "Manjaro",
]

export default function SetupClient({ instructions }: Props) {
  const t = useTranslations()
  const [distroFilter, setDistroFilter] = useState<string>("")
  const deferredFilter = useDeferredValue(distroFilter).toLowerCase()
  const sortedInstructions = useMemo(
    () =>
      instructions
        .map((instruction) => ({
          ...instruction,
          translatedName: t(instruction.translatedNameKey),
        }))
        .sort((a, b) => {
          const aIndex = distroOrder.indexOf(a.name)
          const bIndex = distroOrder.indexOf(b.name)
          return (
            (aIndex === -1 ? distroOrder.length : aIndex) -
            (bIndex === -1 ? distroOrder.length : bIndex)
          )
        }),
    [instructions, t],
  )
  const instructionsFilteredAndSorted = useMemo(
    () =>
      sortedInstructions.filter(
        (instruction) =>
          instruction.translatedName.toLowerCase().includes(deferredFilter) ||
          instruction.name.toLowerCase().includes(deferredFilter),
      ),
    [sortedInstructions, deferredFilter],
  )

  return (
    <LayoutGroup>
      <div className={`${pageContent} mt-12 space-y-10`}>
        <header className="mx-auto max-w-2xl space-y-3 text-center">
          <h1 className="text-balance text-3xl font-bold text-flathub-dark-gunmetal dark:text-flathub-white">
            {t("setup-flathub")}
          </h1>
          <p className="text-pretty text-foreground/70">
            {t("setup-flathub-description")}
          </p>
        </header>
        <div className="relative mx-auto max-w-2xl">
          <label htmlFor="distribution-search" className="sr-only">
            {t("find-your-distribution")}
          </label>
          <div className="absolute inset-y-0 inset-s-0 flex items-center ps-2">
            <Search aria-hidden="true" className="size-5 text-caption" />
          </div>
          <Input
            id="distribution-search"
            type="text"
            name="distribution"
            aria-label={t("find-your-distribution")}
            autoComplete="off"
            placeholder={t("find-your-distribution")}
            className={clsx("ps-9")}
            value={distroFilter}
            onChange={(e) => setDistroFilter(e.target.value)}
          />
        </div>
        <DistroGrid instructions={instructionsFilteredAndSorted} />
      </div>
    </LayoutGroup>
  )
}

const DistroGrid = memo(function DistroGrid({
  instructions,
}: {
  instructions: (Props["instructions"][number] & { translatedName: string })[]
}) {
  const t = useTranslations()
  const shouldReduceMotion = useReducedMotion()

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      {instructions.length === 0 && (
        <div className="col-span-full text-center">
          <p role="status" className="text-caption">
            {t("no-results-found")}
          </p>
        </div>
      )}
      {instructions.map((instruction, index) => (
        <motion.div key={instruction.name} layout={!shouldReduceMotion}>
          <Link
            href={`/setup/${encodeURIComponent(
              instruction.slug ?? instruction.name,
            )}`}
            className={clsx(
              appCardSurface,
                //"flex min-w-0 items-center gap-4 px-8 py-6 no-underline duration-500 hover:cursor-pointer", // changed
                "relative flex min-w-0 items-center gap-4 overflow-hidden px-8 py-6 no-underline duration-500 hover:cursor-pointer",
              "active:bg-flathub-gainsborow/40 active:shadow-xs focus-visible:ring-2 focus-visible:ring-flathub-celestial-blue focus-visible:ring-offset-2 dark:active:bg-flathub-arsenic",
            )}
          >
            <DistroLogo
              layoutId={`distro-logo-${instruction.name.replaceAll("/", "").replaceAll(" ", "-")}`}
              className="size-24"
              src={instruction.logo}
              darkSrc={instruction.logo_dark}
              size={96}
              priority={index < 7}
              alt={t("app-logo", { app_name: instruction.translatedName })}
            />
            <motion.span
              className="text-lg font-semibold text-foreground"
              layoutId={`distro-name-${instruction.name.replaceAll("/", "").replaceAll(" ", "-")}`}
            >
              {instruction.translatedName}
            </motion.span>
            <DistroValidity
            layoutId={`verification-${instruction.name.replaceAll("/", "").replaceAll(" ", "-")}`}
            //className="absolute inset-y-0 left-0 w-4"
            className={clsx(
                "absolute inset-y-0 left-0 w-4",
                index % 3 === 0 ? "bg-white" : "",  //yooooo thats shhh neat afsf //wait maybe for the colour use background like flathub logo (bg-white for test)
            )}
          </Link>
        </motion.div>
      ))}
    </div>
  )
})

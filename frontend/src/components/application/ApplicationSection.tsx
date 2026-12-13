import { FunctionComponent, ReactElement } from "react"

import { AppstreamListItem } from "../../types/Appstream"

import { ApplicationCard, ApplicationCardSkeleton } from "./ApplicationCard"
import clsx from "clsx"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { Link } from "src/i18n/navigation"

type SectionHeader =
  | { type: "withTitle"; title: string }
  | {
      type: "withCustomHeader" | "withCustomHeaderAndTransparent"
      customHeader: ReactElement
    }

type MoreLink =
  | { showMore: boolean; href: string; moreText: string }
  | { showMore?: false }

type Props = SectionHeader &
  MoreLink & {
    applications: AppstreamListItem[]
    numberOfApps?: number
  }

const ApplicationSection: FunctionComponent<Props> = (prop) => {
  return (
    <div className="w-full">
      {prop.type === "withTitle" && (
        <header className="mb-4 flex max-w-full flex-row content-center justify-between">
          <h2 className="my-auto text-lg font-semibold">{prop.title}</h2>
        </header>
      )}

      {(prop.type === "withCustomHeader" ||
        prop.type === "withCustomHeaderAndTransparent") && (
        <div className="mb-3">{prop.customHeader}</div>
      )}

      <div className="grid grid-cols-1 justify-around gap-4 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-3">
        {!prop.applications &&
          prop.numberOfApps &&
          [...new Array(prop.numberOfApps)].map((a, i) => (
            <ApplicationCardSkeleton key={i} />
          ))}
        {prop.applications.map((app) => (
          <div key={app.id}>
            <ApplicationCard
              application={app}
              variant={
                prop.type === "withCustomHeaderAndTransparent"
                  ? "flat"
                  : "default"
              }
            />
          </div>
        ))}
      </div>
      {prop.showMore && (
        <div
          key={prop.moreText}
          className={clsx("flex flex-row justify-center", "mt-5")}
        >
          <Button
            render={<Link href={prop.href} />}
            variant="secondary"
            size="xl"
            className={cn(
              prop.type === "withCustomHeaderAndTransparent" &&
                "dark:bg-flathub-white/15 bg-flathub-black/10",
              prop.type === "withCustomHeaderAndTransparent" &&
                "transition duration-300 hover:bg-flathub-black/20 dark:hover:bg-flathub-white/25",
              "rounded-full px-8 w-fit",
            )}
            aria-label={prop.moreText}
            title={prop.moreText}
          >
            {prop.moreText}
          </Button>
        </div>
      )}
    </div>
  )
}

export default ApplicationSection

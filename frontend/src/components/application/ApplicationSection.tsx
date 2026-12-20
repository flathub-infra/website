import { FunctionComponent, ReactElement } from "react"

import { AppstreamListItem } from "../../types/Appstream"

import { ApplicationCard } from "./ApplicationCard"
import { ApplicationGrid } from "./ApplicationGrid"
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
  }

export function ApplicationSectionLink({
  href,
  label,
  transparent = false,
  className,
}: {
  href: string
  label: string
  transparent?: boolean
  className?: string
}) {
  return (
    <Button
      render={<Link href={href} />}
      variant="secondary"
      size="xl"
      className={cn(
        "w-fit rounded-full",
        transparent &&
          "bg-flathub-black/10 transition duration-300 hover:bg-flathub-black/20 dark:bg-flathub-white/15 dark:hover:bg-flathub-white/25",
        className,
      )}
      aria-label={label}
      title={label}
    >
      {label}
    </Button>
  )
}

const ApplicationSection: FunctionComponent<Props> = (prop) => {
  const transparent = prop.type === "withCustomHeaderAndTransparent"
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

      <ApplicationGrid>
        {prop.applications.map((app) => (
          <ApplicationCard
            key={app.id}
            application={app}
            variant={transparent ? "flat" : "default"}
          />
        ))}
      </ApplicationGrid>
      {prop.showMore && (
        <div key={prop.moreText} className="mt-5 flex justify-center">
          <ApplicationSectionLink
            href={prop.href}
            label={prop.moreText}
            transparent={transparent}
          />
        </div>
      )}
    </div>
  )
}

export default ApplicationSection

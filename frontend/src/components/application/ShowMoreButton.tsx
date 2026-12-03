import { useTranslations } from "next-intl"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export function ShowMoreButton({
  expanded,
  onClick,
  className,
}: {
  expanded: boolean
  onClick: () => void
  className?: string
}) {
  const t = useTranslations()
  return (
    <Button
      variant="secondary"
      size="lg"
      className={cn("min-w-32 self-center", className)}
      aria-expanded={expanded}
      onClick={onClick}
    >
      {expanded ? t("show-less") : t("show-more")}
    </Button>
  )
}

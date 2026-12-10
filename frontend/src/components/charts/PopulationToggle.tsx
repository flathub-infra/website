import { useId } from "react"
import { useTranslations } from "next-intl"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"

export default function PopulationToggle({
  checked,
  onCheckedChange,
  disabled,
  describedBy,
  inline = false,
}: {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  disabled: boolean
  describedBy?: string
  inline?: boolean
}) {
  const id = useId()
  const t = useTranslations()

  const field = (
    <Field
      orientation="horizontal"
      data-disabled={disabled}
      className={cn(
        "gap-2 rounded-lg bg-muted py-2.5",
        inline ? "ms-auto w-fit max-w-full ps-3" : "px-3",
      )}
    >
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        aria-describedby={describedBy}
      />
      <FieldLabel htmlFor={id}>{t("country-downloads.per-100000")}</FieldLabel>
    </Field>
  )

  return inline ? (
    field
  ) : (
    <FieldGroup className="w-56 max-w-full shrink-0">{field}</FieldGroup>
  )
}

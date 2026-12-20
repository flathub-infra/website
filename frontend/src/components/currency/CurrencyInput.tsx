import {
  DetailedHTMLProps,
  FormEvent,
  FunctionComponent,
  InputHTMLAttributes,
  useCallback,
  useEffect,
  useId,
  useState,
} from "react"
import { NumericInputValue } from "../../types/Input"
import { Input } from "@/components/ui/input"
import { DollarSign } from "lucide-react"
import { cn } from "@/lib/utils"
import { FieldError } from "@/components/ui/field"
import { useLocale, useTranslations } from "next-intl"
import { formatCurrency } from "../../utils/localize"

type Props = {
  inputValue: NumericInputValue
  setValue: (value: NumericInputValue) => void
  minimum: number
  maximum: number
  outlined?: boolean
} & DetailedHTMLProps<InputHTMLAttributes<HTMLInputElement>, HTMLInputElement>

/**
 * An input for currency in a form.
 *
 * The user input will be constrained to positive values with 2 decimal places.
 *
 * This is expected to be used as a controlled component, the state of which is lifted to the parent component.
 * The parent component must apply any further constraint or feedback desired (e.g. disable form submission).
 */
const CurrencyInput: FunctionComponent<Props> = ({
  ref,
  inputValue,
  setValue,
  minimum,
  maximum,
  outlined = false,
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
  ...inputProps
}: Props & {
  ref: React.RefObject<HTMLInputElement>
}) => {
  const t = useTranslations()
  const locale = useLocale()
  const errorId = useId()
  const { live, settled } = inputValue
  const error =
    settled < minimum && live < minimum
      ? t("value-at-least", { value: formatCurrency(minimum, locale) })
      : settled > maximum && live > maximum
        ? t("value-at-most", { value: formatCurrency(maximum, locale) })
        : null

  // String state used to allow temporary invalid numeric states (e.g. entering leading decimal)
  const [userInput, setUserInput] = useState(inputValue.live.toFixed(2))

  // Whenever a new value is settled the input should reflect it
  // Using an effect enables this to be set externally too
  useEffect(() => {
    // Always show cent value for consistency (removes ambiguity)
    setUserInput(inputValue.settled.toFixed(2))
  }, [inputValue.settled])

  const handleChange = useCallback(
    (event: FormEvent<HTMLInputElement>) => {
      // Prevent entering negatives or fractional cents
      if (event.currentTarget.validity.patternMismatch) {
        return
      }

      // Don't enforce futher validation on users input
      const text = event.currentTarget.value
      setUserInput(text)

      // Treat lone decimal point as 0 value
      const numeric = Number(text)
      const live = isNaN(numeric) ? 0 : numeric

      setValue({ ...inputValue, live })
    },
    [inputValue, setValue],
  )

  const handleBlur = useCallback(
    (event: FormEvent<HTMLInputElement>) => {
      const numeric = Number(event.currentTarget.value)

      // Treat lone decimal point as 0 value
      const settled = isNaN(numeric) ? 0 : numeric

      if (settled !== inputValue.settled) {
        setValue({ ...inputValue, settled })
      }
    },
    [inputValue, setValue],
  )

  return (
    <>
      <div className={cn("relative max-w-full", !outlined && "md:max-w-44")}>
        <div
          aria-hidden
          className={cn(
            "pointer-events-none absolute top-1/2 flex h-6 -translate-y-1/2 items-center justify-center",
            outlined
              ? "start-0 w-9 border-e border-flathub-granite-gray/50 text-foreground"
              : "start-3 w-6 text-flathub-sonic-silver dark:text-flathub-spanish-gray",
          )}
        >
          <DollarSign className="size-4" />
        </div>
        <Input
          variant="surface"
          type="text"
          inputMode="decimal"
          pattern="\d*(\.\d{0,2})?"
          maxLength={maximum.toString().length}
          value={userInput}
          onChange={handleChange}
          onBlur={handleBlur}
          ref={ref}
          aria-invalid={error ? true : invalid}
          aria-describedby={
            error
              ? [describedBy, errorId].filter(Boolean).join(" ")
              : describedBy
          }
          className={cn(
            "text-lg font-medium shadow-none focus-visible:ring-2",
            outlined
              ? "h-10 rounded-lg border-flathub-granite-gray/55 bg-flathub-lotion ps-11 text-foreground dark:bg-flathub-dark-gunmetal"
              : "h-12 border-0 bg-secondary ps-12 text-secondary-foreground",
          )}
          {...inputProps}
        />
      </div>
      <FieldError id={errorId} className="text-error-text">
        {error}
      </FieldError>
    </>
  )
}

CurrencyInput.displayName = "CurrencyInput"

export default CurrencyInput

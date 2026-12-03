import { ChevronDown } from "lucide-react"
import { useLocale } from "next-intl"
import type { ComponentProps } from "react"
import { cn } from "@/lib/utils"
import { getLanguageName } from "src/localize"
import { translationLanguages } from "./translationLanguages"

export default function TranslationLanguageSelect({
  className,
  ...props
}: ComponentProps<"select">) {
  const locale = useLocale()
  return (
    <div className="relative min-w-0 sm:flex-1">
      <select
        className={cn(
          "h-11 w-full appearance-none rounded-lg bg-current/15 ps-3 pe-10 text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
          className,
        )}
        required
        {...props}
      >
        <option value="" disabled>
          Select a language
        </option>
        {translationLanguages
          .toSorted((a, b) =>
            getLanguageName(a).localeCompare(getLanguageName(b), locale),
          )
          .map((language) => (
            <option key={language} value={language}>
              {getLanguageName(language)}
            </option>
          ))}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 end-3 my-auto size-4"
      />
    </div>
  )
}

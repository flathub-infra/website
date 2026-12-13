import { NativePicker } from "@/components/ui/native-picker"
import { useLocale } from "next-intl"
import { type ComponentProps, useMemo } from "react"
import { getLanguageName } from "src/localize"
import { translationLanguages } from "./translationLanguages"

export default function TranslationLanguageSelect({
  className,
  ...props
}: ComponentProps<"select">) {
  const locale = useLocale()
  const options = useMemo(() => {
    const collator = new Intl.Collator(locale)
    return translationLanguages
      .map((language) => ({ language, name: getLanguageName(language) }))
      .sort((a, b) => collator.compare(a.name, b.name))
  }, [locale])
  return (
    <NativePicker
      wrapperClassName="sm:flex-1"
      className={className}
      required
      {...props}
    >
      <option value="" disabled>
        Select a language
      </option>
      {options.map(({ language, name }) => (
        <option key={language} value={language}>
          {name}
        </option>
      ))}
    </NativePicker>
  )
}

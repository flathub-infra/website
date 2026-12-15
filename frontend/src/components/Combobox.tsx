import {
  Combobox,
  ComboboxContent,
  ComboboxTrigger,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxLabel,
} from "@ui-sdk/react/combobox"
import { CheckIcon, ChevronDownIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import {
  selectionContent,
  selectionField,
  selectionItem,
  selectionMotion,
} from "@/components/ui/selection-styles"
import clsx from "clsx"

export const FlathubCombobox = <
  T extends { id: string | number; name: string; subtitle?: string },
>({
  items,
  selectedItem,
  setSelectedItem,
  label,
  placeholder,
  disabled,
  renderItem,
  variant = "default",
}: {
  items: T[]
  selectedItem: T | null
  setSelectedItem: (item: T | null) => void
  label?: string
  placeholder?: string
  disabled?: boolean
  variant?: "default" | "form" | "card"
  renderItem?: (
    active: boolean,
    selected: boolean,
    item: T,
  ) => React.ReactElement
}) => {
  return (
    <div>
      <Combobox<T>
        isItemEqualToValue={(a, b) => a.id === b.id}
        itemToValue={(item) => String(item.id)}
        itemToLabel={(item) => item.name}
        filter="contains"
        value={selectedItem}
        onValueChange={setSelectedItem}
        disabled={disabled}
      >
        {label && (
          <ComboboxLabel className="block text-sm font-semibold text-foreground dark:text-flathub-lotion">
            {label}
          </ComboboxLabel>
        )}
        <div className="relative mt-2 rounded-xl transition-control focus-within:ring-3 focus-within:ring-ring/50 has-disabled:opacity-60">
          <ComboboxInput
            className={cn(
              selectionField,
              "pe-10 outline-hidden placeholder:text-flathub-granite-gray disabled:cursor-not-allowed dark:placeholder:text-flathub-gainsborow",
              variant === "card" && "dark:bg-flathub-arsenic",
              variant === "form" && "h-12 border border-input text-base",
            )}
            placeholder={placeholder}
          />
          <ComboboxTrigger
            aria-label={label ?? placeholder}
            className="absolute inset-y-0 end-0 flex items-center rounded-e-xl px-3 focus:outline-hidden disabled:cursor-not-allowed"
          >
            <ChevronDownIcon
              className="size-4 text-flathub-granite-gray dark:text-flathub-gainsborow"
              aria-hidden="true"
            />
          </ComboboxTrigger>

          <ComboboxContent
            sideOffset={4}
            className={clsx(
              selectionContent,
              selectionMotion,
              "w-(--anchor-width) min-w-[min(20rem,var(--available-width))] max-h-[min(540px,var(--available-height))] not-has-[[role=option]]:hidden overflow-auto rounded-md p-1 text-sm focus:outline-hidden",
            )}
          >
            <ComboboxList>
              {items.map((item) => (
                <ComboboxItem
                  key={item.id}
                  value={item}
                  label={item.name}
                  className={clsx(
                    selectionItem,
                    "relative select-none rounded-sm py-2 ps-2 pe-9",
                  )}
                >
                  {({ highlighted: focus, selected }) =>
                    renderItem ? (
                      renderItem(focus, selected, item)
                    ) : (
                      <>
                        <span
                          className={clsx(
                            "block truncate",
                            selected && "font-semibold",
                          )}
                        >
                          {item.name}
                        </span>

                        {item.subtitle && (
                          <span
                            className={clsx(
                              "block truncate text-sm opacity-70",
                            )}
                          >
                            {item.subtitle}
                          </span>
                        )}

                        {selected && (
                          <span
                            className={clsx(
                              "absolute inset-y-0 end-0 flex items-center pe-4",
                              focus
                                ? "text-white"
                                : "text-flathub-bg-flathub-celestial-blue",
                            )}
                          >
                            <CheckIcon className="size-5" aria-hidden="true" />
                          </span>
                        )}
                      </>
                    )
                  }
                </ComboboxItem>
              ))}
            </ComboboxList>
          </ComboboxContent>
        </div>
      </Combobox>
    </div>
  )
}

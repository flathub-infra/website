import {
  Combobox,
  ComboboxContent,
  ComboboxTrigger,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxLabel,
} from "@ui-sdk/react/combobox"
import { CheckIcon, ChevronUpDownIcon } from "@heroicons/react/20/solid"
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
  variant?: "default" | "form"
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
          <ComboboxLabel
            className={clsx(
              "block text-sm leading-6 text-foreground dark:text-flathub-lotion",
              variant === "form" ? "font-semibold" : "font-medium",
            )}
          >
            {label}
          </ComboboxLabel>
        )}
        <div className="relative mt-2">
          <ComboboxInput
            className={clsx(
              variant === "form"
                ? [
                    "h-12 w-full rounded-xl border border-input bg-flathub-gainsborow py-1 ps-3 pe-10",
                    "text-base text-foreground shadow-xs transition-colors dark:bg-field-background-dark dark:text-flathub-lotion",
                    "focus:outline-hidden focus:ring-2 focus:ring-flathub-celestial-blue",
                    disabled &&
                      "bg-flathub-gainsborow/70 hover:bg-flathub-gainsborow/70 dark:bg-field-background-dark/70 dark:hover:bg-field-background-dark/70",
                  ]
                : [
                    "w-full rounded-md border-0 bg-flathub-white py-1.5 ps-3 pe-10 dark:bg-flathub-arsenic",
                    "text-foreground shadow-xs ring-1 ring-inset ring-border dark:text-flathub-lotion dark:ring-0 focus:ring-2 focus:ring-inset",
                    "focus:ring-flathub-celestial-blue sm:text-sm sm:leading-6",
                    disabled &&
                      "bg-flathub-gainsborow hover:bg-flathub-gainsborow dark:bg-flathub-granite-gray dark:hover:bg-flathub-granite-gray",
                  ],
            )}
            placeholder={placeholder}
          />
          <ComboboxTrigger
            aria-label={label ?? placeholder}
            className="absolute inset-y-0 end-0 flex items-center rounded-e-md px-2 focus:outline-hidden"
          >
            <ChevronUpDownIcon
              className="size-5 text-muted-foreground"
              aria-hidden="true"
            />
          </ComboboxTrigger>

          <ComboboxContent
            sideOffset={4}
            className={clsx(
              "w-(--anchor-width) max-h-[min(540px,var(--available-height))] not-has-[[role=option]]:hidden overflow-auto py-1 text-base shadow-lg focus:outline-hidden sm:text-sm",
              variant === "form"
                ? "rounded-xl border border-input bg-flathub-white dark:bg-field-background-dark"
                : "rounded-md bg-flathub-white ring-1 ring-black ring-opacity-5 dark:bg-flathub-arsenic",
            )}
          >
            <ComboboxList>
              {items.map((item) => (
                <ComboboxItem
                  key={item.id}
                  value={item}
                  label={item.name}
                  className={({ highlighted: focus }) =>
                    clsx(
                      "relative cursor-default select-none py-2 ps-3 pe-9",
                      focus
                        ? "bg-flathub-celestial-blue text-flathub-white"
                        : "text-flathub-dark-gunmetal dark:text-flathub-lotion",
                    )
                  }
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

import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectGroup,
} from "@/components/ui/select"
import type { ReactNode } from "react"

type Props = {
  items: {
    id: string
    content: ReactNode
    onClick: () => void
    selected: boolean
    disabled?: boolean
    color?: string
  }[]
  className?: string
}

function FlathubListbox({ items, className }: Props) {
  const selectedItem = items.find((item) => item.selected) ?? null

  return (
    <div className={className}>
      <Select
        value={selectedItem?.id ?? null}
        onValueChange={(id) => items.find((item) => item.id === id)?.onClick()}
      >
        <SelectTrigger className="w-full rounded-full border-0 bg-flathub-gainsborow px-4 py-3 text-base font-semibold shadow-none data-[size=default]:h-auto dark:bg-flathub-arsenic dark:hover:bg-flathub-arsenic [&>svg]:size-6 [&>svg]:opacity-100">
          {selectedItem?.content}
        </SelectTrigger>
        <SelectContent className="rounded-3xl border-0 bg-flathub-white p-0 dark:bg-flathub-arsenic">
          <SelectGroup>
            {items.map((item) => (
              <SelectItem
                key={item.id}
                value={item.id}
                disabled={item.disabled}
                className="cursor-pointer rounded-none p-4 text-base data-[selected]:font-semibold data-[highlighted]:bg-flathub-gainsborow/40 dark:data-[highlighted]:bg-flathub-gainsborow/10"
              >
                {item.content}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  )
}

export default FlathubListbox

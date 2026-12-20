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
        <SelectTrigger variant="filled" size="lg">
          {selectedItem?.content}
        </SelectTrigger>
        <SelectContent variant="filled">
          <SelectGroup>
            {items.map((item) => (
              <SelectItem
                key={item.id}
                value={item.id}
                disabled={item.disabled}
                variant="filled"
                className="min-h-11"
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

import React from "react"
import { Meta } from "@storybook/nextjs-vite"
import { Plus } from "lucide-react"
import { Button } from "@/components/ui/button"

export default {
  title: "Components/Button",
  component: Button,
} as Meta<typeof Button>

const ButtonRow = ({
  variant = "default",
  size = "default",
}: Pick<React.ComponentProps<typeof Button>, "variant" | "size">) => {
  return (
    <div className="flex flex-wrap gap-3">
      <Button size={size} variant={variant}>
        Test
      </Button>
      <Button size={size} variant={variant}>
        <Plus className="size-5" aria-hidden />
        New app
      </Button>
      <Button size={size} disabled variant={variant}>
        Disabled
      </Button>
    </div>
  )
}

export const Variants = () => (
  <div className="flex flex-col gap-4">
    {(
      [
        "default",
        "secondary",
        "outline",
        "selected",
        "ghost",
        "link",
        "destructive",
      ] as const
    ).map((variant) => (
      <div key={variant} className="flex flex-wrap items-center gap-2">
        <span className="w-24 text-sm font-semibold capitalize">{variant}</span>
        <ButtonRow variant={variant} />
      </div>
    ))}
  </div>
)

export const Primary = () => {
  return (
    <div className="flex gap-6 flex-col">
      <ButtonRow size="sm" />
      <ButtonRow />
      <ButtonRow size="lg" />
      <ButtonRow size="xl" />
    </div>
  )
}

export const Secondary = () => {
  return (
    <div className="flex gap-6 flex-col">
      <ButtonRow size="sm" variant="secondary" />
      <ButtonRow variant="secondary" />
      <ButtonRow size="lg" variant="secondary" />
      <ButtonRow size="xl" variant="secondary" />
    </div>
  )
}

export const Destructive = () => {
  return (
    <div className="flex gap-6 flex-col">
      <ButtonRow size="sm" variant="destructive" />
      <ButtonRow variant="destructive" />
      <ButtonRow size="lg" variant="destructive" />
      <ButtonRow size="xl" variant="destructive" />
    </div>
  )
}

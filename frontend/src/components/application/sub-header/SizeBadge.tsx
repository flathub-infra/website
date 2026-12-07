import clsx from "clsx"

const SizeBadge = ({ size }: { size: string }) => (
  <span
    className={clsx(
      "inline-flex items-center justify-center whitespace-nowrap",
      "min-w-[64px] rounded-full px-3 py-1 text-sm font-bold tabular-nums",
      "bg-flathub-celestial-blue/10 dark:bg-flathub-celestial-blue/15",
      "text-flathub-dark-gunmetal dark:text-flathub-gainsborow",
    )}
  >
    {size}
  </span>
)

export default SizeBadge

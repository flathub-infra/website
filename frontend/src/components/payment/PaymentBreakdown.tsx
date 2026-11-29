import { useLocale } from "next-intl"
import { formatCurrency } from "src/utils/localize"

interface PaymentRow {
  label: string
  cents: number
  currency: string
  detail?: string
  marker?: string
}

export default function PaymentBreakdown({ rows }: { rows: PaymentRow[] }) {
  const locale = useLocale()
  return (
    <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 text-sm">
      {rows.map(({ label, cents, currency, detail, marker }, index) => (
        <div
          key={index}
          className="col-span-2 grid grid-cols-subgrid items-baseline"
        >
          <dt className="flex min-w-0 items-baseline gap-2">
            {marker && (
              <span
                aria-hidden
                className={`size-2 shrink-0 rounded-sm ${marker}`}
              />
            )}
            <span className="[overflow-wrap:anywhere]">
              {label}
              {detail && (
                <span className="block text-xs text-muted-foreground">
                  {detail}
                </span>
              )}
            </span>
          </dt>
          <dd className="text-end tabular-nums">
            {formatCurrency(cents / 100, locale, currency)}
          </dd>
        </div>
      ))}
    </dl>
  )
}

import { useLocale, useTranslations } from "next-intl"
import {
  useGetAppstreamAppstreamAppIdGet,
  type TransactionSummary,
} from "src/codegen"
import { formatCurrency } from "src/utils/localize"
import LogoImage from "../LogoImage"

export default function TransactionHeading({
  title,
  summary,
}: {
  title: string
  summary: TransactionSummary
}) {
  const locale = useLocale()
  const t = useTranslations()
  const appId = summary.kind === "purchase" ? summary.recipient : undefined
  const { data } = useGetAppstreamAppstreamAppIdGet(
    appId,
    { locale },
    { query: { enabled: !!appId } },
  )
  const app = data?.data
  return (
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex min-w-0 items-center gap-3">
        {app?.icon && (
          <div className="size-12 shrink-0">
            <LogoImage
              iconUrl={app.icon}
              appName={app.name}
              size={64}
              priority
            />
          </div>
        )}
        <div className="min-w-0">
          <h1 className="text-balance text-3xl font-bold tracking-tight">
            {title}
          </h1>
          {summary.recipient && (
            <p
              className="mb-0 mt-1 text-sm text-muted-foreground [overflow-wrap:anywhere]"
              title={summary.recipient}
            >
              {app?.name || summary.recipient}
            </p>
          )}
        </div>
      </div>
      <strong className="text-2xl font-semibold tabular-nums">
        <span className="sr-only">{t("total")} </span>
        {formatCurrency(summary.value / 100, locale, summary.currency)}
      </strong>
    </header>
  )
}

import { Button } from "@/components/ui/button"
import { UTCDate } from "@date-fns/utc"
import { format } from "date-fns"

import { formatCurrency } from "src/utils/localize"
import { clsx } from "clsx"
import { ChevronLeftIcon, ChevronRightIcon } from "@heroicons/react/24/solid"
import { ExclamationTriangleIcon } from "@heroicons/react/16/solid"
import { useLocale, useTranslations } from "next-intl"
import { TransactionSummary } from "src/codegen"
import { Dispatch, SetStateAction } from "react"
import { getIntlLocale } from "src/localize"
import { Link } from "src/i18n/navigation"

export const TransactionHistoryTable = ({
  transactions,
  perPage,
  page,
  endPage,
  setPage,
}: {
  transactions: TransactionSummary[]
  perPage: number
  page: number
  endPage: number
  setPage: Dispatch<SetStateAction<number>>
}) => {
  const t = useTranslations()
  const locale = useLocale()
  const i18n = getIntlLocale(locale)

  function pageForward() {
    setPage(Math.min(page + 1, endPage ?? page + 1))
  }

  function pageBack() {
    setPage(Math.max(0, page - 1))
  }

  const pageSlice = transactions.slice(page * perPage, page * perPage + perPage)
  const canGoForward = page !== endPage && pageSlice.length === perPage

  return (
    <div className="flex flex-col gap-3 w-full">
      {transactions.length === 0 && (
        <p className="text-flathub-granite-gray dark:text-flathub-gray-x11">
          {t("no-transactions")}
        </p>
      )}

      {transactions.length > 0 && (
        <>
          <ul className="divide-y divide-border text-sm">
            {pageSlice.map((entry) => {
              const needsAttention = ["new", "retry"].includes(entry.status)
              return (
                <li key={entry.id}>
                  <Link
                    href={`/payment/details/${entry.id}`}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1 py-3 text-foreground hover:bg-muted/50 hover:no-underline focus-visible:outline-2 focus-visible:outline-current dark:text-flathub-lotion"
                  >
                    <span className="font-semibold wrap-anywhere">
                      {t(`kind-${entry.kind}`)}
                      {entry.recipient && (
                        <>
                          {" "}
                          · <bdi>{entry.recipient}</bdi>
                        </>
                      )}
                    </span>
                    <span
                      className={clsx(
                        "text-end font-semibold tabular-nums",
                        entry.status === "cancelled" && "line-through",
                      )}
                    >
                      {formatCurrency(
                        entry.value / 100,
                        i18n.language,
                        entry.currency,
                      )}
                    </span>
                    <span className="text-flathub-granite-gray dark:text-flathub-gray-x11">
                      {format(new UTCDate(entry.created * 1000), "Pp")}
                    </span>
                    <span className="flex items-center justify-end gap-1 text-end text-flathub-granite-gray dark:text-flathub-gray-x11">
                      {needsAttention && (
                        <ExclamationTriangleIcon
                          aria-hidden
                          className="size-4 text-red-700 dark:text-red-300"
                        />
                      )}
                      {t(`status-${entry.status}`)}
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
          {(page > 0 || canGoForward) && (
            <div className="flex justify-center gap-5 pt-4">
              <Button
                variant="secondary"
                onClick={pageBack}
                disabled={page === 0}
                aria-label={t("previous-page")}
              >
                <ChevronLeftIcon className="text-2xl size-6" />
              </Button>
              <Button
                variant="secondary"
                onClick={pageForward}
                disabled={!canGoForward}
                aria-label={t("next-page")}
              >
                <ChevronRightIcon className="text-2xl size-6" />
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

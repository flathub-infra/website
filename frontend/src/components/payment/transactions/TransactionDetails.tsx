import { paymentFlowText } from "src/components/payment/PaymentFlow.messages"
import { useLocale, useTranslations } from "next-intl"
import { FunctionComponent } from "react"
import { formatCurrency } from "../../../utils/localize"
import { format } from "date-fns"
import { getDateFnsLocale } from "../../../localize"
import PaymentBreakdown from "../PaymentBreakdown"
import { Separator } from "@/components/ui/separator"
import { UTCDate } from "@date-fns/utc"
import { Transaction } from "src/codegen"
import TransactionCancelButton from "./TransactionCancelButton"
import { Button } from "@/components/ui/button"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Link } from "src/i18n/navigation"
import { usePendingTransaction } from "src/hooks/usePendingTransaction"
import { useQueryClient } from "@tanstack/react-query"
import { getGetTransactionByIdWalletTransactionsTxnGetQueryKey } from "src/codegen"
import { Badge } from "@/components/ui/badge"
import { CheckCircle2, XCircle, Clock, AlertCircle } from "lucide-react"
import TransactionHeading from "../TransactionHeading"
import { paymentSurface } from "../payment-styles"

interface Props {
  transaction: Transaction
}

const TransactionStatusBadge = ({ status }: { status: string }) => {
  const t = useTranslations()

  const statusConfig = {
    success: {
      variant: "default" as const,
      icon: CheckCircle2,
      className:
        "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-100",
    },
    cancelled: {
      variant: "secondary" as const,
      icon: XCircle,
      className:
        "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-100",
    },
    pending: {
      variant: "default" as const,
      icon: Clock,
      className:
        "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-100",
    },
    new: {
      variant: "default" as const,
      icon: AlertCircle,
      className:
        "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-100",
    },
    retry: {
      variant: "default" as const,
      icon: AlertCircle,
      className:
        "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-100",
    },
  }

  const config = statusConfig[status] || statusConfig.new
  const Icon = config.icon

  return (
    <Badge
      variant={config.variant}
      className={`gap-1 border-0 ${config.className}`}
    >
      <Icon className="h-3 w-3" />
      {t(`status-${status}`)}
    </Badge>
  )
}

const TransactionDetails: FunctionComponent<Props> = ({ transaction }) => {
  const t = useTranslations()
  const client = useQueryClient()
  const [pending] = usePendingTransaction()
  const locale = useLocale()

  const { created, updated, kind, value, status } = transaction.summary

  const unresolved = ["new", "retry"].includes(transaction.summary.status)
  const outcome =
    status === "success"
      ? "transaction-successful"
      : status === "cancelled"
        ? "transaction-cancelled"
        : undefined

  const total = formatCurrency(
    value / 100,
    locale,
    transaction.summary.currency,
  )

  return (
    <article
      className={`${paymentSurface} mx-auto my-8 flex max-w-2xl flex-col gap-6`}
    >
      <TransactionHeading
        title={t(outcome ?? "transaction-summary")}
        summary={transaction.summary}
      />
      {outcome && (
        <div className="flex flex-wrap items-center gap-3">
          {kind === "purchase" &&
          status === "success" &&
          pending?.missingAppIDs?.includes(transaction.summary.recipient) ? (
            <Button asChild>
              <Link href="/purchase">
                {paymentFlowText("continue-installation")}
              </Link>
            </Button>
          ) : (
            kind === "purchase" &&
            status === "success" &&
            transaction.summary.recipient && (
              <Button asChild>
                <Link
                  href={`/apps/${encodeURIComponent(transaction.summary.recipient)}`}
                >
                  {paymentFlowText("back-to-app")}
                </Link>
              </Button>
            )
          )}
          <Button asChild variant="secondary">
            <Link href="/wallet">{t("view-wallet")}</Link>
          </Button>
        </div>
      )}
      <div className="flex flex-col gap-5 rounded-xl bg-card p-4 sm:p-6">
        <div className="grid grid-cols-3 gap-2 text-sm">
          <div className="grid col-span-3 md:col-span-3 grid-cols-subgrid">
            <div>{t("transaction-summary-type")}</div>
            <div className="md:col-span-2">{t(`kind-${kind}`)}</div>
          </div>
          <div className="grid col-span-3 md:col-span-3 grid-cols-subgrid">
            <div>{t("transaction-summary-status")}</div>
            <div className="md:col-span-2">
              <TransactionStatusBadge status={status} />
            </div>
          </div>
          <div className="grid col-span-3 md:col-span-3 grid-cols-subgrid">
            <div>{t("transaction-summary-created")}</div>
            <div className="md:col-span-2">
              {format(new UTCDate(created * 1000), "Pp", {
                locale: getDateFnsLocale(locale),
              })}
            </div>
          </div>
          <div className="grid col-span-3 md:col-span-3 grid-cols-subgrid">
            <div>{t("transaction-summary-updated")}</div>
            <div className="md:col-span-2">
              {format(new UTCDate(updated * 1000), "Pp", {
                locale: getDateFnsLocale(locale),
              })}
            </div>
          </div>
          <div className="grid col-span-3">
            {transaction.receipt && (
              <a
                href={transaction.receipt}
                className="no-underline hover:underline"
                target="_blank"
                rel="noreferrer"
              >
                {t("stripe-receipt")}
              </a>
            )}
            {unresolved && (
              <>
                <Alert className="flex flex-col gap-2 mt-6">
                  <AlertTitle>
                    {status === "new"
                      ? paymentFlowText("awaiting-payment")
                      : t("transaction-went-wrong")}
                  </AlertTitle>
                  <AlertDescription className="flex flex-wrap gap-3 justify-between">
                    <TransactionCancelButton
                      className="flex-1"
                      id={transaction.summary.id}
                      onSuccess={() =>
                        client.invalidateQueries({
                          queryKey:
                            getGetTransactionByIdWalletTransactionsTxnGetQueryKey(
                              transaction.summary.id,
                            ),
                        })
                      }
                    />
                    <Button asChild size="lg" className="flex-1">
                      <Link href={`/payment/${transaction.summary.id}`}>
                        {status === "new"
                          ? paymentFlowText("continue-to-checkout")
                          : t("retry-checkout")}
                      </Link>
                    </Button>
                  </AlertDescription>
                </Alert>
              </>
            )}
          </div>
        </div>
        <div>
          <h2 className="mb-3 text-lg font-semibold">
            {paymentFlowText("payment-split")}
          </h2>
          <PaymentBreakdown
            rows={transaction.details.map((entry) => ({
              label: entry.recipient,
              detail: t(`kind-${entry.kind}`),
              cents: entry.amount,
              currency: entry.currency,
            }))}
          />
          <Separator className="my-3" />
          <p className="flex justify-between gap-4 text-sm font-semibold">
            {t("total")}
            <span className="tabular-nums">{total}</span>
          </p>
        </div>
      </div>
    </article>
  )
}

export default TransactionDetails

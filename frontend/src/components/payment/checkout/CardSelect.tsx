import { paymentFlowText } from "src/components/payment/PaymentFlow.messages"
import { useStripe } from "@stripe/react-stripe-js"
import { useLocale, useTranslations } from "next-intl"
import { useState } from "react"
import { type CheckoutIntent, confirmWalletPayment } from "./stripe"
import { useMutation, type UseQueryResult } from "@tanstack/react-query"
import type { AxiosResponse } from "axios"
import type { Transaction, WalletInfo } from "src/codegen/model"
import { Button } from "@/components/ui/button"
import { CreditCard, Loader2 } from "lucide-react"
import { TransactionCancelButtonPrep } from "./Checkout"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { formatCurrency } from "src/utils/localize"
import { Skeleton } from "@/components/ui/skeleton"

interface Props {
  transaction: Transaction
  intent: CheckoutIntent
  onError: (error: unknown) => Promise<void>
  submit: () => void
  skip: () => void
  walletQuery: UseQueryResult<AxiosResponse<WalletInfo>, Error>
}

export default function CardSelect({
  transaction,
  intent,
  onError,
  submit,
  skip,
  walletQuery,
}: Props) {
  const t = useTranslations()
  const locale = useLocale()
  const stripe = useStripe()
  const cards = walletQuery.data?.data.cards ?? []
  const [selectedId, setSelectedId] = useState<string>()
  const card =
    cards.find((candidate) => candidate.id === selectedId) ?? cards[0]
  const { id, value, currency } = transaction.summary
  const payment = useMutation({
    mutationFn: () =>
      confirmWalletPayment(stripe, id, intent, { payment_method: card.id }),
    onSuccess: submit,
    onError,
  })
  return (
    <section className="flex flex-col gap-5 rounded-xl bg-card p-5 sm:p-7">
      <h2 id="saved-cards-heading" className="text-xl font-semibold">
        {paymentFlowText("saved-cards")}
      </h2>
      {walletQuery.isError ? (
        <p role="alert">{t("failed-to-load-refresh")}</p>
      ) : walletQuery.isPending ? (
        <Skeleton className="h-16 w-full" />
      ) : (
        <RadioGroup
          aria-labelledby="saved-cards-heading"
          value={card?.id}
          onValueChange={setSelectedId}
          disabled={payment.isPending}
        >
          {cards.map((item) => (
            <label
              key={item.id}
              htmlFor={item.id}
              className="flex cursor-pointer items-center gap-3 rounded-lg bg-muted px-4 py-3 has-[[aria-checked=true]]:bg-primary/10"
            >
              <RadioGroupItem
                value={item.id}
                id={item.id}
                className="border-2"
              />
              <CreditCard
                aria-hidden
                className="size-5 shrink-0 text-muted-foreground"
              />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold capitalize">
                  {item.brand} •••• {item.last4}
                </span>
                <span className="text-sm text-muted-foreground">
                  {t("expiry")} {String(item.exp_month).padStart(2, "0")}/
                  {item.exp_year} ({item.country})
                </span>
              </span>
            </label>
          ))}
        </RadioGroup>
      )}
      <Button
        type="button"
        variant="secondary"
        className="self-start"
        onClick={skip}
        disabled={payment.isPending}
      >
        {t("use-new-card")}
      </Button>
      <div className="flex flex-col-reverse gap-3 pt-5 sm:flex-row sm:justify-between">
        <TransactionCancelButtonPrep
          transactionId={id}
          disabled={payment.isPending}
        />
        <Button
          size="lg"
          disabled={
            !stripe || !card || walletQuery.isError || payment.isPending
          }
          onClick={() => payment.mutate()}
        >
          {payment.isPending && (
            <Loader2 aria-hidden className="size-4 motion-safe:animate-spin" />
          )}
          {paymentFlowText("pay-amount", {
            amount: formatCurrency(value / 100, locale, currency),
          })}
        </Button>
      </div>
    </section>
  )
}

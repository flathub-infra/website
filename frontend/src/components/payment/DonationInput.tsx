import { paymentFlowText } from "src/components/payment/PaymentFlow.messages"
import { paymentSurface } from "./payment-styles"
import { cn } from "@/lib/utils"
import { useLocale, useTranslations } from "next-intl"
import React, {
  FormEvent,
  FunctionComponent,
  useEffect,
  useId,
  useState,
} from "react"
import { toast } from "@/components/ui/toast"
import { FLATHUB_MIN_PAYMENT, STRIPE_MAX_PAYMENT } from "../../env"
import { NumericInputValue } from "../../types/Input"
import * as Currency from "../currency"
import Spinner from "../Spinner"
import { createTransactionWalletTransactionsPost } from "src/codegen"
import { Button } from "@/components/ui/button"
import { appCardBase } from "@/components/ui/card"
import { formatCurrency } from "src/utils/localize"
import { getIntlLocale } from "src/localize"
import { redirect } from "src/i18n/navigation"
import { Alert, AlertDescription } from "@/components/ui/alert"
import * as Sentry from "@sentry/nextjs"
import { isAxiosError } from "axios"

interface Props {
  org: string
}

const DonationInput: FunctionComponent<Props> = ({ org }) => {
  const t = useTranslations()
  const locale = useLocale()
  const i18n = getIntlLocale(locale)

  const currency = "USD"
  const amountId = useId()

  const [amount, setAmount] = useState<NumericInputValue>({
    live: FLATHUB_MIN_PAYMENT,
    settled: FLATHUB_MIN_PAYMENT,
  })
  const [submit, setSubmit] = useState(false)
  const [transaction, setTransaction] = useState<string>("")
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    setSubmit(true)
    setError(null)
    createTransactionWalletTransactionsPost(
      {
        summary: {
          value: amount.settled * 100,
          currency,
          kind: "donation",
        },
        details: [
          {
            recipient: org,
            amount: amount.settled * 100,
            currency,
            kind: "donation",
          },
        ],
      },
      {
        withCredentials: true,
      },
    )
      .then((result) => setTransaction(result.data.id))
      .catch((err: unknown) => {
        Sentry.withScope((scope) => {
          scope.setTag("operation", "donation_transaction_creation")
          if (isAxiosError(err) && err.response?.status) {
            scope.setTag("http.status_code", String(err.response.status))
          }
          // Do not send the Axios error itself: it can include request headers
          // and response payloads. Report a sanitized exception instead.
          Sentry.captureException(
            new Error("Donation transaction creation failed"),
          )
        })
        const message = t("network-error-try-again")
        toast.error(message)
        setError(message)
        setSubmit(false)
      })
  }

  useEffect(() => {
    if (transaction) {
      redirect({ href: `payment/${transaction}`, locale })
    }
  }, [transaction, locale])

  if (submit) {
    return <Spinner size="l" />
  }

  const presets = [5, 10, 15, 20].map((val) => {
    const isSelected = amount.settled === val
    return (
      <Button
        size="lg"
        key={val}
        variant={isSelected ? "default" : "secondary"}
        type="button"
        aria-pressed={isSelected}
        onClick={() => setAmount({ live: val, settled: val })}
      >
        {formatCurrency(val, i18n.language, currency)}
      </Button>
    )
  })

  return (
    <form
      className={cn(
        paymentSurface,
        appCardBase,
        "mx-0 mt-5 flex h-min flex-col gap-5 p-5 dark:[--primary:var(--flathub-celestial-blue-dark)] dark:[--primary-foreground:var(--flathub-lotion)]",
      )}
      onSubmit={handleSubmit}
    >
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <h4 className="m-0 text-lg font-semibold">
        {paymentFlowText("select-donation-amount")}
      </h4>
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4 items-center justify-center gap-3">
        {presets}
      </div>
      <div className="grid gap-1.5">
        <label htmlFor={amountId} className="text-sm font-medium">
          {t("or-enter-custom-amount")}
        </label>
        <Currency.Input
          id={amountId}
          outlined
          inputValue={amount}
          setValue={setAmount}
          maximum={STRIPE_MAX_PAYMENT}
        />
        <Currency.MinMaxError
          value={amount}
          minimum={FLATHUB_MIN_PAYMENT}
          maximum={STRIPE_MAX_PAYMENT}
        />
      </div>
      <Button
        size="lg"
        className="w-full"
        disabled={
          amount.live < FLATHUB_MIN_PAYMENT || amount.live > STRIPE_MAX_PAYMENT
        }
      >
        {t("make-donation")}
      </Button>
    </form>
  )
}

export default DonationInput

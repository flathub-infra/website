import { paymentFlowText } from "src/components/payment/PaymentFlow.messages"
import { PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js"
import { useTranslations } from "next-intl"
import { FormEvent, FunctionComponent, useState } from "react"
import Spinner from "../../Spinner"
import {
  type CheckoutIntent,
  confirmWalletPayment,
  createCardToken,
} from "./stripe"
import { useMutation } from "@tanstack/react-query"
import { useRouter } from "src/i18n/navigation"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { TransactionCancelButtonPrep } from "./Checkout"

interface Props {
  total: string
  transactionId: string
  callbackPage: string
  intent: CheckoutIntent
  onError: (error: unknown) => Promise<void>
  canGoBack: boolean
  goBack: () => void
}

const PaymentForm: FunctionComponent<Props> = ({
  transactionId,
  total,
  callbackPage,
  intent,
  onError,
  canGoBack,
  goBack,
}) => {
  const t = useTranslations()
  const stripe = useStripe()
  const elements = useElements()
  const router = useRouter()

  // UI control state
  const [checked, setChecked] = useState(false)
  const mutation = useMutation({
    mutationFn: async () => {
      const token = await createCardToken(stripe, elements, checked)
      await confirmWalletPayment(stripe, transactionId, intent, {
        confirmation_token: token,
        save_card: checked,
      })
    },
    onSuccess: () => router.push(callbackPage),
    onError,
  })

  return (
    <form
      className="flex flex-col gap-5 rounded-xl bg-card p-5 sm:p-7"
      onSubmit={handleSubmit}
    >
      <h2 className="text-xl font-semibold">
        {paymentFlowText("payment-details")}
      </h2>
      <PaymentElement />
      {mutation.isPending ? (
        <Spinner size="s" />
      ) : (
        <>
          <div className="flex items-center gap-3">
            <Checkbox
              className="border-2"
              id="save-card"
              checked={checked}
              onCheckedChange={(event) => {
                setChecked(event === true)
              }}
            />
            <div className="grid gap-1.5 leading-none">
              <label
                className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                htmlFor="save-card"
              >
                {paymentFlowText("save-card-for-reuse")}
              </label>
            </div>
          </div>
          <div className="flex flex-col-reverse flex-wrap gap-3 pt-5 sm:flex-row sm:justify-between">
            <TransactionCancelButtonPrep transactionId={transactionId} />
            {canGoBack && (
              <Button
                size="lg"
                variant="ghost"
                type="button"
                onClick={goBack}
                disabled={!canGoBack}
              >
                {t("use-saved-card")}
              </Button>
            )}
            <Button
              size="lg"
              disabled={!stripe || !elements}
              type="submit"
              className="w-full sm:w-auto"
            >
              {paymentFlowText("pay-amount", { amount: total })}
            </Button>
          </div>
        </>
      )}
    </form>
  )

  function handleSubmit(event: FormEvent) {
    event.preventDefault()

    // Can't submit when Stripe isn't ready
    if (!stripe || !elements || mutation.isPending) {
      return
    }

    mutation.mutate()
  }
}

export default PaymentForm

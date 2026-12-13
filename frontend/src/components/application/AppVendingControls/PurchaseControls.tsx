import { paymentFlowText } from "src/components/payment/PaymentFlow.messages"
import { useLocale, useTranslations } from "next-intl"
import { FunctionComponent } from "react"
import { toast } from "@/components/ui/toast"
import { FLATHUB_MIN_PAYMENT, STRIPE_MAX_PAYMENT } from "../../../env"
import { NumericInputValue } from "../../../types/Input"
import { formatCurrency } from "../../../utils/localize"
import * as Currency from "../../currency"
import VendingSharesPreview from "./VendingSharesPreview"
import { useMutation } from "@tanstack/react-query"
import {
  GetAppstreamAppstreamAppIdGet200,
  postAppVendingStatusVendingappAppIdPost,
  VendingConfig,
  VendingSetup,
} from "src/codegen"
import { Button } from "@/components/ui/button"
import { Loader2 } from "lucide-react"
import { useRouter } from "src/i18n/navigation"

interface Props {
  app: Pick<GetAppstreamAppstreamAppIdGet200, "id" | "name" | "bundle">
  vendingConfig: VendingConfig
  amount: NumericInputValue
  setAmount: (amount: NumericInputValue) => void
  vendingSetup: VendingSetup
}

/**
 * The control elements to set purchasers intent before creating a transaction.
 */
const PurchaseControls: FunctionComponent<Props> = ({
  app,
  vendingConfig,
  amount,
  setAmount,
  vendingSetup,
}) => {
  const t = useTranslations()
  const router = useRouter()
  const locale = useLocale()

  const cents = Math.round(amount.live * 100)

  // Prepare submission logic to create a transaction
  const submitPurchaseMutation = useMutation({
    mutationKey: ["vending-status-app", app.id],
    mutationFn: () => {
      return postAppVendingStatusVendingappAppIdPost(
        app.id,
        {
          currency: "usd",
          amount: cents,
        },
        {
          withCredentials: true,
        },
      )
    },
    onSuccess: (data) => {
      router.push(`/payment/${data.data.transaction}`, undefined)
    },
    onError: () => {
      toast.error(t("network-error-try-again"))
    },
  })

  // Obtain currency values for display
  const prettyMinimum = formatCurrency(
    vendingSetup.minimum_payment / 100,
    locale,
  )
  const prettyRecommended = formatCurrency(
    vendingSetup.recommended_donation / 100,
    locale,
  )

  const canSubmit =
    cents >= vendingSetup.minimum_payment &&
    amount.live >= FLATHUB_MIN_PAYMENT &&
    amount.live <= STRIPE_MAX_PAYMENT

  // When the minimum payment is 0, the application does not require payment
  const isDonationOnly = vendingSetup.minimum_payment === 0

  return (
    <form
      className="flex flex-col gap-6 rounded-xl bg-card p-5 sm:p-7"
      onSubmit={(event) => {
        event.preventDefault()
        if (canSubmit && !submitPurchaseMutation.isPending) {
          submitPurchaseMutation.mutate()
        }
      }}
    >
      <div className="flex flex-col gap-3">
        <label htmlFor="purchase-amount" className="text-xl font-semibold">
          {paymentFlowText(
            isDonationOnly ? "select-donation-amount" : "purchase-amount",
          )}
        </label>
        <p id="price-guidance" className="text-sm text-muted-foreground">
          {isDonationOnly
            ? paymentFlowText("suggested-contribution", {
                amount: prettyRecommended,
              })
            : paymentFlowText("app-payment-information", {
                minvalue: prettyMinimum,
                recvalue: prettyRecommended,
              })}
        </p>
        <Currency.Input
          id="purchase-amount"
          name="amount"
          aria-describedby="price-guidance"
          aria-invalid={!canSubmit}
          inputValue={amount}
          setValue={setAmount}
          maximum={STRIPE_MAX_PAYMENT}
        />
        <Currency.MinMaxError
          value={amount}
          minimum={Math.max(
            vendingSetup.minimum_payment / 100,
            FLATHUB_MIN_PAYMENT,
          )}
          maximum={STRIPE_MAX_PAYMENT}
        />
      </div>
      <div className="pt-5">
        <VendingSharesPreview
          price={cents}
          app={app}
          appShare={vendingSetup.appshare}
          vendingConfig={vendingConfig}
        />
      </div>
      <Button
        size="lg"
        disabled={!canSubmit || submitPurchaseMutation.isPending}
      >
        {submitPurchaseMutation.isPending && (
          <Loader2 className="me-2 h-4 w-4 animate-spin" />
        )}
        {paymentFlowText("continue-to-checkout")}
      </Button>
    </form>
  )
}

export default PurchaseControls

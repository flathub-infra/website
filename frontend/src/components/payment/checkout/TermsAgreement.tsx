import { paymentFlowText } from "src/components/payment/PaymentFlow.messages"
import { Button } from "@/components/ui/button"
import { useTranslations } from "next-intl"
import { FunctionComponent, useState } from "react"
import { Checkbox } from "@/components/ui/checkbox"
import { TransactionCancelButtonPrep } from "./Checkout"
import { Link } from "src/i18n/navigation"
import { checkoutActions, checkoutPanel } from "../payment-styles"

interface Props {
  onConfirm: () => void
  transactionId: string
}

const TermsAgreement: FunctionComponent<Props> = ({
  onConfirm,
  transactionId,
}) => {
  const t = useTranslations()

  const [checked, setChecked] = useState(false)

  return (
    <div className={checkoutPanel}>
      <h2 className="text-xl font-semibold">
        <Link
          className="underline underline-offset-4"
          href="/terms-and-conditions"
          target="_blank"
          rel="noreferrer"
        >
          {paymentFlowText("purchase-terms")}
        </Link>
      </h2>
      <div className="flex items-start gap-3">
        <Checkbox
          className="border-2"
          id="purchase-terms-confirm"
          checked={checked}
          onCheckedChange={(event) => {
            setChecked(Boolean(event))
          }}
        />
        <div className="grid gap-1.5 leading-none">
          <label
            className="cursor-pointer text-sm leading-relaxed"
            htmlFor="purchase-terms-confirm"
          >
            {paymentFlowText("purchase-terms-confirmation")}
          </label>
        </div>
      </div>
      <div className={checkoutActions}>
        <TransactionCancelButtonPrep transactionId={transactionId} />
        <Button
          size="lg"
          className="w-full sm:w-auto"
          disabled={!checked}
          onClick={onConfirm}
        >
          {t("continue")}
        </Button>
      </div>
    </div>
  )
}

export default TermsAgreement

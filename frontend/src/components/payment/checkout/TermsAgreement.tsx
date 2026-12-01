import { paymentFlowText } from "src/components/payment/PaymentFlow.messages"
import { Button } from "@/components/ui/button"
import { useTranslations } from "next-intl"
import { FunctionComponent, useState } from "react"
import { Checkbox } from "@/components/ui/checkbox"
import { TransactionCancelButtonPrep } from "./Checkout"
import { Link } from "src/i18n/navigation"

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
    <div className="flex flex-col gap-5 rounded-xl bg-card p-5 sm:p-7">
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
      <div className="flex flex-col-reverse gap-3 pt-5 sm:flex-row sm:justify-between">
        <TransactionCancelButtonPrep
          className="w-full sm:w-auto"
          transactionId={transactionId}
        />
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

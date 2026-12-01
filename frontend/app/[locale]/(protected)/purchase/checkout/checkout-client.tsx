"use client"

import { paymentFlowText } from "src/components/payment/PaymentFlow.messages"
import { useTranslations } from "next-intl"
import { usePendingTransaction } from "src/hooks/usePendingTransaction"
import { Link } from "src/i18n/navigation"

export default function CheckoutClient() {
  const t = useTranslations()
  const [pending] = usePendingTransaction()

  return (
    <div className="mx-auto my-8 w-11/12 max-w-xl">
      <h1 className="my-8 text-4xl font-extrabold">{t("checkout")}</h1>
      {pending?.missingAppIDs?.length ? (
        <>
          <p>{paymentFlowText("purchase-before-install")}</p>
          <ul className="mt-4 space-y-2">
            {pending.missingAppIDs.map((id) => (
              <li key={id} className="py-3">
                <Link
                  className="underline [overflow-wrap:anywhere]"
                  href={`/apps/purchase/${encodeURIComponent(id)}`}
                >
                  {t("kind-purchase-app", { appName: id })}
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p>{paymentFlowText("no-pending-installation")}</p>
      )}
    </div>
  )
}

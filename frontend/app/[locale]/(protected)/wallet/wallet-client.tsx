"use client"

import { pageContent } from "src/components/page-styles"
import { useTranslations } from "next-intl"
import SavedCards from "../../../../src/components/payment/cards/SavedCards"
import TransactionHistory from "../../../../src/components/payment/transactions/TransactionHistory"
import type { JSX } from "react"

const WalletClient = (): JSX.Element => {
  const t = useTranslations()

  return (
    <div className={pageContent}>
      <h1 className="pt-12 pb-6 text-4xl font-extrabold">{t("user-wallet")}</h1>
      <div className="flex flex-col gap-6">
        <SavedCards />
        <TransactionHistory />
      </div>
    </div>
  )
}

export default WalletClient

"use client"

import { paymentFlowText } from "src/components/payment/PaymentFlow.messages"
import { paymentSurface } from "src/components/payment/payment-styles"

import { useState } from "react"
import { useTranslations } from "next-intl"
import * as AppVendingControls from "../../../../../src/components/application/AppVendingControls"
import LoginGuard from "../../../../../src/components/login/LoginGuard"
import LogoImage from "src/components/LogoImage"
import { Link } from "src/i18n/navigation"
import { useUserContext } from "src/context/user-info"
import {
  GetAppstreamAppstreamAppIdGet200,
  useGetAppVendingSetupVendingappAppIdSetupGet,
  VendingConfig,
} from "../../../../../src/codegen"
import { NumericInputValue } from "../../../../../src/types/Input"
import Spinner from "../../../../../src/components/Spinner"
import { isDesktopAppstreamTypeGuard } from "@/lib/helpers"

interface Props {
  app: GetAppstreamAppstreamAppIdGet200
  vendingConfig: VendingConfig
}

export default function AppPurchaseClient({ app, vendingConfig }: Props) {
  return (
    <LoginGuard>
      <PurchaseAmount app={app} vendingConfig={vendingConfig} />
    </LoginGuard>
  )
}

function PurchaseAmount({ app, vendingConfig }: Props) {
  const t = useTranslations()
  const user = useUserContext()

  // Need app vending configuration to initialize payment value
  const [manualAmount, setManualAmount] = useState<NumericInputValue | null>(
    null,
  )

  const vendingSetup = useGetAppVendingSetupVendingappAppIdSetupGet(app.id, {
    axios: { withCredentials: true },
    query: {
      enabled: !!app.id && !!user.info,
    },
  })

  const amount =
    manualAmount ??
    (vendingSetup.data
      ? {
          live: vendingSetup.data.data.recommended_donation / 100,
          settled: vendingSetup.data.data.recommended_donation / 100,
        }
      : { live: 0, settled: 0 })

  const setAmount = (newAmount: NumericInputValue) => {
    setManualAmount(newAmount)
  }

  if (vendingSetup.isError) {
    return (
      <>
        <h1 className="my-8 text-4xl font-extrabold">{t("whoops")}</h1>
        <p role="alert">{t("failed-to-load-refresh")}</p>
      </>
    )
  }

  if (vendingSetup.isPending) {
    return <Spinner size="s" />
  }

  const isDonationOnly = vendingSetup.data.data.minimum_payment === 0

  if (isDesktopAppstreamTypeGuard(app) === false) {
    return (
      <>
        <h1 className="my-8 text-4xl font-extrabold">{t("whoops")}</h1>
        <p>{t("vending.purchase-not-available")}</p>
      </>
    )
  }

  return (
    <div
      className={`${paymentSurface} mx-auto my-8 flex w-11/12 max-w-xl flex-col gap-6 sm:my-12`}
    >
      <header className="flex items-center gap-4">
        <Link
          href={`/apps/${app.id}`}
          aria-label={app.name}
          className="size-16 shrink-0 sm:size-20"
        >
          <LogoImage iconUrl={app.icon} appName={app.name} size={96} priority />
        </Link>
        <div className="min-w-0">
          <h1 className="text-balance text-3xl font-bold tracking-tight [overflow-wrap:anywhere]">
            {t(isDonationOnly ? "kind-donate-app" : "kind-purchase-app", {
              appName: app.name,
            })}
          </h1>
        </div>
      </header>
      {vendingSetup.data.data.status === "no-config" ? (
        <p>{t("vending.purchase-not-available")}</p>
      ) : (
        <AppVendingControls.PurchaseControls
          app={app}
          vendingConfig={vendingConfig}
          amount={amount}
          setAmount={setAmount}
          vendingSetup={vendingSetup.data.data}
        />
      )}
      <details>
        <summary className="cursor-pointer text-sm font-medium">
          {paymentFlowText("have-ownership-token")}
        </summary>
        <AppVendingControls.OwnershipTokenRedeemDialog app={app} />
      </details>
    </div>
  )
}

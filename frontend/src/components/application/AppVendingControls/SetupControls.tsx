import { useTranslations } from "next-intl"
import { FormEvent, FunctionComponent, useState } from "react"
import { toast } from "sonner"
import { FLATHUB_MIN_PAYMENT, STRIPE_MAX_PAYMENT } from "../../../env"
import { NumericInputValue } from "../../../types/Input"
import * as Currency from "../../currency"
import Spinner from "../../Spinner"
import VendingSharesPreview from "./VendingSharesPreview"
import { paymentSettingsText } from "./PaymentSettings.messages"
import { paymentSurface } from "../../payment/payment-styles"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { AxiosError } from "axios"
import {
  GetAppstreamAppstreamAppIdGet200,
  getGetAppVendingSetupVendingappAppIdSetupGetQueryKey,
  getGetStorefrontInfoPurchasesStorefrontInfoGetQueryKey,
  postAppVendingSetupVendingappAppIdSetupPost,
  statusVendingStatusGet,
  VendingConfig,
} from "src/codegen"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Link } from "src/i18n/navigation"
import { ChevronDown, CreditCard } from "lucide-react"
import { useManagementSetup } from "./useManagementSetup"

interface Props {
  app: Pick<GetAppstreamAppstreamAppIdGet200, "id" | "name" | "bundle">
  vendingConfig: VendingConfig
}

interface PaymentDraft {
  vendingEnabled: boolean
  requirePayment: boolean
  appShare: number
  recommendedDonation: NumericInputValue
  minPayment: NumericInputValue
}

function paymentAmount(cents: number): NumericInputValue {
  const amount = Math.max(cents / 100, FLATHUB_MIN_PAYMENT)
  return { live: amount, settled: amount }
}

/**
 * The control elements to see and alter the vending price and split for an application.
 * It is assumed that parent will check whether to render these to the logged in user.
 */
const SetupControls: FunctionComponent<Props> = ({ app, vendingConfig }) => {
  const t = useTranslations()
  const client = useQueryClient()

  const [draft, setDraft] = useState<Partial<PaymentDraft>>({})
  function edit(change: Partial<PaymentDraft>) {
    setDraft((previous) => ({ ...previous, ...change }))
  }

  const statusQuery = useQuery({
    queryKey: ["/vending/status"],
    queryFn: () =>
      statusVendingStatusGet({
        withCredentials: true,
      }),
  })

  // Need existing app vending configuration to initialise controls
  const vendingSetup = useManagementSetup(app.id)

  const saved = vendingSetup.data?.data
  const {
    vendingEnabled,
    requirePayment,
    appShare,
    recommendedDonation,
    minPayment,
  } = {
    vendingEnabled: (saved?.recommended_donation ?? 0) > 0,
    requirePayment: (saved?.minimum_payment ?? 0) > 0,
    appShare: saved?.appshare ?? 50,
    recommendedDonation: paymentAmount(saved?.recommended_donation ?? 0),
    minPayment: paymentAmount(saved?.minimum_payment ?? 0),
    ...draft,
  }

  // Tell backend to update the setup on submission
  const setAppVendingSetupMutation = useMutation({
    onMutate: () => vendingSetup.queryKey,
    mutationFn: () =>
      postAppVendingSetupVendingappAppIdSetupPost(
        app.id,
        {
          currency: "usd",
          appshare: appShare,
          minimum_payment:
            vendingEnabled && requirePayment
              ? Math.round(minPayment.live * 100)
              : 0,
          recommended_donation: vendingEnabled
            ? Math.round(recommendedDonation.live * 100)
            : 0,
        },
        {
          withCredentials: true,
        },
      ),
    onSuccess: async (data, _variables, queryKey) => {
      if (!queryKey || !client.getQueryState(queryKey)) {
        return
      }
      await client.cancelQueries({ queryKey, exact: true })
      client.setQueryData(queryKey, (previous) =>
        previous === undefined ? undefined : data,
      )
      setDraft({})
      void client.invalidateQueries({
        queryKey: getGetAppVendingSetupVendingappAppIdSetupGetQueryKey(app.id),
      })
      void client.invalidateQueries({
        queryKey: getGetStorefrontInfoPurchasesStorefrontInfoGetQueryKey({
          app_id: app.id,
        }),
      })
      toast.success(paymentSettingsText("app-vending-settings-confirmed"))
    },
    onError: (error: AxiosError<{ status: string; error: string }>) => {
      if (error && error.response) {
        toast.error(t(error.response.data.error))
      } else {
        toast.error(t("network-error-try-again"))
      }
    },
  })

  const isValidRecommended =
    (!requirePayment || recommendedDonation.live >= minPayment.live) &&
    recommendedDonation.live >= FLATHUB_MIN_PAYMENT &&
    recommendedDonation.live <= STRIPE_MAX_PAYMENT

  const isValidState =
    isValidRecommended &&
    (!requirePayment || minPayment.live >= FLATHUB_MIN_PAYMENT)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (
      (!vendingEnabled || isValidState) &&
      !setAppVendingSetupMutation.isPending
    ) {
      setAppVendingSetupMutation.mutate()
    }
  }

  if (
    statusQuery.isPending ||
    vendingSetup.isPending ||
    setAppVendingSetupMutation.isPending
  ) {
    return <Spinner size="m" />
  }

  if (!statusQuery.data || !vendingSetup.data) {
    return <p role="alert">{t("failed-to-load-refresh")}</p>
  }
  if (
    vendingSetup.data.data.status === "ok" &&
    !vendingSetup.data.data.is_owner
  ) {
    return <p>{paymentSettingsText("payments-owner-only")}</p>
  }
  if (!statusQuery.data.data || !statusQuery.data.data.details_submitted) {
    return (
      <div className="flex flex-col items-start gap-6">
        <p className="max-w-prose text-sm leading-relaxed text-foreground">
          {paymentSettingsText("payments-description")}
        </p>
        <div className="flex w-full max-w-prose flex-wrap items-center justify-between gap-4 py-4">
          <div className="flex items-center gap-3">
            <CreditCard
              className="size-5 shrink-0 text-muted-foreground"
              aria-hidden
            />
            <div className="flex flex-col gap-1">
              <h3 className="text-sm font-semibold">Stripe Express</h3>
              <p className="text-sm text-muted-foreground">
                {paymentSettingsText("payment-account-status")}
              </p>
            </div>
          </div>
          <Button asChild>
            <Link href="/developer-portal#accepting-payment">
              {paymentSettingsText("set-up-payments")}
            </Link>
          </Button>
        </div>
      </div>
    )
  }

  return (
    <form
      className={`${paymentSurface} flex max-w-xl flex-col gap-6`}
      onSubmit={handleSubmit}
    >
      <div className="rounded-xl bg-foreground/5 p-1">
        <label
          className="flex min-h-12 cursor-pointer items-center justify-between gap-4 rounded-lg px-3 py-2 font-medium hover:bg-foreground/5"
          htmlFor="accept-payments"
        >
          {paymentSettingsText("enable-app-vending")}
          <Switch
            className="dark:[&>[data-slot=switch-thumb]]:bg-flathub-lotion"
            id="accept-payments"
            checked={vendingEnabled}
            onCheckedChange={(vendingEnabled) => edit({ vendingEnabled })}
          />
        </label>
        {vendingEnabled && (
          <label
            htmlFor="require-payment"
            className="flex min-h-12 cursor-pointer items-center justify-between gap-4 rounded-lg px-3 py-2 font-medium hover:bg-foreground/5"
          >
            {paymentSettingsText("require-payment")}
            <Switch
              className="dark:[&>[data-slot=switch-thumb]]:bg-flathub-lotion"
              id="require-payment"
              checked={requirePayment}
              onCheckedChange={(requirePayment) => edit({ requirePayment })}
            />
          </label>
        )}
      </div>
      {vendingEnabled && (
        <>
          <div className="grid max-w-[23rem] grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-4">
            <div className="flex flex-col gap-2">
              <label
                className="text-sm font-medium"
                htmlFor="recommended-payment"
              >
                {paymentSettingsText("recommended-payment")}
              </label>
              <Currency.Input
                id="recommended-payment"
                inputValue={recommendedDonation}
                setValue={(recommendedDonation) =>
                  edit({ recommendedDonation })
                }
                disabled={!vendingEnabled}
                maximum={STRIPE_MAX_PAYMENT}
              />
              <Currency.MinMaxError
                value={recommendedDonation}
                minimum={Math.max(
                  FLATHUB_MIN_PAYMENT,
                  requirePayment ? minPayment.live : 0,
                )}
                maximum={STRIPE_MAX_PAYMENT}
              />
            </div>
            {requirePayment && (
              <div className="flex flex-col gap-2">
                <label
                  className="text-sm font-medium"
                  htmlFor="minimum-payment"
                >
                  {paymentSettingsText("minimum-payment")}
                </label>
                <Currency.Input
                  id="minimum-payment"
                  inputValue={minPayment}
                  setValue={(minPayment) => edit({ minPayment })}
                  disabled={!vendingEnabled || !requirePayment}
                  maximum={STRIPE_MAX_PAYMENT}
                />
                <Currency.MinMaxError
                  value={minPayment}
                  minimum={FLATHUB_MIN_PAYMENT}
                  maximum={STRIPE_MAX_PAYMENT}
                />
              </div>
            )}
          </div>
          <div className="rounded-xl bg-foreground/5 p-4 sm:p-5">
            <VendingSharesPreview
              price={recommendedDonation.live * 100}
              app={app}
              appShare={appShare}
              setAppShare={(appShare) => edit({ appShare })}
              vendingConfig={vendingConfig}
              interactive
            />
            {requirePayment && (
              <details className="group mt-3">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-lg text-sm font-medium text-primary focus-visible:outline-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
                  {paymentSettingsText("minimum-payment-split")}
                  <ChevronDown
                    aria-hidden
                    className="size-4 shrink-0 group-open:rotate-180"
                  />
                </summary>
                <div className="pt-4">
                  <VendingSharesPreview
                    price={minPayment.live * 100}
                    app={app}
                    appShare={appShare}
                    vendingConfig={vendingConfig}
                  />
                </div>
              </details>
            )}
          </div>
        </>
      )}
      <div>
        <Button
          size="lg"
          disabled={vendingEnabled && !isValidState}
          type="submit"
        >
          {paymentSettingsText("confirm-settings")}
        </Button>
      </div>
    </form>
  )
}

export default SetupControls

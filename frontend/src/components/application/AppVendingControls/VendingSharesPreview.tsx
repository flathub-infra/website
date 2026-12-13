import { paymentFlowText } from "src/components/payment/PaymentFlow.messages"
import {
  Slider,
  SliderControl,
  SliderTrack,
  SliderThumb,
} from "@ui-sdk/react/slider"
import { useFormatter, useLocale, useTranslations } from "next-intl"
import type {
  GetAppstreamAppstreamAppIdGet200,
  VendingConfig,
} from "src/codegen"
import { formatCurrency } from "src/utils/localize"
import { computeAppShares, computeShares } from "src/utils/vending"
import { formatRuntimeLabel } from "../../charts/statistics-chart-utils"
import PaymentBreakdown from "../../payment/PaymentBreakdown"
import { paymentSettingsText } from "./PaymentSettings.messages"

interface Props {
  price: number
  app: Pick<GetAppstreamAppstreamAppIdGet200, "id" | "name" | "bundle">
  appShare: number
  setAppShare?: (share: number) => void
  vendingConfig: VendingConfig
  interactive?: boolean
}

export default function VendingSharesPreview({
  price,
  app,
  appShare,
  setAppShare,
  vendingConfig,
  interactive,
}: Props) {
  const t = useTranslations()
  const locale = useLocale()
  const format = useFormatter()
  const total = Math.round(price)
  const rows = computeAppShares(
    total,
    computeShares(app, appShare, vendingConfig),
    vendingConfig,
  )
  const colors = [
    "bg-flathub-celestial-blue",
    "bg-flathub-sunset-pink",
    "bg-flathub-status-green",
  ]
  const distributable = rows.length ? 100 * (1 - rows.at(-1)[1] / total) : 100
  const appPercentage = rows.length ? (100 * rows[0][1]) / total : appShare
  const color = (i: number) => {
    if (i === rows.length - 1) {
      return interactive
        ? "bg-flathub-status-yellow"
        : "bg-flathub-granite-gray"
    }
    return colors[i % colors.length]
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="text-base font-semibold">
          {paymentFlowText("payment-split")}
        </h3>
        <span className="text-sm font-semibold tabular-nums">
          {formatCurrency(total / 100, locale)}
        </span>
      </div>
      {interactive && (
        <div className="relative mb-2 mt-7 h-4 w-full max-w-md">
          <span
            aria-hidden
            className="absolute -top-8 start-(--app-share) -translate-x-1/2 rounded-full bg-flathub-celestial-blue/10 px-2 py-0.5 text-sm font-semibold text-flathub-celestial-blue rtl:translate-x-1/2"
            style={
              { "--app-share": `${appPercentage}%` } as React.CSSProperties
            }
          >
            {format.number(appPercentage / 100, { style: "percent" })}
          </span>
          <div
            aria-hidden
            className="flex h-4 overflow-hidden rounded-full bg-flathub-gainsborow/50 shadow-inner dark:bg-flathub-granite-gray/30"
          >
            {rows.map(([id, cents], i) => (
              <span
                key={id}
                className={`w-(--share) ${color(i)}`}
                style={
                  {
                    "--share": `${(100 * cents) / total}%`,
                  } as React.CSSProperties
                }
              />
            ))}
          </div>
          <Slider
            className="absolute inset-y-0 start-(--slider-start) flex w-(--slider-width) touch-none items-center select-none"
            style={
              {
                "--slider-start": `${distributable / 10}%`,
                "--slider-width": `${distributable * 0.9}%`,
              } as React.CSSProperties
            }
            min={10}
            max={100}
            step={1}
            value={appShare}
            onValueChange={(value) => setAppShare?.(value)}
          >
            <SliderControl className="relative flex h-full w-full items-center">
              <SliderTrack className="h-full grow">
                <SliderThumb
                  className="block h-6 w-2 cursor-grab rounded-sm bg-white shadow-md focus-visible:outline-2 focus-visible:outline-primary active:cursor-grabbing dark:bg-flathub-gainsborow"
                  aria-label={paymentSettingsText("app-share-after-fees", {
                    percentage: format.number(appShare / 100, {
                      style: "percent",
                    }),
                  })}
                />
              </SliderTrack>
            </SliderControl>
          </Slider>
        </div>
      )}
      {rows.length > 0 ? (
        <>
          {!interactive && (
            <div aria-hidden className="flex h-2 overflow-hidden rounded-full">
              {rows.map(([id, cents], i) => (
                <span
                  key={id}
                  className={`w-(--share) ${color(i)}`}
                  style={
                    {
                      "--share": `${(100 * cents) / total}%`,
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>
          )}
          <PaymentBreakdown
            rows={rows.map(([id, cents], i) => ({
              label:
                i === 0
                  ? app.name
                  : id === "Flathub"
                    ? t("flathub")
                    : formatRuntimeLabel(id),
              cents,
              currency: "USD",
              marker: color(i),
            }))}
          />
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          {paymentFlowText("split-unavailable")}
        </p>
      )}
    </section>
  )
}

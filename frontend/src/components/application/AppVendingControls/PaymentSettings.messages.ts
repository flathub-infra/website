import { createTranslator } from "next-intl"

export const paymentSettingsText = createTranslator({
  locale: "en",
  messages: {
    payments: "Payments",
    "payments-owner-only":
      "Only the account that set up payments for this app can change its payment settings.",
    "payments-not-configured": "Payments haven’t been set up for this app.",
    "payments-description":
      "Connect a Stripe Express account to accept payments.",
    "payment-account-status": "Account setup required",
    "set-up-payments": "Set up payments",
    "enable-app-vending": "Accept payments",
    "require-payment": "Require payment to install",
    "recommended-payment": "Suggested payment",
    "minimum-payment": "Minimum payment",
    "minimum-payment-split": "Preview the minimum payment",
    "app-share-after-fees": "App share after fees: {percentage}",
    "confirm-settings": "Save payment settings",
    "app-vending-settings-confirmed": "Payment settings saved",
  },
})

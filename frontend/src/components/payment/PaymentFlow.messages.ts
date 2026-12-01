import { createTranslator } from "next-intl"

export const paymentFlowText = createTranslator({
  locale: "en",
  messages: {
    "continue-to-checkout": "Continue to checkout",
    "awaiting-payment": "Awaiting payment",
    "purchase-before-install":
      "Purchase these apps to continue your installation.",
    "no-pending-installation": "No installation is waiting for payment.",
    "continue-installation": "Continue installation",
    "pay-amount": "Pay {amount}",
    "purchase-amount": "Payment amount",
    "payment-split": "Payment breakdown",
    "split-unavailable": "No payment breakdown available for this amount.",
    "suggested-contribution": "Suggested contribution: {amount}.",
    "have-ownership-token": "Use an ownership token",
    "purchase-terms": "Purchase terms",
    "back-to-app": "View app",
    "save-card-for-reuse": "Save this card",
    "saved-cards": "Saved cards",
    "select-donation-amount": "Donation amount",
    "payment-details": "Payment details",
    "purchase-terms-confirmation":
      "I have read Flathub's terms and conditions. I agree to waive the 14-day cooling-off period for this download.",
    "app-payment-information": "Minimum: {minvalue}. Suggested: {recvalue}.",
  },
})

// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { expect, it, vi } from "vitest"
import PaymentForm from "./PaymentForm"

const api = vi.hoisted(() => ({
  cancel: vi.fn(),
  confirm: vi.fn(),
  token: vi.fn(),
  push: vi.fn(),
}))
vi.mock("src/codegen", () => ({
  cancelTransactionWalletTransactionsTxnCancelPost: api.cancel,
}))
vi.mock("src/i18n/navigation", () => ({
  useRouter: () => ({ push: api.push }),
}))
vi.mock("next-intl", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next-intl")>()),
  useTranslations: () => (key: string) => key,
}))
vi.mock("@/components/ui/checkbox", () => ({ Checkbox: () => null }))
vi.mock("@stripe/react-stripe-js", () => ({
  PaymentElement: () => null,
  useStripe: () => ({}),
  useElements: () => ({}),
}))
vi.mock("./stripe", () => ({
  createCardToken: api.token,
  confirmWalletPayment: api.confirm,
}))

it.each(["transaction-cancel", "Pay $8.00"])(
  "only performs the selected new-card action: %s",
  async (action) => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
    vi.clearAllMocks()
    api.token.mockResolvedValue("test-token")
    const client = new QueryClient()
    const host = document.body.appendChild(document.createElement("div"))
    const root = createRoot(host)
    try {
      await act(async () =>
        root.render(
          <QueryClientProvider client={client}>
            <PaymentForm
              total="$8.00"
              transactionId="123"
              callbackPage="/payment/details/123"
              intent={{ checkout_revision: 1, client_secret: "test" }}
              onError={async () => {}}
              canGoBack={false}
              goBack={() => {}}
            />
          </QueryClientProvider>,
        ),
      )
      const button = Array.from(host.querySelectorAll("button")).find(
        (button) => button.textContent === action,
      )!
      await act(async () => button.click())
      expect(api.cancel).toHaveBeenCalledTimes(
        action === "transaction-cancel" ? 1 : 0,
      )
      expect(api.token).toHaveBeenCalledTimes(action === "Pay $8.00" ? 1 : 0)
      expect(api.confirm).toHaveBeenCalledTimes(action === "Pay $8.00" ? 1 : 0)
      expect(api.push).toHaveBeenCalledWith("/payment/details/123")
    } finally {
      await act(async () => root.unmount())
      host.remove()
      client.clear()
      vi.unstubAllGlobals()
    }
  },
)

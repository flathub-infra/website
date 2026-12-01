// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, useState } from "react"
import { createRoot } from "react-dom/client"
import { expect, it, vi } from "vitest"
import PurchaseControls from "./PurchaseControls"

const { post, push } = vi.hoisted(() => ({ post: vi.fn(), push: vi.fn() }))
vi.mock("src/codegen", () => ({
  postAppVendingStatusVendingappAppIdPost: post,
}))
vi.mock("src/i18n/navigation", () => ({ useRouter: () => ({ push }) }))
vi.mock("next-intl", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next-intl")>()),
  useLocale: () => "en",
  useTranslations: () => (key: string) => key,
  useFormatter: () => ({ number: String }),
}))

it("submits the visible amount in whole cents before the input blurs", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  const client = new QueryClient()
  const host = document.body.appendChild(document.createElement("div"))
  const root = createRoot(host)
  post.mockResolvedValue({ data: { transaction: "123" } })
  function AmountForm() {
    const [amount, setAmount] = useState({ live: 8, settled: 8 })
    return (
      <PurchaseControls
        app={{
          id: "org.example.App",
          name: "Example",
          bundle: { type: "flatpak", value: "org.example.App" },
        }}
        amount={amount}
        setAmount={setAmount}
        vendingSetup={{
          status: "ok",
          appshare: 100,
          currency: "usd",
          recommended_donation: 800,
          minimum_payment: 400,
        }}
        vendingConfig={{
          status: "ok",
          platforms: {},
          fee_cost_percent: 5,
          fee_fixed_cost: 30,
          fee_prefer_percent: 10,
        }}
      />
    )
  }
  try {
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <AmountForm />
        </QueryClientProvider>,
      ),
    )
    const input = host.querySelector("input")!
    await act(async () => {
      input.focus()
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )!.set!.call(input, "10.07")
      input.dispatchEvent(new Event("input", { bubbles: true }))
    })
    expect(document.activeElement).toBe(input)
    await act(async () => host.querySelector("form")!.requestSubmit())
    expect(post).toHaveBeenCalledWith(
      "org.example.App",
      { amount: 1007, currency: "usd" },
      { withCredentials: true },
    )
    expect(push).toHaveBeenCalledWith("/payment/123", undefined)
  } finally {
    await act(async () => root.unmount())
    host.remove()
    client.clear()
    vi.unstubAllGlobals()
  }
})

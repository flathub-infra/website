// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { expect, it, vi } from "vitest"
import PurchaseWorkflowClient from "./purchase-workflow-client"

const state = vi.hoisted(() => ({
  check: vi.fn(),
  token: vi.fn(),
  replace: vi.fn(),
  setPending: vi.fn(),
}))
vi.mock("src/codegen", () => ({
  checkPurchasesPurchasesCheckPurchasesPost: state.check,
  getUpdateTokenPurchasesGenerateUpdateTokenPost: state.token,
}))
vi.mock("src/i18n/navigation", () => ({
  useRouter: () => ({ replace: state.replace }),
}))
vi.mock("src/hooks/usePendingTransaction", () => ({
  usePendingTransaction: () => [null, state.setPending],
}))
vi.mock("next/navigation", () => ({
  useSearchParams: () =>
    new URLSearchParams({
      return: "http://localhost:30001/",
      refs: "org.example.One;org.example.Two",
    }),
}))
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }))

it("lists the apps the installer still needs and resumes only after delivery succeeds", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  const host = document.createElement("div")
  const root = createRoot(host)
  state.check.mockRejectedValueOnce({
    isAxiosError: true,
    response: {
      data: { detail: "purchase_necessary" },
      headers: { "missing-appids": "org.example.One,org.example.Two" },
    },
  })
  try {
    await act(async () => root.render(<PurchaseWorkflowClient />))
    expect(state.setPending).toHaveBeenCalledWith({
      redirect: "http://localhost:30001/",
      appIDs: ["org.example.One", "org.example.Two"],
      missingAppIDs: ["org.example.One", "org.example.Two"],
    })
    expect(state.replace).toHaveBeenCalledWith("/purchase/checkout")
    expect(state.token).not.toHaveBeenCalled()
    state.check.mockResolvedValue({})
    state.token.mockResolvedValue({ data: { token: "example" } })
    const callback = vi
      .fn()
      .mockResolvedValueOnce({ ok: false })
      .mockResolvedValueOnce({ ok: true })
    vi.stubGlobal("fetch", callback)
    await act(async () => root.render(<PurchaseWorkflowClient key="resume" />))
    expect(host.querySelector("[role=alert]")?.textContent).toBe(
      "app-install-error-try-again",
    )
    expect(state.setPending).not.toHaveBeenCalledWith(null)
    await act(async () => host.querySelector("button")!.click())
    expect(state.setPending).toHaveBeenCalledWith(null)
    expect(state.replace).toHaveBeenLastCalledWith("/purchase/finished")
  } finally {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  }
})

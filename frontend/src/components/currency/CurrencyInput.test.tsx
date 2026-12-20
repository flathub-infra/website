// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server"
import { expect, it, vi } from "vitest"
import CurrencyInput from "./CurrencyInput"

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations:
    () =>
    (key: string, { value }: { value: string }) =>
      `${key} ${value}`,
}))

function renderAmount(live: number, settled: number) {
  const host = document.createElement("div")
  host.innerHTML = renderToStaticMarkup(
    <CurrencyInput
      aria-describedby="guidance"
      inputValue={{ live, settled }}
      setValue={() => {}}
      minimum={2}
      maximum={100}
    />,
  )
  return {
    input: host.querySelector("input")!,
    error: host.querySelector('[role="alert"]'),
  }
}

it.each([
  [1, "value-at-least $2.00"],
  [101, "value-at-most $100.00"],
] as const)(
  "associates the settled amount %i with its error and guidance",
  (amount, message) => {
    const { input, error } = renderAmount(amount, amount)
    expect(error?.textContent).toBe(message)
    expect(error?.id).toBeTruthy()
    expect(input.getAttribute("aria-invalid")).toBe("true")
    expect(input.getAttribute("aria-describedby")).toBe(`guidance ${error?.id}`)
  },
)

it.each([
  [1, 5],
  [2, 1],
  [100, 101],
])("keeps only guidance when editing %i from %i", (live, settled) => {
  const { input, error } = renderAmount(live, settled)
  expect(error).toBeNull()
  expect(input.getAttribute("aria-invalid")).not.toBe("true")
  expect(input.getAttribute("aria-describedby")).toBe("guidance")
})

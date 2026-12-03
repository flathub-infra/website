import { expect, it } from "vitest"
import { buildDateInput, buildDateRange } from "./build-date-range"

it("displays linked date-only filters at midnight without changing their query time", () => {
  const input = buildDateInput("2024-02-29")
  expect(input).toBe("2024-02-29T00:00")
  expect(buildDateRange(input, "")).toEqual(buildDateRange("2024-02-29", ""))
})

it.each([
  "2025-02-30T12:00",
  "2025-02-29",
  "2026-04-31T12:00",
  "2024-02-29T24:00",
  "0000-02-28T12:00",
])("rejects a date or time that would roll over: %s", (value) =>
  expect(buildDateRange(value, "").invalid).toBe(true),
)

it.each([
  ["0001-02-28", "0001-02-28T00:00:00.000Z"],
  ["1970-01-01T00:00:01.001", "1970-01-01T00:00:01.001Z"],
  ["2024-02-29", "2024-02-29T00:00:00.000Z"],
  ["2024-02-29T12:00", "2024-02-29T12:00:00.000Z"],
  ["2024-02-29T12:34:56.7", "2024-02-29T12:34:56.700Z"],
])("interprets %s as UTC", (input, expected) => {
  expect(buildDateRange(input, "")).toEqual({
    from: expected,
    to: undefined,
    invalid: false,
  })
})

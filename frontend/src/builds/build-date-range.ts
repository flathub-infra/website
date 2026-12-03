import { utc } from "@date-fns/utc"
import { format, isValid, parse } from "date-fns"

const buildDateFormats = [
  "yyyy-MM-dd",
  "yyyy-MM-dd HH:mm",
  "yyyy-MM-dd HH:mm:ss",
  "yyyy-MM-dd HH:mm:ss.S",
  "yyyy-MM-dd HH:mm:ss.SS",
  "yyyy-MM-dd HH:mm:ss.SSS",
]

// Build filters store UTC values without a zone, as used by datetime-local.
export function buildDateInput(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00` : value
}

function parseBuildDate(value: string): string | undefined {
  const input = value.replace("T", " ")
  const pattern = buildDateFormats.find(
    (pattern) => pattern.length === input.length,
  )
  if (!pattern) {
    return undefined
  }
  const date = parse(input, pattern, 0, { in: utc })
  return isValid(date) && format(date, pattern) === input
    ? date.toISOString()
    : undefined
}

export function buildDateRange(fromInput: string, toInput: string) {
  const from = parseBuildDate(fromInput)
  const to = parseBuildDate(toInput)
  const invalid = Boolean(
    (fromInput && !from) || (toInput && !to) || (from && to && from > to),
  )
  return { from, to, invalid }
}

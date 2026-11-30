import { expect, test } from "bun:test"
import { formatDelta } from "../src/components/delta"

test("formatDelta rounds float noise, follows the locale, and guards NaN", () => {
  expect(formatDelta(0.1 + 0.2, "%", "en")).toBe("+0.3%")
  expect(formatDelta(-12.4, "", "de")).toBe("−12,4")
  expect(formatDelta(Number.NaN)).toBe("—")
})

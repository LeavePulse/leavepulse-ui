import { expect, test } from "bun:test"
import { atPace } from "../src/composables/motionSheets"

test("a time in a value takes the pace, and nothing else in it does", () => {
  expect(atPace("opacity 160ms cubic-bezier(0.2, 0, 0, 1) 0s, width .3s", 2)).toBe("opacity 80ms cubic-bezier(0.2, 0, 0, 1) 0s, width 150ms")
  expect(atPace("var(--duration-fast)", 2)).toBe("var(--duration-fast)")
  expect(atPace("lp-rise-2s 1s", 0.5)).toBe("lp-rise-2s 2000ms")
  expect(atPace("0.01ms", 2)).toBe("0.01ms")
})

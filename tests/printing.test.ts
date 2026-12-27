import { describe, expect, test } from "bun:test"
import { prefersReducedMotion } from "../src/composables/easing"
import { isPrinting, onPrint } from "../src/composables/printing"

function fakeWindow() {
  const page = new EventTarget() as unknown as Window
  const media = new EventTarget()
  Object.assign(page, { matchMedia: (query: string) => (query === "print" ? media : { matches: false }) })
  return { page, media }
}

describe("printing", () => {
  test("tells what waits, and counts as reduced motion until it is over", () => {
    const { page } = fakeWindow()
    let told = 0
    const stop = onPrint(page, () => told++)
    expect(isPrinting(page)).toBe(false)
    page.dispatchEvent(new Event("beforeprint"))
    expect(told).toBe(1)
    expect(prefersReducedMotion(page)).toBe(true)
    page.dispatchEvent(new Event("afterprint"))
    expect(prefersReducedMotion(page)).toBe(false)
    stop()
    page.dispatchEvent(new Event("beforeprint"))
    expect(told).toBe(1)
  })
  test("follows the print media of a page rendered by a tool", () => {
    const { page, media } = fakeWindow()
    let told = 0
    onPrint(page, () => told++)
    media.dispatchEvent(Object.assign(new Event("change"), { matches: true }))
    expect(told).toBe(1)
    expect(isPrinting(page)).toBe(true)
    media.dispatchEvent(Object.assign(new Event("change"), { matches: false }))
    expect(isPrinting(page)).toBe(false)
  })
})

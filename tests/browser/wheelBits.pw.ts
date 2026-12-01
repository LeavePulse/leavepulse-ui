import type { Locator } from "@playwright/test"
import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => page.goto("/tests/browser/?scenario=wheel-bits"))

/*
 * Wheel events dispatched as the browser would (cancelable, bubbling), in one
 * burst so a swipe reads as one swipe; each says whether the control took it
 * (cancelled it) or left it to the page.
 */
type Wheel = { dx?: number; dy?: number; shift?: boolean; mode?: number; atX?: boolean }
function fire(target: Locator, ...wheels: Wheel[]) {
  return target.evaluate((el, list) => {
    const box = el.getBoundingClientRect()
    return list.map((w) => {
      const e = new WheelEvent("wheel", {
        deltaX: w.dx ?? 0,
        deltaY: w.dy ?? 0,
        deltaMode: w.mode ?? 0,
        shiftKey: !!w.shift,
        clientX: box.left + box.width / 2,
        clientY: box.top + box.height / 2,
        bubbles: true,
        cancelable: true,
      })
      el.dispatchEvent(e)
      return e.defaultPrevented
    })
  }, wheels)
}
const notch = (dy: number): Wheel => ({ dy })
const swipe = (dx: number, n: number): Wheel[] => Array.from({ length: n }, () => ({ dx }))

test("slider: a notch steps only while focused; at an end the page keeps the wheel", async ({ page }) => {
  const thumb = page.getByTestId("one").getByRole("slider")
  const value = page.getByTestId("one-value")
  // Hovering a horizontal slider never stops the page scrolling.
  expect(await fire(thumb, notch(100))).toEqual([false])
  await expect(value).toHaveText("50")
  await thumb.focus()
  expect(await fire(thumb, notch(100))).toEqual([true])
  await expect(value).toHaveText("55")
  await expect(page.getByTestId("one-changes")).toHaveText("1")
  expect(await fire(thumb, notch(-100))).toEqual([true])
  await expect(value).toHaveText("50")
  // Firefox's line-mode notch is a notch too.
  expect(await fire(thumb, { dy: 3, mode: 1 })).toEqual([true])
  await expect(value).toHaveText("55")
  await page.keyboard.press("End")
  await expect(value).toHaveText("100")
  expect(await fire(thumb, notch(100))).toEqual([false])
  expect(await fire(thumb, ...swipe(10, 1))).toEqual([false])
  expect(await fire(thumb, notch(-100))).toEqual([true])
  await expect(value).toHaveText("95")
})

test("slider: a sideways swipe (or Shift + wheel) moves it on hover, by whole steps, and commits at rest", async ({ page }) => {
  const thumb = page.getByTestId("one").getByRole("slider")
  const value = page.getByTestId("one-value")
  const width = (await page.getByTestId("one").locator("[data-variant]").boundingBox())?.width ?? 372
  // A third of the width is a third of the range: 50 → ~83, on a step of 5.
  expect(await fire(thumb, ...swipe(width / 30, 10))).toEqual(Array(10).fill(true))
  await expect.poll(async () => Number(await value.textContent())).toBeGreaterThan(75)
  expect(Number(await value.textContent()) % 5).toBe(0)
  await expect(page.getByTestId("one-changes")).toHaveText("1")
  const before = Number(await value.textContent())
  expect(await fire(thumb, { dy: 60, shift: true })).toEqual([true])
  await expect.poll(async () => Number(await value.textContent())).toBeGreaterThan(before)
  // An up/down touchpad swipe over an unfocused slider is the page's.
  expect(await fire(thumb, { dy: 8 })).toEqual([false])
  // Real wheel: the browser delivers it to the listener and the page does not scroll.
  await thumb.focus()
  await thumb.hover()
  const now = Number(await value.textContent())
  await page.mouse.wheel(0, -100)
  await expect(value).toHaveText(String(now - 5))
  expect(await page.evaluate(() => scrollY)).toBe(0)
})

test("range slider: the focused thumb steps, else the one under the pointer; neither passes the other", async ({ page }) => {
  const [from, to] = await page.getByTestId("range").getByRole("slider").all()
  const value = page.getByTestId("range-value")
  await to!.focus()
  expect(await fire(to!, notch(100))).toEqual([true])
  await expect(value).toHaveText("20-85")
  // Hovering the low thumb, a sideways swipe moves it.
  await to!.blur()
  expect(await fire(from!, ...swipe(8, 5))).toEqual(Array(5).fill(true))
  await expect.poll(async () => (await value.textContent())!.split("-")[0]).not.toBe("20")
  // Against the other thumb (minGap 10) the low one stops and the page takes the wheel.
  await from!.focus()
  for (let i = 0; i < 20 && (await fire(from!, notch(100)))[0]; i++) await page.waitForTimeout(20)
  await expect(value).toHaveText("75-85")
  expect(await fire(from!, notch(100))).toEqual([false])
})

test("wake variant: the same wheel", async ({ page }) => {
  const thumb = page.getByTestId("wake").getByRole("slider")
  await thumb.focus()
  expect(await fire(thumb, notch(100))).toEqual([true])
  await expect(page.getByTestId("one-value")).toHaveText("55")
})

test("time field: the wheel steps the focused segment; invertible, and off with disableWheelChange", async ({ page }) => {
  const hour = page.getByTestId("time").locator('[data-reka-time-field-segment="hour"]')
  const value = page.getByTestId("time-value")
  expect(await fire(hour, notch(100))).toEqual([false])
  await expect(value).toHaveText("09:30")
  await hour.focus()
  expect(await fire(hour, notch(100))).toEqual([true])
  await expect(value).toHaveText("10:30")
  // A touchpad swipe: a step per 24px.
  expect(await fire(hour, { dy: -8 }, { dy: -8 }, { dy: -8 })).toEqual([true, true, true])
  await expect(value).toHaveText("09:30")
  // Sideways is not the field's.
  expect(await fire(hour, ...swipe(10, 1))).toEqual([false])

  const inverted = page.getByTestId("time-inverted").locator('[data-reka-time-field-segment="minute"]')
  await inverted.focus()
  expect(await fire(inverted, notch(100))).toEqual([true])
  await expect(value).toHaveText("09:29")

  const off = page.getByTestId("time-off").locator('[data-reka-time-field-segment="hour"]')
  await off.focus()
  expect(await fire(off, notch(100))).toEqual([false])
  await expect(value).toHaveText("09:29")
})

test("image compare: a sideways swipe moves the divider on hover; a notch only while it is focused", async ({ page }) => {
  const compare = page.getByTestId("compare")
  const split = page.getByTestId("split-value")
  expect(await fire(compare, notch(100))).toEqual([false])
  expect(await fire(compare, { dy: 8 })).toEqual([false])
  // 40px of 400 is a tenth.
  expect(await fire(compare, ...swipe(10, 4))).toEqual(Array(4).fill(true))
  await expect(split).toHaveText("0.60")
  const divider = compare.getByRole("slider")
  await divider.focus()
  expect(await fire(divider, notch(-100))).toEqual([true])
  await expect(split).toHaveText("0.55")
  await page.keyboard.press("End")
  await expect(split).toHaveText("1.00")
  expect(await fire(compare, ...swipe(10, 1))).toEqual([false])
  expect(await fire(divider, notch(100))).toEqual([false])
})

test("swipe deck: a sideways swipe throws the top card; the rest of that swipe is spent; up and down stay the page's", async ({ page }) => {
  const deck = page.locator("[data-lp-swipe-deck] [role=group]")
  expect(await fire(deck, notch(100))).toEqual([false])
  expect(await fire(deck, { dy: 8 })).toEqual([false])
  await deck.focus()
  expect(await fire(deck, { dy: 8 })).toEqual([false])
  // A short swipe springs back.
  expect(await fire(deck, ...swipe(-10, 3))).toEqual([true, true, true])
  await page.waitForTimeout(250)
  await expect(page.getByTestId("swiped")).toHaveText("")
  // Fingers to the right (natural scrolling: negative deltaX) past a third of the card: it goes right.
  // The momentum tail that follows is swallowed and leaves the next card alone.
  expect(await fire(deck, ...swipe(-10, 40))).toEqual(Array(40).fill(true))
  await expect(page.getByTestId("swiped")).toHaveText("Alpha:right")
  await page.waitForTimeout(500)
  await expect(page.getByTestId("swiped")).toHaveText("Alpha:right")
  expect(await fire(deck, ...swipe(10, 40))).toEqual(Array(40).fill(true))
  await expect(page.getByTestId("swiped")).toHaveText("Alpha:right,Beta:left")
})

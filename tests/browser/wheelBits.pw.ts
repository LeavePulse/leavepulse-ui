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
  // Not zero for certain: Playwright scrolls on its own to reach a knob still gliding.
  const at = await page.evaluate(() => scrollY)
  await page.mouse.wheel(0, -100)
  await expect(value).toHaveText(String(now - 5))
  expect(await page.evaluate(() => scrollY)).toBe(at)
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

test("video player: a sideways swipe scrubs the seek bar; a notch nudges as ←/→, on hover too; the ends are the page's", async ({ page }) => {
  const seek = page.getByTestId("video").getByRole("slider", { name: "Seek" })
  const now = async () => Number(await seek.getAttribute("aria-valuenow"))
  await expect(seek).toHaveAttribute("aria-valuemax", "6")
  // The bar is pointed at on purpose: a notch steps it on hover too, and one back returns it.
  expect(await fire(seek, notch(100))).toEqual([true])
  await expect.poll(now).toBeCloseTo(1, 1)
  expect(await fire(seek, notch(-100))).toEqual([true])
  await expect.poll(now).toBe(0)
  // An up/down touchpad swipe stays the page's until the bar has focus.
  expect(await fire(seek, { dy: 8 })).toEqual([false])
  await expect(seek).toHaveAttribute("aria-valuenow", "0")
  // At the start, backward is the page's.
  expect(await fire(seek, ...swipe(-10, 1))).toEqual([false])
  // The bar's width is the whole six seconds: about a quarter of it is a second and a half.
  const width = (await seek.boundingBox())!.width
  expect(await fire(seek, ...swipe(width / 40, 10))).toEqual(Array(10).fill(true))
  await expect.poll(now).toBeCloseTo(1.5, 0)
  await page.waitForTimeout(250)
  await seek.focus()
  const before = await now()
  // A six-second clip nudges a second, as the arrows do.
  expect(await fire(seek, notch(100))).toEqual([true])
  await expect.poll(now).toBeCloseTo(before + 1, 1)
  await page.keyboard.press("End")
  await expect(seek).toHaveAttribute("aria-valuenow", "6")
  expect(await fire(seek, notch(100))).toEqual([false])
  expect(await fire(seek, ...swipe(10, 1))).toEqual([false])
  expect(await fire(seek, notch(-100))).toEqual([true])
  await expect(seek).toHaveAttribute("aria-valuenow", "5")
})

test("colour picker: sideways moves saturation, hue and opacity on hover; a focused notch steps as the arrows do", async ({ page }) => {
  await page.getByTestId("color").getByRole("button", { name: "Colour" }).click()
  const field = page.getByRole("slider", { name: "Saturation and brightness" })
  const hue = page.getByRole("slider", { name: "Hue" })
  const alpha = page.getByRole("slider", { name: "Opacity" })
  const value = page.getByTestId("color-value")
  const brightness = async () => Number((await field.getAttribute("aria-valuetext"))!.match(/brightness (\d+)/)![1])
  // Full saturation: rightward has nowhere to go; a plain wheel is the page's.
  expect(await fire(field, ...swipe(10, 1))).toEqual([false])
  expect(await fire(field, notch(100), { dy: 8 })).toEqual([false, false])
  await expect(value).toHaveText("hsl(0, 100%, 25.1%)")
  // A quarter of the width is a quarter of the saturation.
  const width = (await field.boundingBox())!.width
  expect(await fire(field, ...swipe(-width / 20, 5))).toEqual(Array(5).fill(true))
  await expect(field).toHaveAttribute("aria-valuenow", "75")
  // Focused: a notch down darkens a point, as ↓ does; an up/down swipe moves the brightness with the fingers.
  await field.focus()
  const v = await brightness()
  expect(await fire(field, notch(100))).toEqual([true])
  expect(await brightness()).toBe(v - 1)
  const height = (await field.boundingBox())!.height
  expect(await fire(field, { dy: -height / 10 })).toEqual([true])
  expect(await brightness()).toBe(v + 9)

  // Hue starts at 0: back is the page's, forward a degree a notch.
  expect(await fire(hue, ...swipe(-10, 1))).toEqual([false])
  await hue.focus()
  expect(await fire(hue, notch(-100))).toEqual([false])
  expect(await fire(hue, notch(100))).toEqual([true])
  await expect(hue).toHaveAttribute("aria-valuenow", "1")
  await hue.blur()
  expect(await fire(hue, ...swipe((await hue.boundingBox())!.width / 36, 1))).toEqual([true])
  await expect(hue).toHaveAttribute("aria-valuenow", "11")

  // Opaque: more is the page's; a notch back is one percent.
  expect(await fire(alpha, ...swipe(10, 1))).toEqual([false])
  await alpha.focus()
  expect(await fire(alpha, notch(100))).toEqual([false])
  expect(await fire(alpha, notch(-100))).toEqual([true])
  await expect(alpha).toHaveAttribute("aria-valuenow", "99")
})

test("chart range selector: a sideways swipe pans the window, width kept; a focused edge's notch moves that edge; the plot's wheel stays its own", async ({ page }) => {
  const chart = page.getByTestId("chart")
  const start = chart.getByRole("slider", { name: "Start of the range" })
  const end = chart.getByRole("slider", { name: "End of the range" })
  const overview = start.locator("..")
  const range = page.getByTestId("chart-range")
  const read = async () => (await range.textContent())!.split("-").map(Number)
  await expect(range).toHaveText("50-99")
  expect(await fire(overview, notch(100), { dy: 8 })).toEqual([false, false])
  // 199 points over the overview's width: a tenth of the width is about twenty points, width kept.
  const width = (await overview.boundingBox())!.width
  expect(await fire(overview, ...swipe(width / 50, 5))).toEqual(Array(5).fill(true))
  await expect.poll(async () => (await read())[0]).toBeGreaterThanOrEqual(68)
  let [from, to] = await read()
  expect(from).toBeLessThanOrEqual(72)
  expect(to - from).toBe(49)
  // Leftward far past the start: it stops at 0 and the rest is the page's.
  const left = await fire(overview, ...swipe(-20, 60))
  expect(left[0]).toBe(true)
  expect(left.at(-1)).toBe(false)
  await expect(range).toHaveText("0-49")
  await page.waitForTimeout(200)
  // A focused edge: a notch moves it a point, as an arrow does.
  await end.focus()
  expect(await fire(end, notch(100))).toEqual([true])
  await expect(range).toHaveText("0-50")
  await start.focus()
  expect(await fire(start, notch(-100))).toEqual([false])
  expect(await fire(start, notch(100))).toEqual([true])
  await expect(range).toHaveText("1-50")
  // The plot takes only Ctrl + wheel: a plain one there is the page's, and the overview never sees the plot's.
  const plot = chart.locator("svg").first()
  expect(await fire(plot, notch(100), ...swipe(10, 1))).toEqual([false, false])
  ;[from, to] = await read()
  expect([from, to]).toEqual([1, 50])
})

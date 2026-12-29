import type { Page } from "@playwright/test"
import { expect, test } from "./fixtures"

/*
 * How a slider's knob grows and travels, watched frame by frame by the page
 * itself: a thing that moves in one frame is a jump, whatever its end is.
 */
test.beforeEach(async ({ page }) => page.goto("/tests/browser/?scenario=slider-feel"))

interface Frame {
  t: number
  size: number
  x: number
  y: number
  fill: number
}
async function watch(page: Page, id: string, act: () => Promise<unknown>, ms = 700): Promise<Frame[]> {
  await page.evaluate((id) => {
    const root = document.querySelector(`[data-testid=${id}]`)!
    const knobs = root.querySelectorAll("[data-part=thumb]")
    const knob = knobs[knobs.length - 1]!
    const fill = root.querySelector("[data-part=fill]")!
    const frames: unknown[] = []
    Object.assign(window, { frames, watching: true })
    const look = () => {
      const k = knob.getBoundingClientRect()
      const f = fill.getBoundingClientRect()
      frames.push({ t: performance.now(), size: k.width, x: k.left + k.width / 2, y: k.top + k.height / 2, fill: Math.max(f.width, f.height) })
      if ((window as unknown as { watching: boolean }).watching) requestAnimationFrame(look)
    }
    look()
  }, id)
  await act()
  await page.waitForTimeout(ms)
  return page.evaluate(() => {
    Object.assign(window, { watching: false })
    return (window as unknown as { frames: Frame[] }).frames
  })
}
/** The stages seen on the way, and the share of the way the first of them took. */
function way(values: number[]) {
  const from = values[0]!
  const to = values.at(-1)!
  const seen = [...new Set(values.map((v) => Math.round(((v - from) / (to - from || 1)) * 100)))].filter((v) => v > 0 && v < 100)
  return { from, to, stages: seen.length, first: seen[0] ?? 100 }
}

for (const id of ["rail", "seek"]) {
  test(`${id}: the knob grows under the pointer over several frames, is largest in the hand and shrinks back after a drag let go outside @timing`, async ({ page }) => {
    const root = page.getByTestId(id)
    const box = (await root.boundingBox())!
    const y = box.y + box.height / 2
    const hovered = way((await watch(page, id, () => page.mouse.move(box.x + box.width * 0.6, y))).map((f) => f.size))
    expect(hovered.to).toBeGreaterThan(hovered.from + 1)
    expect(hovered.stages).toBeGreaterThan(2)
    expect(hovered.first).toBeLessThan(55)

    // Taken hold of on the track, away from the knob: the knob answers all the same.
    const held = way((await watch(page, id, () => page.mouse.down())).map((f) => f.size))
    expect(held.to).toBeGreaterThan(held.from + 1)
    await page.mouse.move(box.x + box.width * 0.5, y + 200, { steps: 4 })
    await page.waitForTimeout(400)
    const outside = way((await watch(page, id, async () => {
      await page.mouse.up()
      // WebKit leaves the hover of a captured pointer until it moves again.
      await page.mouse.move(box.x + box.width * 0.5, y + 204)
    })).map((f) => f.size))
    expect(outside.from).toBeCloseTo(held.to, 0)
    expect(outside.to).toBeCloseTo(hovered.from, 0)
    expect(outside.stages).toBeGreaterThan(2)
  })
}

for (const id of ["rail", "seek", "field", "range", "rtl", "up"]) {
  test(`${id}: a value set by code carries the knob and the fill over, and both end where they belong @timing`, async ({ page }) => {
    const frames = await watch(page, id, () => page.getByTestId("far").evaluate((el: HTMLElement) => el.click()))
    const along = way(frames.map((f) => (id === "up" ? f.y : f.x)))
    // Read from the right, more is further left.
    expect(Math.sign(along.to - along.from)).toBe(id === "rtl" || id === "up" ? -1 : 1)
    const fill = way(frames.map((f) => f.fill))
    expect(Math.abs(along.to - along.from)).toBeGreaterThan(30)
    for (const it of [along, fill]) {
      expect(it.stages).toBeGreaterThan(2)
      expect(it.first).toBeLessThan(55)
    }
    // The knob and the end of the fill go together, not one after the other.
    if (id === "rail" || id === "rtl") {
      const apart = frames.map((f) => Math.abs(Math.abs(f.x - along.from) - (f.fill - fill.from)))
      expect(Math.max(...apart)).toBeLessThan(16)
    }
    // At rest what is drawn is the value itself.
    await expect(page.getByTestId(id).locator("[data-part=thumb]").last()).not.toHaveAttribute("style", /translate/)
  })
}

test("a drag keeps the knob right under the pointer", async ({ page }) => {
  const box = (await page.getByTestId("rail").boundingBox())!
  const y = box.y + box.height / 2
  await page.mouse.move(box.x + box.width * 0.2, y)
  await page.mouse.down()
  // As a hand starts: the first small step is where the knob is taken hold of.
  await page.mouse.move(box.x + box.width * 0.2 + 2, y)
  for (const part of [0.5, 0.8, 0.4]) {
    await page.mouse.move(box.x + box.width * part, y)
    const x = await page.getByTestId("rail").locator("[data-part=thumb]").evaluate(async (el) => {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      const k = el.getBoundingClientRect()
      return k.left + k.width / 2
    })
    expect(Math.abs(x - (box.x + box.width * part))).toBeLessThan(9)
  }
  await page.mouse.up()
})

test("the waveform colours over to a place set by code @timing", async ({ page }) => {
  await page.getByTestId("wave").locator("rect").first().waitFor()
  const counts = await page.evaluate(async () => {
    const lit = () => [...document.querySelectorAll("[data-testid=wave] rect")].filter((r) => r.getAttribute("fill") !== "currentColor").length
    const out = [lit()]
    document.querySelector<HTMLElement>("[data-testid=far]")!.click()
    for (let i = 0; i < 40; i++) {
      await new Promise(requestAnimationFrame)
      out.push(lit())
    }
    return out
  })
  expect(new Set(counts).size).toBeGreaterThan(5)
  expect(counts.at(-1)).toBeGreaterThan(counts[0]!)
})

test("the back-to-top button rises into place and sinks back @timing", async ({ page }) => {
  await page.evaluate(() => {
    const seen: number[] = []
    Object.assign(window, { seen })
    const look = () => {
      const el = document.querySelector('[aria-label="Back to top"]')
      if (el) seen.push(Number(getComputedStyle(el).opacity))
      requestAnimationFrame(look)
    }
    look()
  })
  await page.mouse.move(400, 500)
  await page.mouse.wheel(0, 1800)
  const button = page.getByRole("button", { name: "Back to top" })
  await expect(button).toHaveCSS("opacity", "1")
  const stages = () => page.evaluate(() => new Set((window as unknown as { seen: number[] }).seen.filter((o) => o > 0.02 && o < 0.98)).size)
  const rising = await stages()
  expect(rising).toBeGreaterThan(1)
  await button.click()
  await expect(button).toHaveCount(0)
  expect(await stages()).toBeGreaterThan(rising + 1)
})

test("the focus ring is the keyboard's: a press by the mouse shows none, the next key does", async ({ page }) => {
  const knob = page.getByTestId("rail").locator("[data-part=thumb]")
  const ring = () => knob.evaluate((el) => /\b2px\b/.test(getComputedStyle(el).boxShadow.replace(/rgba?\([^)]*\)|oklch\([^)]*\)|color\([^)]*\)/g, "").split(",").filter((part) => /0px 0px 0px [1-9]/.test(part)).join()))
  const box = (await page.getByTestId("rail").boundingBox())!
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height / 2)
  await expect(knob).toBeFocused()
  expect(await ring()).toBe(false)
  await page.keyboard.press("ArrowRight")
  await expect.poll(ring).toBe(true)
})

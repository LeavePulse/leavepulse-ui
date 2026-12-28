import { expect, test } from "./fixtures"
import type { Page } from "@playwright/test"

test.beforeEach(async ({ page }) => page.goto("/tests/browser/?scenario=slider-bits"))

const box = async (page: Page, selector: string) => (await page.locator(selector).first().boundingBox())!

test("value pill: hidden at rest, rises on focus, trails the knob and leans into a drag", async ({ page }) => {
  const root = page.getByTestId("pill")
  const pill = root.locator("[data-part=pill]")
  await expect(pill).toHaveCSS("opacity", "0")
  await page.getByRole("slider", { name: "Pill" }).focus()
  await page.keyboard.press("ArrowRight") // a key press makes focus visible
  await expect(pill).toHaveCSS("opacity", "1")
  await expect(pill).toHaveText("21")

  const knob = await box(page, '[data-testid=pill] [role=slider]')
  const track = (await root.boundingBox())!
  await page.mouse.move(knob.x + knob.width / 2, knob.y + knob.height / 2)
  await page.mouse.down()
  // A quick move right: the pill trails behind the knob and leans into it. The
  // lean grows from nothing and dies away again, so the whole motion is watched
  // rather than one moment of it, which could be its first frame.
  await root.evaluate((el) => {
    const mid = (n: Element) => n.getBoundingClientRect().left + n.getBoundingClientRect().width / 2
    const knob = el.querySelector("[role=slider]")!
    const a = el.querySelector("[data-part=pill]")!.parentElement as HTMLElement
    const most = { gap: 0, lean: 0 }
    Object.assign(window, { most })
    const frame = () => {
      most.gap = Math.max(most.gap, mid(knob) - mid(a))
      most.lean = Math.max(most.lean, parseFloat(a.style.rotate) || 0)
      requestAnimationFrame(frame)
    }
    frame()
  })
  await page.mouse.move(knob.x + track.width * 0.6, knob.y + knob.height / 2, { steps: 2 })
  const most = () => page.evaluate(() => (window as unknown as { most: { gap: number; lean: number } }).most)
  await expect.poll(async () => (await most()).lean).toBeGreaterThan(0.5)
  const { gap, lean } = await most()
  expect(gap).toBeGreaterThan(4)
  expect(lean).toBeLessThanOrEqual(7)
  await page.mouse.up()
  // It catches up and stands straight.
  const anchor = pill.locator("..")
  await expect
    .poll(async () => {
      const p = await pill.evaluate((el) => el.getBoundingClientRect().left + el.getBoundingClientRect().width / 2)
      const k = await root.locator("[role=slider]").evaluate((el) => el.getBoundingClientRect().left + el.getBoundingClientRect().width / 2)
      return Math.abs(p - k) < 1.5
    })
    .toBe(true)
  await expect.poll(() => anchor.evaluate((el) => Math.abs(parseFloat((el as HTMLElement).style.rotate)))).toBeLessThan(0.2)
})

test("rubber: pulling past the end stretches the track with diminishing returns, then it springs back", async ({ page }) => {
  const root = page.getByTestId("rubber")
  const rail = root.locator("[data-part=fill], span").first()
  const r = (await root.boundingBox())!
  const knob = await box(page, '[data-testid=rubber] [role=slider]')
  const width = async () => (await root.locator(":scope > span").first().boundingBox())!.width
  const rest = await width()
  await page.mouse.move(knob.x + knob.width / 2, knob.y + knob.height / 2)
  await page.mouse.down()
  await page.mouse.move(r.x + r.width + 40, r.y + r.height / 2, { steps: 4 })
  const at40 = (await width()) - rest
  await page.mouse.move(r.x + r.width + 200, r.y + r.height / 2, { steps: 4 })
  const at200 = (await width()) - rest
  expect(at40).toBeGreaterThan(5)
  expect(at200).toBeGreaterThan(at40)
  expect(at200).toBeLessThan(28) // never more than the cap
  expect(at200 / 200).toBeLessThan(at40 / 40) // diminishing
  await expect(page.getByRole("slider", { name: "Rubber" })).toHaveAttribute("aria-valuenow", "100")
  await page.mouse.up()
  await expect.poll(async () => Math.abs((await width()) - rest)).toBeLessThan(0.5)
  void rail
})

test("wake: thumbless bars; the swept ones rise (≤2.6×) and sink back; keys still move it", async ({ page }) => {
  const root = page.getByTestId("wake")
  const bars = root.locator("[data-part=bar]")
  await expect(bars).toHaveCount(36)
  const first = (await bars.first().boundingBox())!
  const second = (await bars.nth(1).boundingBox())!
  expect(Math.round(first.width)).toBe(3)
  expect(Math.round(second.x - first.x - first.width)).toBe(4)
  const rest = first.height

  const r = (await root.boundingBox())!
  await page.mouse.move(r.x + 2, r.y + r.height / 2)
  await page.mouse.down()
  await page.mouse.move(r.x + r.width * 0.7, r.y + r.height / 2, { steps: 8 })
  const heights = await bars.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))
  await page.mouse.up()
  const tallest = Math.max(...heights)
  expect(tallest).toBeGreaterThan(rest * 1.15)
  expect(tallest).toBeLessThanOrEqual(rest * 2.6 + 0.5)
  // The tallest is near the hand (about 70% along), not at the start.
  expect(heights.indexOf(tallest)).toBeGreaterThan(15)
  expect(heights[1]!).toBeLessThan(tallest)
  await expect.poll(async () => Math.max(...(await bars.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))))).toBeLessThan(rest + 0.5)

  const slider = page.getByRole("slider", { name: "Wake" })
  const before = Number(await page.getByTestId("wake-value").textContent())
  await slider.focus()
  await page.keyboard.press("ArrowRight")
  await expect(page.getByTestId("wake-value")).toHaveText(String(before + 1))
  await page.keyboard.press("End")
  await expect(page.getByTestId("wake-value")).toHaveText("100")
  await expect(bars.last()).toHaveAttribute("data-lit")
})

test("field: the thumb line fades while it would run under the reading or the label, and comes back once clear", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" }) // no glide: the line is where the value says at once
  const root = page.getByTestId("field")
  const slider = page.getByRole("slider", { name: "Bend" })
  await expect(slider).not.toHaveAttribute("data-hidden")
  await expect(slider).toHaveCSS("opacity", "1")
  await slider.focus()
  await page.keyboard.press("Home")
  const seen = { hidden: 0, shown: 0 }
  for (let i = 0; i <= 100; i++) {
    const { touches, hidden } = await root.evaluate((el) => {
      const t = el.querySelector("[role=slider]")!.getBoundingClientRect()
      const words = [...el.querySelectorAll("[data-part=label],[data-part=reading]")].map((s) => s.getBoundingClientRect())
      return {
        touches: words.some((w) => t.right >= w.left - 1 && t.left <= w.right + 1),
        hidden: el.querySelector("[role=slider]")!.hasAttribute("data-hidden"),
      }
    })
    // Never visible over a word; hidden only near one.
    if (touches) expect(hidden, `value ${i / 100}`).toBe(true)
    seen[hidden ? "hidden" : "shown"]++
    await page.keyboard.press("ArrowRight")
  }
  expect(seen.hidden).toBeGreaterThan(3)
  expect(seen.shown).toBeGreaterThan(50)
  // Just past the start it runs under the name and fades; further on it is back.
  await page.keyboard.press("Home")
  for (let i = 0; i < 8; i++) await page.keyboard.press("ArrowRight")
  await expect(slider).toHaveAttribute("data-hidden")
  await expect(slider).toHaveCSS("opacity", "0")
  await page.keyboard.press("PageUp")
  await page.keyboard.press("PageUp")
  await page.keyboard.press("PageUp")
  await expect(slider).not.toHaveAttribute("data-hidden")
  await expect(slider).toHaveCSS("opacity", "1")
  await expect(slider).toHaveClass(/transition-\[[^\]]*opacity/)
})

test("range slider: pills over both ends while focused, rubber stretch, arrows still move a thumb", async ({ page }) => {
  const root = page.getByTestId("range")
  const pills = root.locator("[data-part=pill]")
  await expect(pills).toHaveCount(2)
  await expect(pills.first()).toHaveCSS("opacity", "0")
  const low = page.getByRole("slider", { name: "Low" })
  await low.focus()
  await page.keyboard.press("ArrowLeft")
  await expect(pills.first()).toHaveCSS("opacity", "1")
  await expect(pills.first()).toHaveText("19")
  await expect(pills.last()).toHaveText("80")
})

test("island: one spring morph overshoots once and settles on the view's size; white tone; the corner never passes its ends", async ({ page }) => {
  const island = page.getByTestId("island")
  await expect(island).toHaveAttribute("data-tone", "black")
  expect(Math.round((await island.boundingBox())!.width)).toBe(120)
  const samples: { w: number; r: number }[] = []
  await page.getByRole("button", { name: "Card" }).click()
  for (let i = 0; i < 40; i++) {
    samples.push(
      await island.evaluate((el) => ({ w: (el as HTMLElement).offsetWidth, r: parseFloat((el as HTMLElement).style.borderRadius) })),
    )
    await page.waitForTimeout(16)
  }
  await expect.poll(async () => (await island.evaluate((el) => (el as HTMLElement).offsetWidth))).toBe(256)
  const peak = Math.max(...samples.map((s) => s.w))
  expect(peak).toBeGreaterThan(260) // overshoot, bounce 40
  expect(peak).toBeLessThan(256 + (256 - 120) * 0.35)
  for (const s of samples) {
    expect(s.r).toBeGreaterThanOrEqual(17 - 0.01)
    expect(s.r).toBeLessThanOrEqual(28 + 0.01)
  }
  await expect(island.getByRole("status")).toHaveText("Card view")
  await page.getByRole("button", { name: "Tone" }).click()
  await expect(island).toHaveAttribute("data-tone", "white")
  await expect(island).toHaveCSS("background-color", "rgb(255, 255, 255)")
  await page.getByRole("button", { name: "Bare" }).click()
  await expect.poll(async () => (await island.evaluate((el) => (el as HTMLElement).offsetWidth))).toBe(120)
})

test("island: under reduced motion it lands at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  const island = page.getByTestId("island")
  await page.getByRole("button", { name: "Card" }).click()
  await page.waitForTimeout(50)
  expect(await island.evaluate((el) => (el as HTMLElement).offsetWidth)).toBe(256)
})

test("seek: goes anywhere under the pointer, steps by keys, names the part, and tells the hand", async ({ page }) => {
  const seek = page.getByRole("slider", { name: "Place" })
  const box = (await seek.boundingBox())!
  await page.mouse.move(box.x + box.width * 0.75, box.y + box.height / 2)
  await expect(seek.locator("[data-part=hint]")).toHaveText("90 Middle")
  await page.mouse.down()
  await page.mouse.up()
  await expect(seek).toHaveAttribute("aria-valuenow", "90")
  await expect(page.getByTestId("told")).toHaveText("[90 ]")
  await seek.press("ArrowRight")
  await expect(seek).toHaveAttribute("aria-valuenow", "95")
  await seek.press("PageDown")
  await expect(seek).toHaveAttribute("aria-valuenow", "65")
  await expect(seek.locator("[data-part=buffered]")).toHaveCount(2)
  await expect(seek.locator("[data-part=mark]")).toHaveCount(1)
})

test("seek: a jump from outside springs over while the value is there at once; a second one takes over on the way", async ({ page }) => {
  await expect(page.getByTestId("seek")).toBeVisible()
  const seen = await page.evaluate(async () => {
    const el = document.querySelector("[data-testid=seek]")!
    const fill = el.querySelector<HTMLElement>("[data-part=fill]")!
    const jump = [...document.querySelectorAll("button")].find((one) => one.textContent === "Jump")!
    const out: { drawn: number; told: number }[] = []
    const frames = async (count: number) => {
      for (let i = 0; i < count; i++) {
        await new Promise(requestAnimationFrame)
        out.push({ drawn: Number.parseFloat(fill.style.width), told: Number(el.getAttribute("aria-valuenow")) })
      }
    }
    jump.click()
    await frames(6)
    el.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true, cancelable: true }))
    await frames(60)
    return out
  })
  expect(seen[1]!.told).toBe(110)
  expect(seen[1]!.drawn).toBeLessThan(60)
  // No frame moves by more than a fraction of the way.
  for (let i = 1; i < seen.length; i++) expect(Math.abs(seen[i]!.drawn - seen[i - 1]!.drawn)).toBeLessThan(35)
  expect(seen.at(-1)).toEqual({ drawn: 0, told: 0 })
})

test("seek: under reduced motion a jump is simply there", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.getByRole("button", { name: "Jump" }).click()
  const width = await page.getByTestId("seek").locator("[data-part=fill]").evaluate(async (el) => {
    await new Promise(requestAnimationFrame)
    return Number.parseFloat((el as HTMLElement).style.width)
  })
  expect(width).toBeGreaterThan(91)
})

test("seek: with commitOnRelease the value waits for the release", async ({ page }) => {
  const held = page.getByRole("slider", { name: "Held" })
  const box = (await held.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 4, box.y + box.height / 2, { steps: 4 })
  await expect(held).toHaveAttribute("aria-valuenow", "30")
  await expect(page.getByTestId("held-value")).toHaveText("60")
  await page.mouse.up()
  await expect(page.getByTestId("held-value")).toHaveText("30")
})

test("a vertical rail has more at the top, by pointer and by keys", async ({ page }) => {
  const root = page.getByTestId("up")
  const thumb = page.getByRole("slider", { name: "Up" })
  await expect(thumb).toHaveAttribute("aria-orientation", "vertical")
  await root.scrollIntoViewIfNeeded()
  const box = (await root.boundingBox())!
  expect(box.height).toBeGreaterThan(box.width)
  await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.1)
  expect(Number(await thumb.getAttribute("aria-valuenow"))).toBeGreaterThan(85)
  await thumb.press("ArrowDown")
  await thumb.press("Home")
  await expect(thumb).toHaveAttribute("aria-valuenow", "0")
})

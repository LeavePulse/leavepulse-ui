import { expect, test } from "./fixtures"
import type { Locator } from "@playwright/test"

type Box = { l: number; r: number }
type Sample = Box & { t: number }

/**
 * Records the jelly pill's horizontal box every frame while the move runs and
 * settles. `click` (a selector inside `root`) is clicked in the page, in the
 * same call, so nothing is lost between starting the recorder and acting;
 * without it the keys already pressed drive the move.
 */
async function sampleMove(root: Locator, click?: string, act?: () => Promise<void>): Promise<Sample[]> {
  const run = root.evaluate(
    (el, sel) =>
      new Promise<Sample[]>((resolve) => {
        const out: Sample[] = []
        const t0 = performance.now()
        const tick = () => {
          const pill = el.querySelector("[data-lp-jelly-pill]")
          if (pill) {
            const r = pill.getBoundingClientRect()
            out.push({ t: performance.now() - t0, l: r.left, r: r.right })
          }
          if (performance.now() - t0 < 1400) requestAnimationFrame(tick)
          else resolve(out)
        }
        requestAnimationFrame(tick)
        if (sel) (el.querySelector(sel) as HTMLElement).click()
      }),
    click,
  )
  await act?.()
  return run
}

async function boxOf(el: Locator): Promise<Box> {
  const b = (await el.boundingBox())!
  return { l: b.x, r: b.x + b.width }
}

/** Mid-move the pill covers both the old and the new item; it ends on the new one. */
function expectJelly(samples: Sample[], from: Box, to: Box) {
  const lo = Math.min(from.l, to.l)
  const hi = Math.max(from.r, to.r)
  const spans = samples.some((s) => s.l <= lo + 4 && s.r >= hi - 4)
  expect(spans, "the pill stretches over both items").toBe(true)
  const last = samples[samples.length - 1]!
  expect(Math.abs(last.l - to.l)).toBeLessThan(1.5)
  expect(Math.abs(last.r - to.r)).toBeLessThan(1.5)
  // It lands with a wobble: the front edge runs past the new item and comes back.
  const forward = to.l > from.l
  const overshoot = forward ? Math.max(...samples.map((s) => s.r)) - to.r : to.l - Math.min(...samples.map((s) => s.l))
  expect(overshoot, "the front edge overshoots").toBeGreaterThan(1)
}

test.beforeEach(async ({ page }) => {
  await page.goto("/tests/browser/?scenario=jelly-pill")
})

test("segmented: the jelly pill stretches over the old and new segment, then lands on the new one", async ({ page }) => {
  const seg = page.locator('[data-test="seg"]')
  const from = await boxOf(seg.getByText("Alpha").locator(".."))
  const to = await boxOf(seg.getByText("Charlie").locator(".."))
  const samples = await sampleMove(seg, '[data-pill-key="c"]')
  expectJelly(samples, from, to)
  await expect(seg.locator('[data-state="on"]')).toHaveText("Charlie")
})

test("segmented: the arrows and Enter move it the same way, and only one pill is drawn", async ({ page }) => {
  const seg = page.locator('[data-test="seg"]')
  await expect(seg.locator("[data-part=pill]")).toHaveCount(1)
  const from = await boxOf(seg.getByText("Alpha").locator(".."))
  const to = await boxOf(seg.getByText("Bravo").locator(".."))
  await seg.getByText("Alpha").locator("..").focus()
  await page.keyboard.press("ArrowRight")
  const samples = await sampleMove(seg, undefined, () => page.keyboard.press("Enter"))
  expectJelly(samples, from, to)
  await expect(seg.locator('[data-state="on"]')).toHaveText("Bravo")
  await expect(seg.locator("[data-part=pill]")).toHaveCount(1)
})

test("segmented: right to left the front edge is the left one", async ({ page }) => {
  // reka stamps dir="ltr" on the bar unless told otherwise; flip the page and the bar.
  await page.evaluate(() => (document.documentElement.dir = "rtl"))
  const seg = page.locator('[data-test="seg"]')
  await seg.evaluate((el) => el.setAttribute("dir", "rtl"))
  // A move first, so the pill is measured in the flipped bar.
  await seg.getByText("Bravo").click()
  await page.waitForTimeout(900)
  const from = await boxOf(seg.getByText("Bravo").locator(".."))
  const to = await boxOf(seg.getByText("Delta").locator(".."))
  expect(to.l).toBeLessThan(from.l)
  const samples = await sampleMove(seg, '[data-pill-key="d"]')
  expectJelly(samples, from, to)
})

test("segmented: under reduced motion the pill lands at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  const seg = page.locator('[data-test="seg"]')
  const from = await boxOf(seg.getByText("Alpha").locator(".."))
  const to = await boxOf(seg.getByText("Delta").locator(".."))
  const samples = await sampleMove(seg, '[data-pill-key="d"]')
  const at = (s: Sample, b: Box) => Math.abs(s.l - b.l) < 1.5 && Math.abs(s.r - b.r) < 1.5
  expect(samples.every((s) => at(s, from) || at(s, to))).toBe(true)
  expect(at(samples[samples.length - 1]!, to)).toBe(true)
})

test("the soft look makes the pill jelly; without it the pill slides", async ({ page }) => {
  await expect(page.locator('[data-test="soft-seg"] [data-lp-jelly-pill]')).toHaveCount(1)
  await expect(page.locator('[data-test="plain-seg"] [data-lp-jelly-pill]')).toHaveCount(0)
  await expect(page.locator('[data-test="plain-seg"] [data-part=pill]')).toHaveCount(1)
})

test("tabs: the marker stretches over both tabs and lands on the new one", async ({ page }) => {
  const tabs = page.locator('[data-test="tabs"]')
  const from = await boxOf(tabs.getByRole("tab", { name: "Alpha" }))
  const to = await boxOf(tabs.getByRole("tab", { name: "Delta" }))
  const samples = await sampleMove(tabs, '[data-pill-key="d"]')
  expectJelly(samples, from, to)
  await expect(tabs.getByRole("tab", { name: "Delta" })).toHaveAttribute("data-state", "active")
})

test("tabs: arrow keys move the jelly marker with the selection", async ({ page }) => {
  const tabs = page.locator('[data-test="tabs"]')
  await tabs.getByRole("tab", { name: "Alpha" }).focus()
  await page.keyboard.press("ArrowRight")
  await expect(tabs.getByRole("tab", { name: "Bravo" })).toHaveAttribute("data-state", "active")
  await page.waitForTimeout(900)
  const pill = await boxOf(tabs.locator("[data-lp-jelly-pill]"))
  const to = await boxOf(tabs.getByRole("tab", { name: "Bravo" }))
  expect(Math.abs(pill.l - to.l)).toBeLessThan(1.5)
  expect(Math.abs(pill.r - to.r)).toBeLessThan(1.5)
})

test("bottom nav: the picked page opens its label and the tile follows it there", async ({ page }) => {
  const nav = page.locator('[data-test="nav"]')
  const label = (name: string) => nav.locator("[data-part=item]").filter({ hasText: name }).locator("[data-lp-tab-label]")
  const width = async (name: string) => (await label(name).boundingBox())?.width ?? 0
  expect(await width("Home")).toBeGreaterThan(10)
  expect(await width("Logs")).toBeLessThan(1)
  const from = await boxOf(nav.locator("[data-part=item]").filter({ hasText: "Home" }))
  const samples = await sampleMove(nav, '[data-pill-key="logs"]')
  const to = await boxOf(nav.locator("[data-part=item]").filter({ hasText: "Logs" }))
  // The items resized under the move; what matters is that it covered the
  // stretch between them and settled on the new page.
  expectJelly(samples, { l: from.l, r: from.l + 1 }, to)
  expect(await width("Logs")).toBeGreaterThan(10)
  expect(await width("Home")).toBeLessThan(1)
  await expect(nav.getByRole("button", { name: "Logs" })).toHaveAttribute("aria-current", "page")
})

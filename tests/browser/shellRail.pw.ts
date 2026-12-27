import type { Page } from "@playwright/test"
import { expect, test } from "./fixtures"

/* A phone held sideways: the bottom bar stands up as a rail on the left, and comes back upright. */
test.use({ hasTouch: true, viewport: { width: 844, height: 390 } })

const open = (page: Page, query: string) => page.goto(`/tests/browser/?scenario=shell-features&bottom&${query}`)
const nav = (page: Page) => page.locator("[data-lp-bottom-nav]")
const box = (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((el) => {
    const r = el.getBoundingClientRect()
    return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), width: Math.round(r.width) }
  })
/* Under reduced motion a transition still runs for 0.01 ms, which is no motion. */
const marginAnimations = (page: Page) =>
  page.evaluate(() => document.getAnimations().filter((a) => Number(a.effect!.getTiming().duration) > 1 && Object.keys((a.effect as KeyframeEffect).getKeyframes()[0] ?? {}).some((k) => k.startsWith("margin"))).length)

for (const scroll of ["document", "region"] as const) {
  test(`in landscape the bar is a rail on the left and the page has the rest (${scroll})`, async ({ page }) => {
    await open(page, scroll === "region" ? "region" : "")
    await expect(nav(page)).toHaveAttribute("data-orientation", "vertical")
    const rail = await box(page, "[data-lp-bottom-nav]")
    expect(rail.left).toBe(0)
    expect(rail.top).toBe(0)
    expect(rail.bottom).toBe(390)
    expect(rail.width).toBe(80)
    const main = await box(page, "main")
    expect(main.left).toBe(rail.right)
    expect(main.right).toBe(844)
    // The bar's height is the page's again: nothing of the shell lies over its foot.
    await expect.poll(() => page.locator("[data-test-foot]").evaluate((el) => Math.round(el.getBoundingClientRect().top))).toBe(390)
    await expect(page.getByRole("link", { name: "Alpha" }).or(page.getByRole("button", { name: "Alpha" })).first()).toHaveAttribute("aria-current", "page")
    // More is the last entry.
    const last = nav(page).locator("[data-part=item]").last()
    await expect(last).toHaveText("More")
  })
}

test("the rail keeps clear of the notch and the system's Back strip", async ({ page }) => {
  await open(page, "safe")
  await page.locator("html").evaluate((el) => el.style.setProperty("--lp-safe-left", "40px"))
  await expect.poll(async () => (await box(page, "[data-lp-bottom-nav] [data-part=item]")).left).toBe(40)
  await page.locator("html").evaluate((el) => el.style.setProperty("--lp-gesture-inset-left", "56px"))
  await expect.poll(async () => (await box(page, "[data-lp-bottom-nav] [data-part=item]")).left).toBe(56)
  expect((await box(page, "[data-lp-bottom-nav]")).width).toBe(80 + 56)
  expect((await box(page, "main")).left).toBe(136)
})

test("turned upright the bar returns along the bottom, sliding in", async ({ page }) => {
  await open(page, "")
  await expect(nav(page)).toHaveAttribute("data-orientation", "vertical")
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(nav(page)).toHaveAttribute("data-orientation", "horizontal")
  await expect.poll(() => marginAnimations(page)).toBeGreaterThanOrEqual(1)
  await expect.poll(() => marginAnimations(page)).toBe(0)
  const bar = await box(page, "[data-lp-bottom-nav]")
  expect(bar.bottom).toBe(844)
  expect(bar.width).toBe(390)
  expect((await box(page, "main")).left).toBe(0)
  await page.setViewportSize({ width: 844, height: 390 })
  await expect(nav(page)).toHaveAttribute("data-orientation", "vertical")
  await expect.poll(() => marginAnimations(page)).toBe(0)
  expect((await box(page, "main")).left).toBe(80)
})

test("under reduced motion the switch plays nothing", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await open(page, "")
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(nav(page)).toHaveAttribute("data-orientation", "horizontal")
  expect(await marginAnimations(page)).toBe(0)
})

test("the first render places the rail without playing it", async ({ page }) => {
  await open(page, "")
  await expect(nav(page)).toHaveAttribute("data-orientation", "vertical")
  expect(await marginAnimations(page)).toBe(0)
})

test("bottom-nav-landscape=bar keeps the bar", async ({ page }) => {
  await open(page, "landscape=bar")
  await expect(nav(page)).toHaveAttribute("data-orientation", "horizontal")
  expect((await box(page, "[data-lp-bottom-nav]")).bottom).toBe(390)
})

test("a bare page hides the rail and the page takes the whole width", async ({ page }) => {
  await open(page, "bare")
  await expect(nav(page)).toBeHidden()
  expect((await box(page, "main")).left).toBe(0)
})

test("a wide short window is not a phone: the rail of the full shell shows", async ({ page }) => {
  await page.setViewportSize({ width: 1300, height: 390 })
  await open(page, "")
  await expect(nav(page)).toBeHidden()
  expect((await box(page, "main")).left).toBeGreaterThan(100)
})

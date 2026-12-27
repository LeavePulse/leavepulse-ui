import type { Locator, Page } from "@playwright/test"
import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => page.goto("/tests/browser/?scenario=virtual-rows"))

const ROW = "[data-lp-virtual-row]"

async function frames(page: Page, count = 3) {
  for (let i = 0; i < count; i++) await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => done(null))))
}

/* Scroll up step by step: the row in the middle moves by exactly the scroll, never more, as rows above it are measured. */
async function scrollsWithoutJumps(page: Page, scroller: Locator, from: number, step: number, steps: number) {
  await scroller.evaluate((el, top) => el.scrollTo({ top, behavior: "instant" }), from)
  await frames(page, 4)
  for (let i = 0; i < steps; i++) {
    const [key, top] = await scroller.evaluate((el, row) => {
      const rows = [...el.querySelectorAll(row)]
      const middle = rows[Math.floor(rows.length / 2)]!
      return [middle.getAttribute("data-lp-virtual-row")!, middle.getBoundingClientRect().top] as const
    }, ROW)
    const moved = await scroller.evaluate((el, by) => {
      const from = el.scrollTop
      el.scrollTo({ top: from - by, behavior: "instant" })
      return from - el.scrollTop
    }, step)
    for (let f = 0; f < 2; f++) {
      await frames(page, 1)
      const now = await scroller.evaluate((el, key) => el.querySelector(`[data-lp-virtual-row="${key}"]`)!.getBoundingClientRect().top, key)
      expect(Math.round(now - top)).toBe(Math.round(moved))
    }
  }
}

test("a checklist of 1000 draws a window, measures it, and holds the view while rows above settle", async ({ page }) => {
  const steps = page.getByTestId("steps")
  await expect(steps.locator("[data-part=item]").first()).toBeVisible()
  expect(await steps.locator("[data-part=item]").count()).toBeLessThan(40)
  await expect(steps.locator("[data-part=item]").first()).toHaveAttribute("aria-setsize", "1000")
  await scrollsWithoutJumps(page, steps, 30000, 170, 25)
})

test("a checklist is one Tab stop whose arrows, Home and End reach every step", async ({ page }) => {
  const steps = page.getByTestId("steps")
  await steps.locator("[data-part=check]").first().focus()
  for (let i = 0; i < 20; i++) await page.keyboard.press("ArrowDown")
  await expect(page.locator(":focus")).toHaveAttribute("aria-label", "Step 21")
  await page.keyboard.press("End")
  const last = steps.locator('[data-step="step-999"]')
  await expect(page.locator(":focus")).toHaveAttribute("aria-label", "Step 1000")
  await expect(last).toBeInViewport()
  await expect(last).toHaveAttribute("aria-posinset", "1000")
  await page.keyboard.press("Space")
  await expect(page.locator(":focus")).toHaveAttribute("aria-checked", "true")
  await page.keyboard.press("Home")
  await expect(page.locator(":focus")).toHaveAttribute("aria-label", "Step 1")
  expect(await steps.locator('[data-part=check][tabindex="0"]').count()).toBe(1)
})

test("a data list of 1000 draws a window inside its scroll area without jumps", async ({ page }) => {
  const facts = page.getByTestId("facts")
  const viewport = facts.locator("[data-reka-scroll-area-viewport]")
  await expect(facts.locator("[data-part=row]").first()).toBeVisible()
  expect(await facts.locator("[data-part=row]").count()).toBeLessThan(40)
  await scrollsWithoutJumps(page, viewport, 30000, 150, 25)
})

test("LpTable windows its list layout in the parent scroller, and its table layout as before", async ({ page }) => {
  const list = page.getByTestId("list")
  expect(await list.locator(ROW).count()).toBeLessThan(30)
  await list.evaluate((el) => el.scrollTo({ top: 56 * 500, behavior: "instant" }))
  await expect(list.locator('[data-lp-virtual-row="srv-500"]')).toBeVisible()
  expect(await list.locator(ROW).count()).toBeLessThan(30)
  const table = page.getByTestId("table")
  expect(await table.locator("tbody tr[data-part=row]").count()).toBeLessThan(30)
  await expect(table.locator("table")).toHaveAttribute("aria-rowcount", "1001")
  await table.locator("[data-reka-scroll-area-viewport]").evaluate((el) => el.scrollTo({ top: 40 * 700, behavior: "instant" }))
  await expect(table.locator("tbody tr", { hasText: "srv-700" })).toBeVisible()
})

test("a list with no scroller of its own windows over the page", async ({ page }) => {
  const list = page.getByTestId("page")
  expect(await list.locator(ROW).count()).toBeLessThan(60)
  const top = await list.evaluate((el) => el.getBoundingClientRect().top + scrollY)
  await page.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), top + 41 * 600)
  await expect(list.locator('[data-lp-virtual-row="fact-600"]')).toBeInViewport()
  expect(await list.locator(ROW).count()).toBeLessThan(60)
})

/* `mouse.wheel` resolves before the steps are applied: a key pressed among them is followed by the rest of the wheel. */
async function wheelLanded(scroller: Locator, travel: number) {
  await expect.poll(() => scroller.evaluate((el) => el.scrollTop), { timeout: 10_000 }).toBeGreaterThan(5000)
  let last = -1
  await expect
    .poll(async () => {
      const now = await scroller.evaluate((el) => el.scrollTop)
      const still = now === last || now >= travel
      last = now
      return still
    }, { intervals: [250], timeout: 10_000 })
    .toBe(true)
}

test("the focused row stays drawn while the wheel takes it out of the window, and the keys go on from it", async ({ page }) => {
  const steps = page.getByTestId("steps")
  await steps.locator("[data-part=check]").first().focus()
  await page.keyboard.press("ArrowDown")
  await expect(page.locator(":focus")).toHaveAttribute("aria-label", "Step 2")
  await steps.hover()
  for (let i = 0; i < 20; i++) await page.mouse.wheel(0, 900)
  await wheelLanded(steps, 20 * 900)
  await expect(page.locator(":focus")).toHaveAttribute("aria-label", "Step 2")
  expect(await steps.locator("[data-part=item]").count()).toBeLessThan(40)
  await page.keyboard.press("ArrowDown")
  await expect(page.locator(":focus")).toHaveAttribute("aria-label", "Step 3")
  await expect(steps.locator('[data-step="step-2"]')).toBeInViewport()

  const table = page.getByTestId("table")
  const viewport = table.locator("[data-reka-scroll-area-viewport]")
  const belowHeader = async () =>
    (await page.locator(":focus").evaluate((el) => el.getBoundingClientRect().top)) - (await table.locator("thead").evaluate((el) => el.getBoundingClientRect().bottom))
  await table.locator("tbody tr[tabindex]").first().focus()
  await page.keyboard.press("ArrowDown")
  await expect(page.locator(":focus")).toContainText("srv-1")
  await table.hover()
  for (let i = 0; i < 20; i++) await page.mouse.wheel(0, 900)
  await wheelLanded(viewport, 20 * 900)
  await expect(page.locator(":focus")).toHaveAttribute("data-roving-id", "srv-1")
  await page.keyboard.press("ArrowDown")
  await expect(page.locator(":focus")).toHaveAttribute("data-roving-id", "srv-2")
  await expect(page.locator(":focus")).toBeInViewport()
  expect(await belowHeader()).toBeGreaterThanOrEqual(-0.5)
  // And with the row already drawn, where focus alone brings it into view.
  for (let i = 0; i < 12; i++) await page.keyboard.press("ArrowDown")
  for (let i = 0; i < 12; i++) await page.keyboard.press("ArrowUp")
  await expect(page.locator(":focus")).toHaveAttribute("data-roving-id", "srv-2")
  await expect.poll(belowHeader).toBeGreaterThanOrEqual(-0.5)
  await page.keyboard.press("End")
  await expect(page.locator(":focus")).toHaveAttribute("aria-rowindex", (await table.locator("[aria-rowcount]").getAttribute("aria-rowcount"))!)
  await expect(page.locator(":focus")).toBeInViewport()
  // Scrolled away and left: Tab comes back to a row that is there.
  await page.keyboard.press("Home")
  await page.locator(":focus").evaluate((el) => (el as HTMLElement).blur())
  await table.hover()
  for (let i = 0; i < 20; i++) await page.mouse.wheel(0, 900)
  await expect(table.locator("tbody tr[tabindex='0']")).toHaveCount(1)
})

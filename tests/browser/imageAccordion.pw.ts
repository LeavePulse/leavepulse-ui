import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => page.goto("/tests/browser/?scenario=accordion-bits"))

const widths = (page: import("@playwright/test").Page) =>
  page.locator("[data-lp-image-accordion] [data-part=panel]").evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().width)))

test("pointing opens a panel wide; its neighbours give way, the nearer less; the row keeps its width", async ({ page }) => {
  const rest = await widths(page)
  expect(new Set(rest).size).toBe(1)
  await page.locator("[data-part=panel]").nth(2).hover()
  await page.waitForTimeout(700)
  const open = await widths(page)
  expect(open[2]!).toBeGreaterThan(rest[2]! * 1.6)
  expect(open[1]!).toBeGreaterThan(open[0]!) // the nearer neighbour keeps more
  expect(open[1]).toBe(open[3])
  expect(Math.abs(open.reduce((a, b) => a + b) - rest.reduce((a, b) => a + b))).toBeLessThan(4)
  await expect(page.locator("[data-part=panel]").nth(2).locator("[data-part=caption]")).toHaveClass(/opacity-100/)
})

test("keys walk and open the panels; Enter picks; one Tab stop", async ({ page }) => {
  await page.getByTestId("before").focus()
  await page.keyboard.press("Tab")
  const first = page.getByRole("button", { name: "World 1" })
  await expect(first).toBeFocused()
  await page.keyboard.press("ArrowRight")
  await page.keyboard.press("ArrowRight")
  await expect(page.getByRole("button", { name: "World 3" })).toBeFocused()
  await page.waitForTimeout(600)
  const open = await widths(page)
  expect(open[2]!).toBe(Math.max(...open))
  await page.keyboard.press("Enter")
  await expect(page.getByTestId("picked")).toHaveText("2")
  await page.keyboard.press("Tab")
  await expect(page.locator("[data-part=panel]:focus")).toHaveCount(0)
})

test("a panel's menu opens from the keyboard", async ({ page }) => {
  await page.getByRole("button", { name: "World 2" }).focus()
  await page.keyboard.press("Shift+F10")
  await expect(page.getByRole("menuitem", { name: "Copy image address" })).toBeVisible()
})

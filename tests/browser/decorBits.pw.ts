import { expect, test } from "./fixtures"

test("confetti bursts on one canvas over the page and leaves when the last piece has fallen", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=decor-bits")
  await page.getByRole("button", { name: "Celebrate" }).click()
  await expect(page.getByTestId("flew")).toHaveText("true")
  const canvas = page.locator("canvas[data-lp-confetti]")
  await expect(canvas).toHaveCount(1)
  await expect(canvas).toHaveCSS("pointer-events", "none")
  // A second burst shares the canvas.
  await page.getByRole("button", { name: "Celebrate" }).click()
  await expect(canvas).toHaveCount(1)
  await expect(canvas).toHaveCount(0, { timeout: 8000 })
})

test("under reduced motion confetti does nothing", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/tests/browser/?scenario=decor-bits")
  await page.getByRole("button", { name: "Celebrate" }).click()
  await expect(page.getByTestId("flew")).toHaveText("false")
  await expect(page.locator("canvas[data-lp-confetti]")).toHaveCount(0)
})

test("progressive blur stacks backdrop blurs at the edge and takes no pointer events", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=decor-bits")
  const blur = page.locator("[data-lp-progressive-blur]")
  await expect(blur).toHaveCSS("pointer-events", "none")
  const filters = await blur.locator("> div").evaluateAll((els) => els.map((el) => getComputedStyle(el).backdropFilter))
  expect(filters.filter((f) => f.startsWith("blur")).length).toBe(6)
  const box = (await blur.boundingBox())!
  const scroller = (await page.getByTestId("scroller").boundingBox())!
  expect(Math.round(box.y + box.height)).toBeLessThanOrEqual(Math.round(scroller.y + scroller.height))
})

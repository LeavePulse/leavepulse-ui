import { expect, test } from "./fixtures"

for (const width of [1100, 1280, 1500]) {
  test(`a wide dialog and its section rail both fit a ${width}px window`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.goto("/tests/browser/?scenario=modal-rail")
    const rail = page.locator("[data-lp-modal-aside]")
    const panel = page.locator("[data-lp-modal]")
    await expect(panel).toBeVisible()
    await expect(rail).toBeVisible()
    await expect.poll(async () => {
      const [a, b] = [await rail.boundingBox(), await panel.boundingBox()]
      return !!a && !!b && a.x >= 0 && b.x + b.width <= width && a.x + a.width <= b.x
    }).toBe(true)
  })
}

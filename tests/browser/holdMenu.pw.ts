import { expect, test } from "./fixtures"

test.use({ hasTouch: true, isMobile: true })

test("on a touch screen a hold-menu element gives up text selection, a field inside keeps it", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=hold-menu")
  const held = page.locator("#held")
  await expect(held).toBeVisible()
  await expect.poll(() => held.evaluate((node) => getComputedStyle(node).userSelect || getComputedStyle(node).webkitUserSelect)).toBe("none")
  const select = await page.locator("#inside").evaluate((node) => getComputedStyle(node).userSelect || getComputedStyle(node).webkitUserSelect)
  expect(select).toBe("text")
})

import { expect, test } from "./fixtures"

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

test("a toast stands above the bottom bar, not on it", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=phone-foot")
  await page.getByRole("button", { name: "Say", exact: true }).click()
  const toast = page.locator("li[data-state]").first(), bar = page.locator("[data-lp-bottom-nav]")
  await expect(toast).toBeVisible()
  await expect.poll(async () => {
    const it = (await toast.boundingBox())!, below = (await bar.boundingBox())!
    return it.y > 0 && it.y + it.height <= below.y
  }).toBe(true)
})

test("a long command one went into leaves room for the words and the way out", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=phone-foot")
  await page.getByRole("button", { name: "Find", exact: true }).click()
  const dialog = page.locator(".lp-cmd-dialog")
  await dialog.getByRole("option", { name: /How long/ }).click()
  await expect(dialog.getByRole("option", { name: "30 days" })).toBeVisible()
  const close = dialog.getByRole("button", { name: "Close", exact: true }), width = await page.evaluate(() => document.documentElement.clientWidth)
  await expect.poll(async () => { const box = (await close.boundingBox())!; return box.x + box.width <= width }).toBe(true)
  expect((await dialog.getByRole("combobox").boundingBox())!.width).toBeGreaterThanOrEqual(90)
})

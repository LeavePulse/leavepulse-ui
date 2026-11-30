import { expect, test } from "./fixtures"

test("a button's action ends with a tick, a failed one with a cross, then the label returns", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=gaps-two")
  const save = page.getByRole("button", { name: "Save" })
  await save.click()
  await expect(save.locator('[data-lp-outcome="done"]')).toBeVisible()
  await expect(page.getByRole("status").filter({ hasText: "Done" })).toHaveCount(1)
  await expect(save.locator("[data-lp-outcome]")).toHaveCount(0, { timeout: 3000 })
  const brk = page.getByRole("button", { name: "Break" })
  await brk.click()
  await expect(brk.locator('[data-lp-outcome="failed"]')).toBeVisible()
  await expect(page.getByTestId("errors")).toHaveText("1")
})

test("v-busy makes a region inert and busy, with an overlay, and lets go", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=gaps-two")
  const region = page.getByTestId("region")
  await page.getByRole("button", { name: "Toggle busy" }).click()
  await expect(region).toHaveAttribute("aria-busy", "true")
  await expect(region.locator("[data-lp-busy]")).toBeVisible()
  expect(await region.evaluate((el) => (el as HTMLElement).inert)).toBe(true)
  await page.getByRole("button", { name: "Toggle busy" }).click()
  await expect(region).not.toHaveAttribute("aria-busy", "true")
  await expect(region.locator("[data-lp-busy]")).toHaveCount(0)
  await region.getByRole("button", { name: "Inside" }).click()
})

test("usePolling runs on its interval, sets the tab title count, and stops when paused", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=gaps-two")
  await expect.poll(async () => Number(await page.getByTestId("polls").textContent())).toBeGreaterThan(2)
  await expect(page).toHaveTitle(/^\(3\) Console/)
  await page.getByRole("button", { name: "Pause" }).click()
  const at = Number(await page.getByTestId("polls").textContent())
  await page.waitForTimeout(600)
  expect(Number(await page.getByTestId("polls").textContent())).toBe(at)
})

test("useOnline follows the network", async ({ page, context }) => {
  await page.goto("/tests/browser/?scenario=gaps-two")
  await expect(page.getByTestId("online")).toHaveText("true")
  await context.setOffline(true)
  await expect(page.getByTestId("online")).toHaveText("false")
  await context.setOffline(false)
  await expect(page.getByTestId("online")).toHaveText("true")
})

test("usePolling stops for good when its component unmounts mid-request", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=gaps-two")
  await expect.poll(() => page.evaluate(() => (window as unknown as { __polls: number }).__polls)).toBeGreaterThan(1)
  // Unmount while a run is in flight (each takes 150 ms of a 250 ms cycle).
  await page.waitForTimeout(60)
  await page.getByRole("button", { name: "Unmount poller" }).click()
  const at = await page.evaluate(() => (window as unknown as { __polls: number }).__polls)
  await page.waitForTimeout(900)
  expect(await page.evaluate(() => (window as unknown as { __polls: number }).__polls)).toBeLessThanOrEqual(at + 1)
})

test("v-busy gives focus back to where it was inside the region", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=gaps-two")
  const inside = page.getByTestId("region").getByRole("button", { name: "Inside" })
  await inside.focus()
  await page.getByRole("button", { name: "Toggle busy" }).evaluate((b: HTMLButtonElement) => b.click())
  await expect(page.getByTestId("region")).toHaveAttribute("aria-busy", "true")
  await page.getByRole("button", { name: "Toggle busy" }).evaluate((b: HTMLButtonElement) => b.click())
  await expect(page.getByTestId("region")).not.toHaveAttribute("aria-busy", "true")
  await expect(inside).toBeFocused()
})

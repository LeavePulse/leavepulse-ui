import { expect, test } from "./fixtures"
import type { Page } from "@playwright/test"

const playState = (page: Page, id: string) => page.getByTestId(id).evaluate((el) => el.getAnimations()[0]?.playState ?? "none")

test("idle pauses ambient loops, keeps work running while seen, and stops useInView", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=idle")
  await expect(page.getByTestId("idle")).toHaveText("awake")
  await expect(page.locator("html")).not.toHaveAttribute("data-lp-idle")
  expect(await playState(page, "ambient")).toBe("running")
  expect(await playState(page, "work")).toBe("running")
  expect(await playState(page, "held")).toBe("paused")
  await expect(page.getByTestId("watched")).toHaveText("in view")

  await page.getByRole("button", { name: "Save power" }).click()
  await expect(page.locator("html")).toHaveAttribute("data-lp-idle", "user")
  expect(await playState(page, "ambient")).toBe("paused")
  expect(await playState(page, "work")).toBe("running")
  await expect(page.getByTestId("watched")).toHaveText("out of view")
  await expect(page.getByTestId("loading")).toHaveText("in view")

  await page.getByRole("button", { name: "Minimise" }).click()
  await expect(page.locator("html")).toHaveAttribute("data-lp-idle", "minimized user")
  expect(await playState(page, "work")).toBe("paused")

  await page.getByRole("button", { name: "Restore" }).click()
  await page.getByRole("button", { name: "Wake" }).click()
  await expect(page.locator("html")).not.toHaveAttribute("data-lp-idle")
  expect(await playState(page, "ambient")).toBe("running")
  expect(await playState(page, "work")).toBe("running")
  await expect(page.getByTestId("watched")).toHaveText("in view")
})

test("a window that loses focus goes idle after a moment and wakes at once", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=idle")
  await expect(page.getByTestId("idle")).toHaveText("awake")
  const left = Date.now()
  await page.evaluate(() => window.dispatchEvent(new Event("blur")))
  await page.waitForTimeout(600)
  await expect(page.getByTestId("idle")).toHaveText("awake")
  await expect(page.getByTestId("reasons")).toHaveText("blur")
  expect(Date.now() - left).toBeGreaterThan(1000)
  expect(await playState(page, "ambient")).toBe("paused")
  await page.evaluate(() => window.dispatchEvent(new Event("focus")))
  await expect(page.getByTestId("idle")).toHaveText("awake", { timeout: 100 })
  expect(await playState(page, "ambient")).toBe("running")
})

test("a quick trip to another window does not go idle", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=idle")
  await page.evaluate(() => window.dispatchEvent(new Event("blur")))
  await page.waitForTimeout(400)
  await page.evaluate(() => window.dispatchEvent(new Event("focus")))
  await page.waitForTimeout(1600)
  await expect(page.getByTestId("idle")).toHaveText("awake")
})

import { expect, test } from "./fixtures"
import type { Page } from "@playwright/test"

/* Counts animation frames asked for, and fakes one connected standard pad. */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __frames: number }
    w.__frames = 0
    const ask = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (fn) => {
      w.__frames++
      return ask(fn)
    }
    const pad = { connected: true, mapping: "standard", buttons: Array.from({ length: 17 }, () => ({ pressed: false })), axes: [0, 0, 0, 0] }
    Object.defineProperty(navigator, "getGamepads", { value: () => [pad] })
  })
  await page.goto("/tests/browser/?scenario=follow")
})

const framesIn = async (page: Page, ms: number) => {
  const before = await page.evaluate(() => (window as unknown as { __frames: number }).__frames)
  await page.waitForTimeout(ms)
  return (await page.evaluate(() => (window as unknown as { __frames: number }).__frames)) - before
}

const marker = (page: Page) => page.locator('[data-part="marker"]')

test("a hint dot and a glass panel's wallpaper follow what they sit on, then stop asking for frames once the page is still", async ({ page }) => {
  await expect(marker(page)).toBeVisible()
  const target = (await page.getByTestId("target").boundingBox())!
  const dot = (await marker(page).boundingBox())!
  expect(Math.abs(dot.x + dot.width / 2 - (target.x + target.width))).toBeLessThan(2)
  // The pad is polled every frame while the window has focus; blur the window to measure the dot alone.
  await page.evaluate(() => window.dispatchEvent(new Event("blur")))
  await page.waitForTimeout(800)
  expect(await framesIn(page, 500)).toBeLessThan(3)
  const glassX = () => page.getByTestId("glass").evaluate((el) => parseFloat((el as HTMLElement).style.getPropertyValue("--lp-gx")))
  const glassBefore = await glassX()
  expect(glassBefore).toBe(Math.round((await page.getByTestId("glass").boundingBox())!.x))
  await page.getByRole("button", { name: "Shift" }).click()
  await expect.poll(async () => (await marker(page).boundingBox())!.x - dot.x, { timeout: 1000 }).toBeGreaterThan(190)
  await expect.poll(async () => (await glassX()) - glassBefore, { timeout: 1000 }).toBe(200)
})

test("a connected pad is read every frame only while the window has focus", async ({ page }) => {
  await page.evaluate(() => window.dispatchEvent(new Event("gamepadconnected")))
  await page.waitForTimeout(800)
  expect(await framesIn(page, 500)).toBeGreaterThan(15)
  await page.evaluate(() => window.dispatchEvent(new Event("blur")))
  await page.waitForTimeout(100)
  expect(await framesIn(page, 500)).toBeLessThan(3)
  await page.evaluate(() => window.dispatchEvent(new Event("focus")))
  expect(await framesIn(page, 500)).toBeGreaterThan(15)
})

test("nothing asks for frames while the window is idle", async ({ page }) => {
  await page.evaluate(() => window.dispatchEvent(new Event("gamepadconnected")))
  await page.getByRole("button", { name: "Shift" }).click()
  await page.getByRole("button", { name: "Save power" }).click()
  await page.waitForTimeout(200)
  expect(await framesIn(page, 500)).toBe(0)
  await page.getByRole("button", { name: "Wake" }).click()
  expect(await framesIn(page, 500)).toBeGreaterThan(15)
})

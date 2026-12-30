import { expect, test } from "./fixtures"

test("a remembered level no line has keeps its chip and offers a way back to every level", async ({ page }) => {
  // Remembered from an earlier visit: only errors. This console has none.
  await page.addInitScript(() => localStorage.setItem("lp-log-viewer:reset-test:levels", JSON.stringify(["error"])))
  await page.goto("/tests/browser/?scenario=log-level-reset")
  const log = page.locator("[data-test=log]")
  await expect(log).toContainText("No lines match")
  // The chips are there, the active one included, though no line is an error.
  const chips = log.getByRole("group", { name: "Levels" })
  await expect(chips.getByRole("button", { name: /error/i })).toHaveAttribute("aria-pressed", "true")
  await expect(chips.getByRole("button", { name: /info/i })).toBeVisible()
  // The empty state says how out, and taking it shows the lines and forgets the filter.
  await log.getByRole("button", { name: "Show all levels" }).click()
  await expect(log).toContainText("Server tick 29")
  await expect(log.getByRole("button", { name: "Show all levels" })).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem("lp-log-viewer:reset-test:levels"))).toBe("[]")
})

test("the chip of the remembered level undoes it too", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("lp-log-viewer:reset-test:levels", JSON.stringify(["warn"])))
  await page.goto("/tests/browser/?scenario=log-level-reset")
  const log = page.locator("[data-test=log]")
  await log.getByRole("group", { name: "Levels" }).getByRole("button", { name: /warn/i }).click()
  await expect(log).toContainText("Server tick 0")
})

test("a console with one level and no filter still draws no chips", async ({ page }) => {
  await page.addInitScript(() => localStorage.removeItem("lp-log-viewer:reset-test:levels"))
  await page.goto("/tests/browser/?scenario=log-level-reset")
  const log = page.locator("[data-test=log]")
  await expect(log).toContainText("Server tick 0")
  await expect(log.getByRole("group", { name: "Levels" })).toHaveCount(0)
})

test("with `max-height` it is as tall as its lines, then scrolls to the last", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=log-level-reset")
  const log = page.locator("[data-test=short]")
  await expect(log.getByRole("button", { name: /Broken/ })).toBeVisible()
  const height = async () => (await log.boundingBox())!.height
  const few = await height()
  expect(few).toBeLessThan(140)
  await page.evaluate(() => {
    const short = (window as unknown as { short: { value: { message: string }[] } }).short
    short.value = [...short.value, ...Array.from({ length: 60 }, (_, i) => ({ message: `Line ${i}` }))]
  })
  await expect(log.getByText("Line 59", { exact: true })).toBeInViewport()
  await expect.poll(height).toBeGreaterThan(few + 80)
  expect(await height()).toBeLessThan(270)
})

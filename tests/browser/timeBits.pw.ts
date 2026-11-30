import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => page.goto("/tests/browser/?scenario=time-bits"))

test("heatmap is a table of shaded cells, each named with its value", async ({ page }) => {
  const map = page.locator("[data-lp-heatmap] table")
  await expect(map.getByRole("rowheader", { name: "Mon" })).toBeVisible()
  const cells = map.locator("td[data-level]")
  await expect(cells).toHaveCount(6)
  await expect(cells.nth(0)).toHaveAttribute("data-level", "0")
  await expect(cells.nth(2)).toHaveAttribute("data-level", "4")
  await expect(cells.nth(3)).toHaveAttribute("data-level", "-1")
  await expect(cells.nth(1)).toHaveAttribute("aria-label", "Mon, 01: 5 players")
  // Pointing at a cell reads it out under the grid (it was a hover-only title).
  await cells.nth(1).hover()
  await expect(page.locator("[data-lp-heatmap] [data-part=readout]")).toHaveText("Mon, 01: 5 players")
})

test("event calendar shows a month, caps a busy day with +N more, spans multi-day events, and moves", async ({ page }) => {
  const cal = page.locator("[data-lp-event-calendar]")
  await expect(cal.getByRole("heading")).toContainText("2026")
  await expect(cal.locator('[data-day="2026-10-3"] [data-part=event]')).toHaveCount(3)
  await cal.locator('[data-day="2026-10-3"]').getByRole("button", { name: "+1 more" }).click()
  await expect(page.getByTestId("picked")).toHaveText("day 3")
  await expect(cal.locator('[data-day="2026-10-11"] [data-part=event]')).toHaveText("Maintenance")
  await cal.locator('[data-day="2026-10-10"]').getByRole("button", { name: "Maintenance" }).click()
  await expect(page.getByTestId("picked")).toHaveText("Maintenance")
  await cal.getByRole("button", { name: "Next month" }).click()
  await expect(cal.locator('[data-day="2026-11-15"]')).toBeVisible()
})

test("a date range with time keeps the times when the days change", async ({ page }) => {
  await page.getByRole("button", { name: /Window/ }).first().click()
  const dialog = page.getByRole("dialog")
  await dialog.getByRole("button", { name: / 10, \d{4}$/ }).first().click()
  await dialog.getByRole("button", { name: / 12, \d{4}$/ }).first().click()
  await expect(page.getByTestId("range")).toHaveText(/T00:00\|.*T23:59$/)
  await expect(page.locator("[data-part=times]")).toBeVisible()
})

test.describe("west of UTC", () => {
  test.use({ timezoneId: "America/New_York" })
  test("a date-only event lands on its own day, and a day names how many events it holds", async ({ page }) => {
    await page.goto("/tests/browser/?scenario=time-bits")
    const cal = page.locator("[data-lp-event-calendar]")
    await expect(cal.locator('[data-day="2026-10-20"] [data-part=event]')).toHaveText("Wipe day")
    await expect(cal.locator('[data-day="2026-10-19"] [data-part=event]')).toHaveCount(0)
    await expect(cal.locator('[data-day="2026-10-3"] button').first()).toHaveAttribute("aria-label", /4 events$/)
  })
})

test("the calendar's days are one tab stop walked with the arrows, turning the month at its edge", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=time-bits")
  const cal = page.locator("[data-lp-event-calendar]")
  const tabbable = cal.locator("[data-day-button][tabindex='0']")
  await expect(tabbable).toHaveCount(1)
  await cal.locator('[data-day="2026-10-3"] [data-day-button]').click()
  await page.keyboard.press("ArrowRight")
  await expect(cal.locator('[data-day="2026-10-4"] [data-day-button]')).toBeFocused()
  await page.keyboard.press("ArrowDown")
  await expect(cal.locator('[data-day="2026-10-11"] [data-day-button]')).toBeFocused()
  await page.keyboard.press("PageDown")
  await expect(cal.getByRole("heading")).toContainText(/December|грудня|декабр/i)
  await expect(cal.locator('[data-day="2026-11-11"] [data-day-button]')).toBeFocused()
})

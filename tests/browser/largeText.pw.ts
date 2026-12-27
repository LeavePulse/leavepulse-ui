import type { Page } from "@playwright/test"
import { expect, test } from "./fixtures"

/** Each label of a bar: whether it is drawn, cut by its own box, its item or the bar, and how large. */
const labelsOf = (page: Page, bar: string) =>
  page.locator(`[data-test=${bar}]`).evaluate((root) =>
    [...root.querySelectorAll<HTMLElement>("[data-pill-key]")].map((item) => {
      const label = item.querySelector<HTMLElement>("[data-part=label]")!
      const range = document.createRange()
      range.selectNodeContents(label)
      const text = range.getBoundingClientRect()
      const box = label.getBoundingClientRect()
      const cell = item.getBoundingClientRect()
      const bar = root.getBoundingClientRect()
      return {
        name: label.textContent!.trim(),
        shown: box.width > 2 && getComputedStyle(label).opacity !== "0",
        cut: text.width > box.width + 1 || text.left < cell.left - 1 || text.right > cell.right + 1 || text.left < bar.left - 1 || text.right > bar.right + 1,
        size: Number.parseFloat(getComputedStyle(label).fontSize),
      }
    }),
  )

for (const width of [360, 320])
  for (const grow of [1.3, 2])
    for (const root of ["", "&root"])
      test(`large text ×${grow} at ${width}px${root && ", root only"}: every label is whole or stays the name of its icon`, async ({ page }) => {
        await page.setViewportSize({ width, height: 740 })
        await page.goto(`/tests/browser/?scenario=large-text&grow=${grow}${root}`)
        await expect(page.getByRole("navigation", { name: "Slide" })).toBeVisible()
        await page.waitForTimeout(700)
        for (const bar of ["slide", "jelly", "tabs", "choice", "area", "iconed"])
          for (const label of await labelsOf(page, bar)) {
            if (!label.shown) continue
            expect(label.cut, `${bar}: ${label.name}`).toBe(false)
            expect(label.size, `${bar}: ${label.name}`).toBeGreaterThanOrEqual(10.9)
          }
        for (const bar of ["Slide", "Jelly"])
          for (const name of ["Головна", "Статистика", "Програми", "Налаштування"])
            await expect(page.getByRole("navigation", { name: bar }).getByRole("button", { name, exact: true })).toBeVisible()
        for (const name of ["Автоматично", "Вибрати самому"]) await expect(page.locator("[data-test=choice]").getByRole("button", { name, exact: true })).toHaveCount(1)
        // The page itself never scrolls sideways because of a bar.
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
      })

test("large text: a label under usual text keeps its size, and one that grew comes back with it", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/tests/browser/?scenario=large-text")
  await expect(page.getByRole("navigation", { name: "Slide" })).toBeVisible()
  const inline = () => page.locator("[data-part=label][style*=font-size]").count()
  expect(await inline()).toBe(0)
  await page.evaluate(() => (document.documentElement.style.fontSize = "150%"))
  await expect.poll(inline).toBeGreaterThan(0)
  await page.evaluate(() => (document.documentElement.style.fontSize = ""))
  await expect.poll(inline).toBe(0)
  for (const label of await labelsOf(page, "slide")) expect(label.size).toBe(11)
})

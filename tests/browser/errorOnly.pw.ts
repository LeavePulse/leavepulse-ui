import type { Page } from "@playwright/test"
import { expect, test } from "./fixtures"

/** Where the element stands on every frame while `act` runs its course. */
async function follow(page: Page, sel: string, act: () => Promise<unknown>) {
  await page.evaluate((sel) => {
    const w = window as unknown as { seen: number[] }
    const el = document.querySelector(sel)!
    const since = performance.now()
    w.seen = []
    const look = () => {
      w.seen.push(el.getBoundingClientRect().top)
      if (performance.now() - since < 1200) requestAnimationFrame(look)
    }
    look()
  }, sel)
  await act()
  await page.waitForTimeout(1300)
  return page.evaluate(() => (window as unknown as { seen: number[] }).seen)
}
const between = (tops: number[]) => new Set(tops.map(Math.round).filter((y) => Math.abs(y - tops[0]!) > 1 && Math.abs(y - tops.at(-1)!) > 1)).size

test.beforeEach(async ({ page }) => void (await page.goto("/tests/browser/?scenario=error-only")))

test("an error that comes and goes leaves the control in place, with its focus", async ({ page }) => {
  for (const [name, first, more] of [["Name", "a", "b"], ["About", "a", "b"]] as const) {
    const box = page.getByRole("textbox", { name })
    await box.evaluate((el) => (el.dataset.same = ""))
    await box.focus()
    await page.keyboard.type(first)
    await expect(box).toHaveAttribute("aria-invalid", "true")
    await expect(box).toBeFocused()
    await page.keyboard.type(more)
    await expect(box).toHaveValue(first + more)
    await expect(box).toHaveAttribute("data-same", "")
  }
  const rules = page.getByRole("checkbox", { name: "I accept the rules" })
  await rules.focus()
  await page.keyboard.press("Space")
  await expect(page.getByText("Accept the rules to go on")).toBeVisible()
  await expect(rules).toBeFocused()
  await expect(rules).toHaveAccessibleDescription("Accept the rules to go on")
})

test("what stands below moves over, not in one step, both ways", async ({ page }) => {
  const rules = page.getByRole("checkbox", { name: "I accept the rules" })
  const down = await follow(page, "[data-after=box]", () => rules.click())
  expect(down.at(-1)! - down[0]!).toBeGreaterThan(20)
  expect(between(down)).toBeGreaterThan(2)
  const up = await follow(page, "[data-after=box]", () => rules.click())
  expect(up.at(-1)!).toBeCloseTo(down[0]!, 0)
  expect(between(up)).toBeGreaterThan(2)
})

test("with no error yet it takes the room of a control alone", async ({ page }) => {
  const gap = (sel: string, name: string) => page.evaluate(([sel, name]) => document.querySelector(sel!)!.getBoundingClientRect().top - document.querySelector(`[aria-label="${name}"]`)!.getBoundingClientRect().bottom, [sel, name])
  expect(await gap("[data-after=text]", "Name")).toBeCloseTo(await gap("[data-after=plain]", "Plain"), 0)
})

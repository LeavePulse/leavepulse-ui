import type { Page } from "@playwright/test"
import { expect, test } from "./fixtures"

/** What `read` gives on every frame after a prop is switched. */
const follow = (page: Page, sel: string, patch: Record<string, unknown>, read: "opacity" | "width") =>
  page.evaluate(async ([sel, patch, read]) => {
    const el = document.querySelector(sel as string)!
    const look = () => (read === "opacity" ? Number(getComputedStyle(el).opacity) : el.getBoundingClientRect().width)
    const seen = [look()]
    Object.assign((window as unknown as { s: object }).s, patch)
    const since = performance.now()
    while (performance.now() - since < 900) {
      await new Promise(requestAnimationFrame)
      seen.push(look())
    }
    return seen
  }, [sel, patch, read] as const)

test.beforeEach(async ({ page }) => {
  await page.goto("/tests/browser/?scenario=switches")
  await page.waitForTimeout(1500)
})

test("LpDropzone › disabled fades, though the entrance ran on the same opacity", async ({ page }) => {
  const seen = await follow(page, "[data-w=drop] .lp-dropzone", { off: true }, "opacity")
  expect(seen[0]).toBe(1)
  expect(seen.at(-1)).toBeCloseTo(0.55, 2)
  expect(new Set(seen.filter((o) => o < 0.99 && o > 0.56)).size).toBeGreaterThan(2)
})

test("LpPie › shares and values share one column: switching moves nothing beside it", async ({ page }) => {
  for (const percent of [false, true]) {
    const seen = await follow(page, "[data-w=pie] [data-part=legend]", { percent }, "width")
    expect(Math.max(...seen) - Math.min(...seen)).toBeLessThan(0.5)
  }
})

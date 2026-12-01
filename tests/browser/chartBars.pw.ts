import type { Page } from "@playwright/test"
import { expect, settledBox, test } from "./fixtures"

const visit = "/tests/browser/?scenario=chart-bars"

type Frame = { t: number; cols: number[][]; tip: { left: number; right: number } | null }

/*
 * Every animation frame for `ms`: each column's segment heights (series order)
 * and where the tooltip is. Collected in the page, so frames are not lost to
 * round trips.
 */
function frames(page: Page, section: string, ms: number): Promise<Frame[]> {
  return page.evaluate(
    ({ section, ms }) =>
      new Promise<Frame[]>((resolve) => {
        const out: Frame[] = []
        const start = performance.now()
        const tick = (now: number) => {
          const root = document.querySelector(`[data-test=${section}]`)
          const cols: number[][] = []
          for (const p of root?.querySelectorAll<SVGPathElement>("[data-lp-chart-bar]") ?? []) {
            const i = Number(p.dataset.column)
            ;(cols[i] ??= []).push(p.getBBox().height)
          }
          const tipEl = root?.querySelector("[data-lp-chart-tooltip]")
          const r = tipEl?.getBoundingClientRect()
          out.push({ t: now - start, cols, tip: r ? { left: r.left, right: r.right } : null })
          if (now - start < ms) requestAnimationFrame(tick)
          else resolve(out)
        }
        requestAnimationFrame(tick)
      }),
    { section, ms },
  )
}

const total = (col: number[] | undefined) => (col ?? []).reduce((a, b) => a + b, 0)

async function columnBox(page: Page, section: string, index: number) {
  const boxes = await page.locator(`[data-test=${section}] [data-lp-chart-bar][data-column="${index}"]`).evaluateAll((els) =>
    els.map((el) => el.getBoundingClientRect()).filter((r) => r.height > 0),
  )
  const left = Math.min(...boxes.map((b) => b.left))
  const right = Math.max(...boxes.map((b) => b.right))
  const top = Math.min(...boxes.map((b) => b.top))
  const bottom = Math.max(...boxes.map((b) => b.bottom))
  return { left, right, top, bottom, x: (left + right) / 2, y: (top + bottom) / 2 }
}

/* Waits out the entrance so the bars stand at their final heights. */
async function still(page: Page, section = "stacked") {
  await expect
    .poll(async () => {
      const run = await frames(page, section, 150)
      const a = run[0]!.cols
      const b = run.at(-1)!.cols
      return b.length === 7 && total(b[6]) > 0 && a.every((col, i) => Math.abs(total(col) - total(b[i])) < 0.01)
    })
    .toBe(true)
}

async function settled(page: Page) {
  await page.goto(visit)
  await still(page)
}

test("hovering a column rings its whole stack and mixes the others toward the surface", async ({ page }) => {
  await settled(page)
  const col = await columnBox(page, "stacked", 2)
  await page.mouse.move(col.x, col.y)
  const ring = page.locator("[data-test=stacked] [data-lp-chart-ring]")
  await expect(ring).toBeVisible()
  const r = (await ring.boundingBox())!
  expect(r.x).toBeLessThan(col.left)
  expect(r.x + r.width).toBeGreaterThan(col.right)
  expect(r.y).toBeLessThan(col.top)
  expect(r.y + r.height).toBeGreaterThan(col.bottom)

  const styles = await page
    .locator("[data-test=stacked] [data-lp-chart-bar]")
    .evaluateAll((els) => els.map((el) => [(el as SVGElement).dataset.column, el.getAttribute("style") ?? ""]))
  for (const [column, style] of styles) {
    if (column === "2") expect(style).not.toContain("color-mix")
    else expect(style).toContain("color-mix(in oklab")
    expect(style).not.toContain("opacity")
  }

  await page.mouse.move(0, 0)
  await expect(ring).toHaveCount(0)
  const after = await page.locator("[data-test=stacked] [data-lp-chart-bar]").first().getAttribute("style")
  expect(after).not.toContain("color-mix")
})

test("the card sits right of the column, and left of the last one where the right has no room", async ({ page }) => {
  await settled(page)
  const tip = page.locator("[data-test=stacked] [data-lp-chart-tooltip]")
  const first = await columnBox(page, "stacked", 0)
  await page.mouse.move(first.x, first.y)
  await expect(tip).toContainText("Mon")
  let box = await settledBox(tip)
  expect(box.x).toBeGreaterThan(first.right)

  const last = await columnBox(page, "stacked", 6)
  await page.mouse.move(last.x, last.y)
  await expect(tip).toContainText("Sun")
  box = await settledBox(tip)
  expect(box.x + box.width).toBeLessThan(last.left)
})

test("the card appears in place, then glides to the next column", async ({ page }) => {
  await settled(page)
  const one = await columnBox(page, "stacked", 1)
  await page.mouse.move(one.x, one.y)
  const arrive = (await frames(page, "stacked", 400)).filter((f) => f.tip)
  const landed = arrive.at(-1)!.tip!.left
  // Only the small scale-in, never a flight across the plot from its corner.
  for (const f of arrive) expect(Math.abs(f.tip!.left - landed)).toBeLessThan(8)

  const four = await columnBox(page, "stacked", 4)
  await page.mouse.move(four.x, four.y)
  const glide = (await frames(page, "stacked", 600)).filter((f) => f.tip)
  const end = glide.at(-1)!.tip!.left
  expect(end - landed).toBeGreaterThan(150)
  // Frames in between: it travelled, it did not jump.
  const between = glide.filter((f) => f.tip!.left > landed + 20 && f.tip!.left < end - 20)
  expect(between.length).toBeGreaterThan(2)
})

test("arrow keys on the plot drive the same ring and card", async ({ page }) => {
  await settled(page)
  await page.locator("[data-test=stacked] [role=group]").focus()
  await page.keyboard.press("ArrowRight")
  const ring = page.locator("[data-test=stacked] [data-lp-chart-ring]")
  const tip = page.locator("[data-test=stacked] [data-lp-chart-tooltip]")
  await expect(ring).toBeVisible()
  await expect(tip).toContainText("Mon")
  let col = await columnBox(page, "stacked", 0)
  let r = (await ring.boundingBox())!
  expect(r.x).toBeLessThan(col.left)
  expect(r.x + r.width).toBeGreaterThan(col.right)

  await page.keyboard.press("ArrowRight")
  await expect(tip).toContainText("Tue")
  col = await columnBox(page, "stacked", 1)
  r = (await ring.boundingBox())!
  expect(r.x).toBeLessThan(col.left)
  expect(r.x + r.width).toBeGreaterThan(col.right)
  const style = await page.locator("[data-test=stacked] [data-lp-chart-bar][data-column='0']").first().getAttribute("style")
  expect(style).toContain("color-mix")

  await page.keyboard.press("Escape")
  await expect(ring).toHaveCount(0)
})

test("switching the period moves every column, each a beat after its left neighbour", async ({ page }) => {
  await settled(page)
  const before = (await frames(page, "stacked", 0)).at(-1)!.cols
  await page.getByRole("button", { name: "Switch period" }).click()
  const run = await frames(page, "stacked", 1400)
  const after = run.at(-1)!.cols
  // Mon's stack 100 → 40; Sun's total stays 100 while its Compute part shrinks.
  expect(total(after[0])).toBeLessThan(total(before[0]) * 0.6)
  expect(after[6]![0]).toBeLessThan(before[6]![0]! - 10)

  const doneAt = (i: number) => run.find((f) => Math.abs(total(f.cols[i]) - total(after[i])) < 0.5 && Math.abs(f.cols[i]![0]! - after[i]![0]!) < 0.5)!.t
  expect(doneAt(0)).toBeLessThan(doneAt(6))

  // A frame where Mon is well on its way and Sun has not started yet.
  const delta0 = total(before[0]) - total(after[0])
  const early = run.find((f) => total(before[0]) - total(f.cols[0]) > delta0 * 0.3)!
  expect(Math.abs(early.cols[6]![0]! - before[6]![0]!)).toBeLessThan(0.5)

  // Neither instant nor endless: ~600ms a column plus the ripple.
  expect(doneAt(6)).toBeGreaterThan(500)
  expect(doneAt(6)).toBeLessThan(1300)
})

test("a chart's first view grows the bars up out of the baseline, left to right", async ({ page }) => {
  await settled(page)
  await page.getByRole("button", { name: "Show late chart" }).click()
  const run = (await frames(page, "late", 1400)).filter((f) => f.cols.length === 7)
  const final = run.at(-1)!.cols
  expect(total(final[0])).toBeGreaterThan(50)
  expect(total(run[0]!.cols[0])).toBeLessThan(total(final[0]))
  expect(run.some((f) => total(f.cols[0]) > 10 && total(f.cols[6]) < 0.5)).toBe(true)
})

test("under reduced motion the bars land at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto(visit)
  await still(page)
  const before = (await frames(page, "stacked", 0)).at(-1)!.cols
  await page.getByRole("button", { name: "Switch period" }).click()
  const run = await frames(page, "stacked", 200)
  const after = run.at(-1)!.cols
  expect(total(after[0])).toBeLessThan(total(before[0]) * 0.6)
  // No frame partway: every frame is either the old picture or the new one.
  for (const f of run) {
    const t = total(f.cols[0])
    expect(Math.abs(t - total(before[0])) < 0.5 || Math.abs(t - total(after[0])) < 0.5).toBe(true)
  }

  await page.getByRole("button", { name: "Show late chart" }).click()
  const late = (await frames(page, "late", 100)).filter((f) => f.cols.length === 7)
  const full = total(late.at(-1)!.cols[0])
  expect(full).toBeGreaterThan(50)
  for (const f of late) expect(Math.abs(total(f.cols[0]) - full)).toBeLessThan(0.5)
})

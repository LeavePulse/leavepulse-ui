import type { Page } from "@playwright/test"
import { expect, test } from "./fixtures"

interface Flow { set(v: number): Promise<void>; show(v: boolean): Promise<void>; size(v: string): Promise<void>; move(v: "a" | "b"): Promise<void> }
declare global { interface Window { flow: Flow } }

const ROWS = ["flow-0", "flow-1", "flow-2", "flow-3", "flow-4", "flow-grouped", "flow-up", "flow-moved"]

test.beforeEach(async ({ page }) => {
  await page.goto("/tests/browser/?scenario=number-flow-runs")
  await still(page)
})

/** Nothing rolls any more: the value has landed and the wheels have stopped. */
async function still(page: Page) {
  await page.waitForTimeout(1200)
  await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBe(0)
}

/** Sets values one after another on the page's clock: [wait before, value]. */
const run = (page: Page, steps: [number, number][]) =>
  page.evaluate(async (list) => {
    for (const [wait, value] of list) {
      if (wait > 0) await new Promise((done) => setTimeout(done, wait))
      await window.flow.set(value)
    }
  }, steps)

/** What each row shows, read from the glyphs inside their windows, and how far the worst one stands off its line. */
const read = (page: Page) =>
  page.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll<HTMLElement>("[data-testid^=flow-]")].map((row) => {
        let off = 0
        const text = [...row.querySelectorAll("[data-part=digit]")].map((cell) => {
          const top = cell.getBoundingClientRect().top
          const glyphs = [...cell.querySelectorAll("span")].filter((s) => !s.childElementCount && getComputedStyle(s).visibility === "visible")
          if (!glyphs.length) return cell.textContent
          const near = glyphs
            .map((s) => ({ text: s.textContent, off: Math.abs(s.getBoundingClientRect().top - top) }))
            .sort((a, b) => a.off - b.off)[0]!
          off = Math.max(off, near.off)
          return near.text
        })
        return [row.dataset.testid!, { text: text.join(""), off }]
      }),
    ),
  )

async function expectValue(page: Page, value: number) {
  await still(page)
  const rows = await read(page)
  for (const id of ROWS) {
    const text = id === "flow-grouped" ? value.toLocaleString("en", { minimumFractionDigits: 1 }) : String(value)
    expect(rows[id]!.text, id).toBe(text)
    expect(rows[id]!.off, `${id} stands off its line`).toBeLessThan(0.01)
  }
}

/**
 * The lowest inked pixel row of every digit, from the painted page: the boxes
 * can agree while the browser rounds each moved layer its own way.
 */
async function bottoms(page: Page, id: string) {
  const cells = page.getByTestId(id).locator("[data-part=digit]")
  const boxes = await cells.evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height } }))
  const png = (await page.screenshot()).toString("base64")
  return page.evaluate(async ({ png, boxes }) => {
    const image = new Image()
    image.src = `data:image/png;base64,${png}`
    await image.decode()
    const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height })
    const ctx = canvas.getContext("2d")!
    ctx.drawImage(image, 0, 0)
    return boxes.map((b) => {
      const x = Math.round(b.x), y = Math.floor(b.y), w = Math.round(b.width), h = Math.ceil(b.height)
      const { data } = ctx.getImageData(x, y, w, h)
      const paper = data[0]! + data[1]! + data[2]!
      for (let row = h - 1; row >= 0; row--)
        for (let col = 0; col < w; col++) {
          const i = (row * w + col) * 4
          if (Math.abs(data[i]! + data[i + 1]! + data[i + 2]! - paper) > 330) return row
        }
      return -1
    })
  }, { png, boxes })
}

for (const gap of [0, 20, 50, 200, 500])
  test(`a value changed ${gap} ms into a roll lands on the last one`, async ({ page }) => {
    await run(page, [[0, 43], [gap, 42]])
    await expectValue(page, 42)
    await run(page, [[0, 80], [gap, 43], [gap, 42], [gap, 43]])
    await expectValue(page, 43)
  })

test("back to the value it set off from, before the first frame: the row settles and sheds its padding", async ({ page }) => {
  await run(page, [[0, 9]])
  await expectValue(page, 9)
  await run(page, [[0, 100], [0, 9]])
  await expectValue(page, 9)
  await expect(page.locator(".lp-nf__cell--pad")).toHaveCount(0)
})

test("the digit count changes either way", async ({ page }) => {
  for (const value of [9, 99, 100, 7]) {
    await run(page, [[0, value]])
    await expectValue(page, value)
  }
})

test("a burst of random values ends on the last", async ({ page }) => {
  test.setTimeout(60_000)
  for (let round = 0; round < 3; round++) {
    const steps = Array.from({ length: 30 }, () => [Math.random() * 60, Math.floor(Math.random() * 1200)] as [number, number])
    await run(page, steps)
    await expectValue(page, steps.at(-1)![1])
  }
})

test("settled digits are painted on one line", async ({ page }) => {
  // 1, 2, 4 and 7 stand flat on the baseline, so their lowest pixels must agree.
  for (const value of [42, 47, 71, 241, 1274]) {
    await run(page, [[0, 80], [50, value]])
    await expectValue(page, value)
    for (const id of ROWS.filter((row) => row !== "flow-grouped")) expect(new Set(await bottoms(page, id)).size, `${id} at ${value}`).toBe(1)
  }
})

test("hidden, moved or resized in the middle of a roll, it still lands", async ({ page }) => {
  await run(page, [[0, 43]])
  await page.evaluate(async () => {
    const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
    await wait(100)
    await window.flow.show(false)
    await window.flow.move("b")
    await window.flow.set(42)
    await wait(100)
    await window.flow.show(true)
    await window.flow.size("27px")
  })
  await expectValue(page, 42)
  await page.evaluate(async () => {
    await window.flow.show(false)
    await window.flow.set(107)
    await new Promise((done) => setTimeout(done, 1200))
    await window.flow.show(true)
  })
  await expectValue(page, 107)
})

test("a roll in flight goes on from where it is", async ({ page }) => {
  await run(page, [[0, 1000], [1200, 0], [150, 1000]])
  const now = Number((await read(page))["flow-0"]!.text)
  expect(now).toBeGreaterThan(0)
  expect(now).toBeLessThan(1000)
  await expectValue(page, 1000)
})

test("a roll inside a hidden parent stays hidden", async ({ page }) => {
  const seen = await page.evaluate(async () => {
    const row = document.querySelector<HTMLElement>("[data-testid=flow-0]")!
    row.style.visibility = "hidden"
    await window.flow.set(43)
    await new Promise((done) => setTimeout(done, 100))
    return [...row.querySelectorAll("*")].filter((el) => getComputedStyle(el).visibility === "visible").length
  })
  expect(seen).toBe(0)
})

test("reduced motion lands at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await run(page, [[0, 43], [20, 42]])
  const rows = await read(page)
  for (const id of ROWS) expect(rows[id], id).toEqual({ text: id === "flow-grouped" ? "42.0" : "42", off: 0 })
})

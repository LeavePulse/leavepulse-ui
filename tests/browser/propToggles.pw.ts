import type { Page } from "@playwright/test"
import { expect, test } from "./fixtures"

/*
 * A prop that shows or hides a piece of a component moves it like the rest of
 * the kit: a block folds (height), an inline piece folds sideways (width), SVG
 * content fades (opacity). Under reduced motion each switch lands in one frame.
 */

const visit = "/tests/browser/?scenario=prop-toggles"

type Probe = "labels" | "counter" | "grid"

/*
 * Clicks the flip button, then reads the probed measure on every animation
 * frame for `ms`, in the page so no frame is lost to a round trip. Starts with
 * the value before the click.
 */
function flip(page: Page, probe: Probe, ms = 600): Promise<number[]> {
  return page.evaluate(
    ({ probe, ms }) =>
      new Promise<number[]>((resolve) => {
        const read = (): number => {
          if (probe === "labels") {
            const el = document.querySelector<HTMLElement>("[data-test=category] [data-part=labels]")
            // The fold is the box around the part; gone means fully closed.
            const box = el?.parentElement?.parentElement
            return box && box.isConnected && getComputedStyle(box).display !== "none" ? box.getBoundingClientRect().height : 0
          }
          if (probe === "counter") {
            const el = document.querySelector<HTMLElement>("[data-test=input] [data-part=counter]")
            const box = el?.parentElement
            return box && getComputedStyle(box).display !== "none" ? box.getBoundingClientRect().width : 0
          }
          const line = document.querySelector<SVGLineElement>("[data-test=chart] svg line[stroke='var(--color-line)']")
          return line ? Number(getComputedStyle(line).opacity) : -1
        }
        const out = [read()]
        document.querySelector<HTMLButtonElement>(`[data-test=flip-${probe}]`)!.click()
        const start = performance.now()
        const tick = (now: number) => {
          out.push(read())
          if (now - start < ms) requestAnimationFrame(tick)
          else resolve(out)
        }
        requestAnimationFrame(tick)
      }),
    { probe, ms },
  )
}

const between = (values: number[], lo: number, hi: number) => values.some((v) => v > lo + 0.5 && v < hi - 0.5)
const betweenUnit = (values: number[]) => values.some((v) => v > 0.05 && v < 0.95)

test.describe("with motion", () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" })
    await page.goto(visit)
    await expect(page.locator("[data-test=chart] svg")).toBeVisible()
  })

  test("a block part folds shut and open through the heights between", async ({ page }) => {
    const closing = await flip(page, "labels")
    const open = closing[0]
    expect(open).toBeGreaterThan(10)
    expect(closing.at(-1)).toBe(0)
    expect(between(closing, 0, open)).toBe(true)

    const opening = await flip(page, "labels")
    expect(opening[0]).toBe(0)
    expect(opening.at(-1)).toBeCloseTo(open, 0)
    expect(between(opening, 0, open)).toBe(true)
  })

  test("an inline part folds sideways through the widths between", async ({ page }) => {
    const closing = await flip(page, "counter")
    const open = closing[0]
    expect(open).toBeGreaterThan(10)
    expect(closing.at(-1)).toBe(0)
    expect(between(closing, 0, open)).toBe(true)

    const opening = await flip(page, "counter")
    expect(opening.at(-1)).toBeCloseTo(open, 0)
    expect(between(opening, 0, open)).toBe(true)
  })

  test("SVG content fades out and back through the opacities between", async ({ page }) => {
    const out = await flip(page, "grid")
    expect(out[0]).toBe(1)
    expect(out.at(-1)).toBe(0)
    expect(betweenUnit(out)).toBe(true)

    const back = await flip(page, "grid")
    expect(back.at(-1)).toBe(1)
    expect(betweenUnit(back)).toBe(true)
  })
})

test.describe("with reduced motion", () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.goto(visit)
    await expect(page.locator("[data-test=chart] svg")).toBeVisible()
  })

  // Every frame after the click already shows the end: nothing in between.
  for (const probe of ["labels", "counter", "grid"] as const) {
    test(`${probe} switches in one step`, async ({ page }) => {
      const closing = await flip(page, probe, 250)
      const [first, ...after] = closing
      const end = after.at(-1)!
      expect(first).not.toBe(end)
      // The first frame may still be painting the click; from the second on it is the end.
      expect(after.slice(1).every((v) => Math.abs(v - end) < 0.02)).toBe(true)

      const opening = await flip(page, probe, 250)
      const back = opening.slice(1)
      expect(back.at(-1)).toBeCloseTo(first, 1)
      expect(back.slice(1).every((v) => Math.abs(v - back.at(-1)!) < 0.02)).toBe(true)
    })
  }
})

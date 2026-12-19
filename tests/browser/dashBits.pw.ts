import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => page.goto("/tests/browser/?scenario=dash-bits"))

test("a combo chart draws bars for one series and a line for another", async ({ page }) => {
  const svg = page.getByTestId("combo").locator("svg").first()
  await expect.poll(() => svg.locator('path[fill="var(--color-brand)"]').count()).toBe(3)
  await expect(svg.locator('path[fill="none"][stroke="var(--color-action)"]')).toBeVisible()
})

test("bar list ranks largest first, cuts the tail, and selects a row", async ({ page }) => {
  const rows = page.locator("[data-lp-bar-list] [data-part=row]")
  await expect(rows).toHaveCount(2)
  await expect(rows.first()).toContainText("Big")
  await expect(page.locator("[data-lp-bar-list]")).toContainText("+1")
  await page.getByRole("button", { name: "Mid, 5" }).click()
  await expect(page.getByTestId("picked")).toHaveText("Mid")
})

test("category bar is a meter naming the band the value is in", async ({ page }) => {
  const meter = page.getByRole("meter", { name: "TPS" })
  await expect(meter).toHaveAttribute("aria-valuetext", "17, strained")
  await expect(meter).toHaveAttribute("aria-valuemax", "20")
})

test("delta tone follows the good direction", async ({ page }) => {
  await expect(page.getByTestId("delta-good")).toHaveText(/−30 ms/)
  await expect(page.getByTestId("delta-good")).toHaveAttribute("data-direction", "down")
  await expect(page.getByTestId("delta-good")).toHaveClass(/bg-action-soft/)
  await expect(page.getByTestId("delta-bad")).toHaveClass(/bg-danger-soft/)
})

test("sparkline bars draw one rect per reading and skip gaps", async ({ page }) => {
  await expect(page.getByRole("img", { name: /Crashes/ }).locator("rect")).toHaveCount(3)
})

test("a full-width sparkline fills its parent and keeps its end dot round", async ({ page }) => {
  const svg = page.getByRole("img", { name: "Fluid" })
  const shape = () =>
    svg.evaluate((el) => {
      const dot = el.querySelector("circle")!.getBoundingClientRect()
      return {
        width: Math.round(el.getBoundingClientRect().width),
        viewBox: el.getAttribute("viewBox"),
        dot: Math.abs(dot.width - dot.height) < 0.5,
      }
    })
  await expect.poll(shape).toEqual({ width: 300, viewBox: "0 0 300 30", dot: true })
  await page.getByTestId("fluid-box").evaluate((el) => (el.style.width = "520px"))
  await expect.poll(shape).toEqual({ width: 520, viewBox: "0 0 520 30", dot: true })
})

test("stacked bars beside a line stay inside the plot", async ({ page }) => {
  const svg = page.getByTestId("stacked-combo").locator("svg").first()
  await expect.poll(() => svg.locator('path[fill="var(--color-brand)"]').count()).toBe(3)
  const { barTop, plotTop } = await svg.evaluate((el) => {
    const bars = [...el.querySelectorAll('path[fill^="var(--color-"]')].filter((p) => p.getAttribute("fill") !== "none") as SVGGraphicsElement[]
    const grid = [...el.querySelectorAll("line")] as SVGGraphicsElement[]
    return { barTop: Math.min(...bars.map((b) => b.getBBox().y)), plotTop: Math.min(...grid.map((g) => g.getBBox().y)) }
  })
  expect(barTop).toBeGreaterThanOrEqual(plotTop - 1)
})

test("category bar's marker sits over its own band right to left too", async ({ page }) => {
  for (const dir of ["ltr", "rtl"]) {
    await page.evaluate((d) => (document.documentElement.dir = d), dir)
    const bar = page.getByRole("meter", { name: "TPS" })
    const marker = (await bar.locator("[data-part=marker]").boundingBox())!
    // The bright band is the one the value (17, "strained") is in.
    const bright = await bar.locator("span[style*='opacity: 1']").first().boundingBox()
    const mid = marker.x + marker.width / 2
    expect(mid, dir).toBeGreaterThanOrEqual(bright!.x - 1)
    expect(mid, dir).toBeLessThanOrEqual(bright!.x + bright!.width + 1)
  }
})

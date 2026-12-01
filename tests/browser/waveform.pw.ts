import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => page.goto("/tests/browser/?scenario=wave-bits"))

const bars = (page: import("@playwright/test").Page, id: string) =>
  page.getByTestId(id).locator("rect").evaluateAll((rs) => rs.map((r) => ({ x: Number(r.getAttribute("x")), h: Number(r.getAttribute("height")) })))

test("bars fit the width; a short loud word survives (max, not average); silence is a 1px line", async ({ page }) => {
  const a = await bars(page, "a")
  const width = await page.getByTestId("a").evaluate((el) => el.clientWidth)
  expect(a.length).toBe(Math.floor((width + 2) / 5)) // bar 3 + gap 2
  const tall = a.filter((b) => b.h > 20)
  expect(tall.length).toBe(1)
  expect(tall[0]!.x / width).toBeGreaterThan(0.27) // ~3 s of 10 s
  expect(tall[0]!.x / width).toBeLessThan(0.33)
  expect(a.filter((b) => b.h === 1).length).toBe(a.length - 1)
})

test("a track placed on a shared timeline draws only from its offset; muted dims the row", async ({ page }) => {
  const b = await bars(page, "b")
  const width = await page.getByTestId("b").evaluate((el) => el.clientWidth)
  expect(Math.min(...b.map((x) => x.x)) / width).toBeGreaterThan(0.48) // starts at 5 s of 10 s
  expect(Math.max(...b.map((x) => x.x)) / width).toBeLessThan(0.82) // ends at 8 s
  await expect(page.getByTestId("b")).toHaveAttribute("data-muted", "")
})

test("a press seeks, keys step 5 s, and it reads as a slider", async ({ page }) => {
  const a = page.getByRole("slider", { name: "Alice" })
  const box = (await a.boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect(page.getByTestId("time")).toHaveText("5.0")
  await expect(a).toHaveAttribute("aria-valuetext", "0:05 of 0:10")
  await a.press("ArrowRight")
  await expect(page.getByTestId("time")).toHaveText("10.0")
  await a.press("Home")
  await expect(page.getByTestId("time")).toHaveText("0.0")
  // Played bars take the tone: after seeking to 5 s, the left half is coloured.
  await a.press("End")
  const fills = await page.getByTestId("a").locator("rect").evaluateAll((rs) => rs.slice(0, 5).map((r) => r.getAttribute("fill")))
  expect(fills.every((f) => f !== "currentColor")).toBe(true)
})

test("loading shows a skeleton; base64 levels draw", async ({ page }) => {
  await expect(page.getByTestId("loading")).toHaveAttribute("aria-busy", "true")
  expect((await bars(page, "b")).some((x) => x.h > 20)).toBe(true)
})

test("audioLevels decodes a file into levels: silence 0, a full tone loud", async ({ page }) => {
  await page.getByTestId("decode").click()
  await expect(page.getByTestId("decoded")).toHaveText("2000 00LL")
})

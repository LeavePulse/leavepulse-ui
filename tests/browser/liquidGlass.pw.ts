import { expect, test } from "./fixtures"

test("Chromium bends the page behind: a displacement lens per channel, the rim's light on top", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "only Chromium takes an SVG filter as a backdrop; the test below covers the others")
  await page.goto("/tests/browser/?scenario=glass-bits")
  const pane = page.getByTestId("pane")
  await expect(pane).toHaveAttribute("data-refracts", "")
  expect(await pane.evaluate((el) => getComputedStyle(el).backdropFilter)).toMatch(/^url\(/)
  const scales = await pane.locator("feDisplacementMap").evaluateAll((els) => els.map((e) => Number(e.getAttribute("scale"))))
  expect(scales).toHaveLength(3)
  expect(scales[0]!).toBeGreaterThan(scales[1]!) // red pulled furthest: the fringe
  expect(scales[1]!).toBeGreaterThan(scales[2]!)
  // The map is drawn for the pane's own size and corner.
  const map = pane.locator("feImage")
  await expect(map).toHaveAttribute("width", "320")
  await expect(map).toHaveAttribute("height", "120")
  await expect(pane).toHaveText("Now playing")
})

test("elsewhere it falls back to frosted glass, still with the rim", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "userAgentData", { get: () => ({ brands: [{ brand: "Firefox" }] }) }))
  await page.goto("/tests/browser/?scenario=glass-bits")
  const pane = page.getByTestId("pane")
  await expect(pane).not.toHaveAttribute("data-refracts")
  await expect(pane.locator("filter")).toHaveCount(0)
  expect(await pane.evaluate((el) => getComputedStyle(el).backdropFilter)).toContain("blur(")
})

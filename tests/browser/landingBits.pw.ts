import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => page.goto("/tests/browser/?scenario=landing-bits"))

test("marquee loops a second copy hidden from readers and the keyboard", async ({ page }) => {
  const tracks = page.locator("[data-lp-marquee] .lp-marquee__track")
  await expect(tracks).toHaveCount(2)
  await expect(tracks.nth(1)).toHaveAttribute("aria-hidden", "true")
  expect(await tracks.nth(0).evaluate((el) => getComputedStyle(el).animationName)).toBe("lp-marquee-x")
})

test("pattern and device frame are decoration; bento cards span their columns", async ({ page }) => {
  await expect(page.locator("[data-lp-pattern]")).toHaveAttribute("aria-hidden", "true")
  await expect(page.locator("[data-lp-pattern]")).toHaveCSS("pointer-events", "none")
  const [wide, small] = [page.locator("[data-lp-bento-card]").nth(0), page.locator("[data-lp-bento-card]").nth(1)]
  expect((await wide.boundingBox())!.width).toBeGreaterThan((await small.boundingBox())!.width * 1.8)
  await expect(page.locator("[data-lp-device-frame]")).toContainText("example.net")
})

test("highlight draws when in view; the terminal plays its script and tells it whole to a reader", async ({ page }) => {
  await expect(page.locator("[data-lp-highlight]")).toHaveAttribute("data-drawn", "")
  const term = page.locator("[data-lp-terminal]")
  await expect(term.locator("pre.sr-only")).toHaveText("$ echo hi\nhi")
  await expect(term.locator("[aria-hidden=true]").last()).toContainText("hi", { timeout: 4000 })
})

test("animated beam draws a line between its two ends", async ({ page }) => {
  await expect(page.locator("[data-lp-animated-beam] path.lp-beam")).toHaveCount(1)
})

test("morph card opens a dialog and gives focus back to the card on close", async ({ page }) => {
  const card = page.getByRole("button", { name: "Open server" })
  await card.click()
  await expect(page.getByRole("dialog", { name: "Server details" })).toBeVisible()
  await expect(page.locator("[data-lp-morph-card]")).toHaveAttribute("aria-expanded", "true")
  await page.keyboard.press("Escape")
  await expect(page.getByRole("dialog")).toHaveCount(0)
  await expect(card).toBeFocused()
})

import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/tests/browser/?scenario=phone-bar")
})

test("on a phone several actions go under the words, which are read whole", async ({ page }) => {
  const bar = page.locator("[data-lp-action-bar]")
  const title = bar.locator("[data-part=title]")
  await expect(title).toBeVisible()
  await page.waitForTimeout(600)
  expect(await title.evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBe(true)
  const words = (await bar.locator("[data-part=body]").boundingBox())!
  const actions = (await bar.locator("[data-part=actions]").boundingBox())!
  expect(actions.y).toBeGreaterThanOrEqual(words.y + words.height)
  const panel = (await bar.locator("[data-part=panel]").boundingBox())!
  for (const button of await bar.getByRole("button").all()) {
    const box = (await button.boundingBox())!
    expect(box.x + box.width).toBeLessThanOrEqual(panel.x + panel.width)
  }
})

test("a single action stays on the line of its words", async ({ page }) => {
  await page.locator("[data-test=one]").click()
  const bar = page.locator("[data-lp-action-bar]")
  await expect(bar.getByRole("button")).toHaveCount(1)
  const words = (await bar.locator("[data-part=body]").boundingBox())!
  const actions = (await bar.locator("[data-part=actions]").boundingBox())!
  expect(actions.x).toBeGreaterThanOrEqual(words.x + words.width)
})

test("a menu-less object row takes the classes of a TransitionGroup", async ({ page }) => {
  await page.locator("[data-test=add]").click()
  await expect(page.locator("[data-test=rows] > .row-entering[data-lp-object-row]")).toHaveCount(1)
})

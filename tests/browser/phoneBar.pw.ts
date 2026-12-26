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

test("a bottom bar with more tabs than fit scrolls with whole labels and shows the active one; five stay put", async ({ page }) => {
  const many = page.getByRole("tablist", { name: "Many" })
  expect(await many.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
  await expect(many.getByRole("tab", { name: "Appearance" })).toBeInViewport({ ratio: 0.95 })
  for (const tab of await many.getByRole("tab").all()) expect((await tab.boundingBox())!.width).toBeGreaterThanOrEqual(75)
  await many.evaluate((el) => el.scrollTo({ left: 0, behavior: "instant" }))
  await many.getByRole("tab", { name: "Spending" }).click()
  await expect.poll(async () => {
    const tab = (await many.getByRole("tab", { name: "Spending" }).boundingBox())!
    return Math.abs(tab.x + tab.width / 2 - 195)
  }).toBeLessThan(40)
  const five = page.getByRole("tablist", { name: "Five" })
  expect(await five.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
})

test("a filter bar's own actions wrap inside a phone's width", async ({ page }) => {
  for (const name of ["First action", "Second action", "Third action"]) {
    const box = (await page.getByRole("button", { name }).boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(390)
  }
})

import type { Locator, Page } from "@playwright/test"
import { expect, test } from "./fixtures"

/* Right-click a target and read the menu that opens. */
async function menuOf(page: Page, target: Locator) {
  await target.click({ button: "right" })
  // The open panel: a submenu that closed earlier can still be in the page.
  const menu = page.locator("[data-lp-context-menu-panel][data-state=open]")
  await expect(menu).toBeVisible()
  return menu
}

test.beforeEach(async ({ page }) => {
  await page.goto("/tests/browser/?scenario=nav-menus")
})

test("a link's menu loads on the first right-click: Open, Open in new tab, Copy link", async ({ page }) => {
  const menu = await menuOf(page, page.getByTestId("link"))
  await expect(menu.getByRole("menuitem")).toHaveText(["Open", "Open in new tab", "Copy link"])
  await page.keyboard.press("Escape")
  await expect(menu).toBeHidden()
  // The second right-click opens the already loaded menu at once.
  await expect((await menuOf(page, page.getByTestId("link"))).getByRole("menuitem", { name: "Copy link" })).toBeVisible()
})

test("a crumb's menu is headed by the crumb and copies the whole path", async ({ page }) => {
  const menu = await menuOf(page, page.getByRole("link", { name: "Docs" }))
  await expect(menu).toContainText("Docs")
  await expect(menu.getByRole("menuitem", { name: "Open in new tab" })).toBeVisible()
  await expect(menu.getByRole("menuitem", { name: "Copy path" })).toBeVisible()
  await page.keyboard.press("Escape")
  // The current page is no link: only Copy path.
  const current = await menuOf(page, page.locator("[data-lp-crumb='2']"))
  await expect(current.getByRole("menuitem")).toHaveText(["Copy path"])
})

test("the pager opens its menu from the keyboard and jumps to the last page", async ({ page }) => {
  await page.getByRole("button", { name: "1", exact: true }).focus()
  await page.keyboard.press("Shift+F10")
  // The open panel: a submenu that closed earlier can still be in the page.
  const menu = page.locator("[data-lp-context-menu-panel][data-state=open]")
  await expect(menu).toBeVisible()
  await expect(menu.getByRole("menuitem", { name: "First page" })).toBeDisabled()
  await menu.getByRole("menuitem", { name: "Last page" }).click()
  await expect(page.getByTestId("page")).toHaveText("20")
})

test("the pager's Page size submenu sets the size, and Go to page… goes there", async ({ page }) => {
  const pager = page.getByRole("navigation", { name: "Pagination" })
  let menu = await menuOf(page, pager)
  await menu.getByRole("menuitem", { name: "Page size" }).click()
  await page.getByRole("menuitemradio", { name: "25 per page" }).click()
  await expect(page.getByTestId("page-size")).toHaveText("25")

  menu = await menuOf(page, pager)
  await menu.getByRole("menuitem", { name: "Go to page…" }).click()
  const field = page.getByRole("spinbutton", { name: "Page" })
  await expect(field).toBeFocused()
  await field.fill("7")
  await field.press("Enter")
  await expect(page.getByTestId("page")).toHaveText("7")
  await expect(page.getByRole("button", { name: "7", exact: true })).toBeFocused()
})

test("closable tabs close themselves, the others, or those to the right", async ({ page }) => {
  let menu = await menuOf(page, page.getByRole("tab", { name: "Two" }))
  await menu.getByRole("menuitem", { name: "Close to the right" }).click()
  await expect(page.getByTestId("tabs")).toHaveText("one,two")
  menu = await menuOf(page, page.getByRole("tab", { name: "One" }))
  await menu.getByRole("menuitem", { name: "Close others" }).click()
  await expect(page.getByTestId("tabs")).toHaveText("one")
})

test("a dismissible alert copies its message and dismisses from its menu", async ({ page }) => {
  const menu = await menuOf(page, page.getByTestId("alert"))
  await expect(menu.getByRole("menuitem", { name: "Copy message" })).toBeVisible()
  await menu.getByRole("menuitem", { name: "Dismiss" }).click()
  await expect(page.getByTestId("alert")).toHaveCount(0)
})

test("a stepper bound with v-model:current goes to a step and starts over", async ({ page }) => {
  let menu = await menuOf(page, page.getByTestId("stepper"))
  await menu.getByRole("menuitem", { name: "Go to step" }).click()
  await page.getByRole("menuitemradio", { name: "3. Pay" }).click()
  await expect(page.getByTestId("step")).toHaveText("2")
  menu = await menuOf(page, page.getByTestId("stepper"))
  await menu.getByRole("menuitem", { name: "Start over" }).click()
  await expect(page.getByTestId("step")).toHaveText("0")
})

test("Shift+right-click still shows the browser's own menu", async ({ page }) => {
  await page.getByTestId("link").click({ button: "right", modifiers: ["Shift"] })
  await expect(page.getByRole("menu")).toHaveCount(0)
})

test("a stepper on a phone does not widen the page with its folded steps' screen-reader text", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto("/tests/browser/?scenario=nav-menus")
  const stepper = page.getByTestId("stepper")
  await expect(stepper).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

test("vertical tabs stack in a column beside the panel, move with Up and Down, and turn into a strip on a phone", async ({ page }) => {
  const root = page.getByTestId("vertical-tabs")
  const list = root.getByRole("tablist", { name: "Branches" })
  await expect(list).toHaveAttribute("aria-orientation", "vertical")
  const tabs = list.getByRole("tab")
  const [a, b] = [(await tabs.nth(0).boundingBox())!, (await tabs.nth(1).boundingBox())!]
  expect(Math.abs(a.x - b.x)).toBeLessThan(1)
  expect(b.y).toBeGreaterThan(a.y + a.height - 1)
  const panel = (await page.getByTestId("section-panel").boundingBox())!
  expect(panel.x).toBeGreaterThan(a.x + a.width)
  const marker = list.locator("[data-part=indicator]")
  await expect(marker).toHaveCount(1)
  const badgeEnd = await tabs.nth(0).evaluate((tab) => tab.getBoundingClientRect().right - tab.querySelector("[data-part=badge]")!.getBoundingClientRect().right)
  expect(badgeEnd).toBeLessThan(16)

  await tabs.nth(0).focus()
  await page.keyboard.press("ArrowDown")
  await expect(tabs.nth(1)).toBeFocused()
  await expect(page.getByTestId("section-panel")).toHaveText("events")
  await page.keyboard.press("End")
  await expect(page.getByTestId("section-panel")).toHaveText("media")
  await expect.poll(async () => {
    const [m, t] = await Promise.all([marker.boundingBox(), tabs.nth(2).boundingBox()])
    return Math.abs(m!.y - t!.y)
  }).toBeLessThan(2)

  await page.setViewportSize({ width: 400, height: 800 })
  await expect(list).toHaveAttribute("aria-orientation", "horizontal")
  const [c, d] = [(await tabs.nth(0).boundingBox())!, (await tabs.nth(1).boundingBox())!]
  expect(Math.abs(c.y - d.y)).toBeLessThan(1)
  expect(d.x).toBeGreaterThan(c.x)
})

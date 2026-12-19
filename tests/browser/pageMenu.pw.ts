import { expect, test } from "./fixtures"
import type { Locator, Page } from "@playwright/test"

/*
 * The app-level right-click policy (LpPageMenu, LpAppShell's `nativeMenu`).
 * Whether the browser would have shown its own menu is read off the trusted
 * contextmenu event itself: its `defaultPrevented` after dispatch.
 */

async function open(page: Page, policy: string, via = "prop") {
  await page.goto(`/tests/browser/?scenario=page-menu&policy=${policy}&via=${via}`)
  await expect(page.locator("#plain")).toBeVisible()
  await page.evaluate(() => {
    const w = window as Window & { lastMenu?: MouseEvent }
    window.addEventListener("contextmenu", (event) => (w.lastMenu = event), true)
  })
}

const SHIFT_SUPPRESSED = "Firefox keeps Shift+right-click for its own menu and dispatches no contextmenu event to the page, so nothing on the page can answer it"

async function rightClick(page: Page, target: Locator, shift = false) {
  test.skip(shift && page.context().browser()?.browserType().name() === "firefox", SHIFT_SUPPRESSED)
  await target.click({ button: "right", modifiers: shift ? ["Shift"] : [] })
}

const browserMenuShown = (page: Page) =>
  page.evaluate(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50))
    const event = (window as Window & { lastMenu?: MouseEvent }).lastMenu
    return event ? !event.defaultPrevented : null
  })

const menu = (page: Page) => page.getByRole("menu")
const item = (page: Page, name: string) => page.getByRole("menuitem", { name, exact: false })

test("off: a right-click on plain text opens the page menu with the app's items, never the browser's", async ({ page }) => {
  await open(page, "off")
  await rightClick(page, page.locator("#plain"))
  await expect(item(page, "Back")).toBeVisible()
  await expect(item(page, "Reload")).toBeVisible()
  await expect(item(page, "Copy page link")).toBeVisible()
  await expect(item(page, "Open palette")).toBeVisible()
  expect(await browserMenuShown(page)).toBe(false)
  await item(page, "Open palette").click()
  await expect(page.locator("#said")).toHaveText("palette")
})

test("off: an empty area gets the page menu too, and so does a Shift+right-click", async ({ page }) => {
  await open(page, "off")
  await rightClick(page, page.locator("#empty"), true)
  await expect(item(page, "Forward")).toBeVisible()
  expect(await browserMenuShown(page)).toBe(false)
})

test("off: Shift+right-click on an element with its own menu opens that menu", async ({ page }) => {
  await open(page, "off")
  await rightClick(page, page.locator("#own"), true)
  await expect(item(page, "Own action")).toBeVisible()
  await expect(item(page, "Back")).toHaveCount(0)
})

test("off: a kit text field keeps its field menu, a raw one gets the same", async ({ page }) => {
  await open(page, "off")
  await rightClick(page, page.getByLabel("Kit"))
  await expect(item(page, "Paste")).toBeVisible()
  await expect(item(page, "Back")).toHaveCount(0)
  expect(await browserMenuShown(page)).toBe(false)
  await page.keyboard.press("Escape")
  await expect(menu(page)).toHaveCount(0)
  await rightClick(page, page.getByLabel("Raw"))
  await expect(item(page, "Cut")).toBeVisible()
  await expect(item(page, "Select all")).toBeVisible()
  await expect(item(page, "Open palette")).toBeVisible()
  expect(await browserMenuShown(page)).toBe(false)
})

test("off: a link and a picture get kit menus of their own", async ({ page }) => {
  await open(page, "off")
  await rightClick(page, page.locator("#link"))
  await expect(item(page, "Open in new tab")).toBeVisible()
  await expect(item(page, "Copy link")).toBeVisible()
  expect(await browserMenuShown(page)).toBe(false)
  await page.keyboard.press("Escape")
  await expect(menu(page)).toHaveCount(0)
  await rightClick(page, page.locator("#pic"))
  await expect(item(page, "Copy image address")).toBeVisible()
  await expect(item(page, "Open image in new tab")).toBeVisible()
  expect(await browserMenuShown(page)).toBe(false)
})

test("off: selected text gets Copy instead of the navigation", async ({ page }) => {
  await open(page, "off")
  await page.locator("#plain").selectText()
  await rightClick(page, page.locator("#plain"))
  await expect(item(page, "Copy").first()).toBeVisible()
  await expect(item(page, "Copy page link")).toHaveCount(0)
  await expect(item(page, "Back")).toHaveCount(0)
})

test("off: an element marked data-lp-native-menu keeps the browser's menu", async ({ page }) => {
  await open(page, "off")
  await rightClick(page, page.locator("#native"))
  expect(await browserMenuShown(page)).toBe(true)
  await expect(menu(page)).toHaveCount(0)
})

test("off from lpConfig: the policy comes from the config when the prop is unset", async ({ page }) => {
  await open(page, "off", "config")
  await rightClick(page, page.locator("#plain"), true)
  await expect(item(page, "Back")).toBeVisible()
  expect(await browserMenuShown(page)).toBe(false)
})

test("fallback: the page menu answers, Shift+right-click still reaches the browser", async ({ page }) => {
  await open(page, "fallback")
  await rightClick(page, page.locator("#plain"))
  await expect(item(page, "Back")).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(menu(page)).toHaveCount(0)
  await rightClick(page, page.locator("#plain"), true)
  expect(await browserMenuShown(page)).toBe(true)
  await expect(menu(page)).toHaveCount(0)
})

test("allow: nothing changes, plain text keeps the browser's menu", async ({ page }) => {
  await open(page, "allow")
  await rightClick(page, page.locator("#plain"))
  expect(await browserMenuShown(page)).toBe(true)
  await expect(menu(page)).toHaveCount(0)
})

test("LpAppShell's nativeMenu mounts the page menu with its pageMenuItems", async ({ page }) => {
  await open(page, "off", "shell")
  await rightClick(page, page.locator("#plain"), true)
  await expect(item(page, "Reload")).toBeVisible()
  await expect(item(page, "Open palette")).toBeVisible()
  expect(await browserMenuShown(page)).toBe(false)
})

test("a right-click while another menu is open goes to the element under the pointer, not the page", async ({ page }) => {
  await open(page, "off")
  await rightClick(page, page.locator("#own"))
  await expect(menu(page).getByText("Own action")).toBeVisible()
  const box = (await page.locator("#other").boundingBox())!
  await page.mouse.click(box.x + 10, box.y + box.height / 2, { button: "right" })
  await expect(menu(page).getByText("Other action")).toBeVisible()
  await expect(page.getByText("Reload")).toHaveCount(0)
})

import type { Page } from "@playwright/test"
import { expect, test } from "./fixtures"

/*
 * LpConfigForm: edits tracked against the file and keyed by path, reset to
 * default, the filter and its "/" key, the row's right-click menu (and
 * Shift+F10 from inside a row), and what a row says about its value.
 */

const open = (page: Page) => page.goto("/tests/browser/?scenario=config-form")
const row = (page: Page, key: string) => page.locator(`[data-config-key="${key}"]`)
const values = (page: Page) => page.getByTestId("values")
const log = (page: Page) => page.getByTestId("log")

test("an edit is counted and recorded by path; editing it back takes it out again", async ({ page }) => {
  await open(page)
  const input = row(page, "max-players").locator('input[data-part="input"]')
  await input.fill("30")
  await input.press("Enter")
  await expect(values(page)).toHaveText('{"[\\"max-players\\"]":30}')
  await expect(row(page, "max-players")).toHaveAttribute("data-changed", "")
  await expect(page.locator("[data-config-changed]")).toHaveText("1 changed")
  await expect(log(page)).toContainText('change ["max-players"] 30')

  await input.fill("20")
  await input.press("Enter")
  await expect(values(page)).toHaveText("{}")
  await expect(row(page, "max-players")).not.toHaveAttribute("data-changed", "")
  await expect(page.locator("[data-config-changed]")).toHaveCount(0)
})

test("a path whose segment holds a dot is its own key in the record", async ({ page }) => {
  await open(page)
  const seed = row(page, "worlds.my.world.seed")
  await seed.getByRole("textbox").fill("7")
  await expect(values(page)).toHaveText('{"[\\"worlds\\",\\"my.world\\",\\"seed\\"]":"7"}')
})

test("modified shows a mark and a reset button that puts the default back; Reset all drops every edit", async ({ page }) => {
  await open(page)
  const view = row(page, "view-distance")
  await expect(view.locator("[data-config-modified]")).toBeVisible()
  await view.getByRole("button", { name: "Reset to default (10)" }).click()
  await expect(values(page)).toHaveText('{"[\\"view-distance\\"]":10}')
  await expect(log(page)).toContainText('reset ["view-distance"]')
  await expect(view.locator("[data-config-modified]")).toHaveCount(0)
  await expect(view.getByRole("button", { name: /Reset to default/ })).toHaveCount(0)

  await row(page, "pvp").getByRole("switch").click()
  await expect(page.locator("[data-config-changed]")).toHaveText("2 changed")
  await page.getByRole("button", { name: "Reset all" }).click()
  await expect(values(page)).toHaveText("{}")
  await expect(row(page, "pvp").getByRole("switch")).toHaveAttribute("aria-checked", "true")
})

test("the reset button is a Tab stop beside the field's control", async ({ page }) => {
  await open(page)
  const view = row(page, "view-distance")
  const reset = view.getByRole("button", { name: "Reset to default (10)" })
  await view.locator('input[data-part="input"]').focus()
  // It sits on the label's line, before the control (and its steppers) in the tab order.
  for (let i = 0; i < 4 && !(await reset.evaluate((el) => el === el.ownerDocument.activeElement)); i++) await page.keyboard.press("Shift+Tab")
  await expect(reset).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(values(page)).toHaveText('{"[\\"view-distance\\"]":10}')
})

test("a pattern mismatch shows through the form field and marks the input invalid", async ({ page }) => {
  await open(page)
  const motd = row(page, "motd")
  await motd.getByRole("textbox").fill("Hello 123")
  await expect(motd.locator('[data-part="error"]')).toHaveText("Does not match the expected format")
  await expect(motd.getByRole("textbox")).toHaveAttribute("aria-invalid", "true")
})

test("\"/\" goes to the filter; it matches key, name and description, marks the matches, and says when nothing does", async ({ page }) => {
  await open(page)
  await page.locator("body").click({ position: { x: 2, y: 2 } })
  await page.keyboard.press("/")
  const filter = page.getByRole("searchbox", { name: "Filter settings" })
  await expect(filter).toBeFocused()
  await filter.fill("chunks")
  await expect(page.locator("[data-config-row]")).toHaveCount(1)
  await expect(row(page, "view-distance").locator("mark")).toHaveText(["chunks"])

  await filter.fill("key-11")
  // The Bulk section is closed while browsing; a match opens it.
  await expect(page.locator("[data-config-row]")).toHaveCount(11)
  await expect(page.locator('[data-config-section="Bulk"] [data-config-row]').first()).toBeVisible()

  await filter.fill("no such setting")
  await expect(page.locator("[data-config-row]")).toHaveCount(0)
  await expect(page.getByText("No settings match “no such setting”")).toBeVisible()

  // Typing "/" inside a field is text, not the shortcut.
  await filter.fill("")
  await row(page, "motd").getByRole("textbox").focus()
  await page.keyboard.press("End")
  await page.keyboard.press("/")
  await expect(row(page, "motd").getByRole("textbox")).toHaveValue("Hello/")
})

test("a long section folds shut by default and renders its rows in steps", async ({ page }) => {
  await open(page)
  const bulk = page.locator('[data-config-section="Bulk"]')
  await expect(bulk.locator("[data-config-row]")).toHaveCount(0)
  await bulk.getByRole("button", { name: /Bulk/ }).click()
  await expect(bulk.locator("[data-config-row]").first()).toBeVisible()
  const count = await bulk.locator("[data-config-row]").count()
  expect(count).toBeLessThan(120)
  await bulk.locator('[data-part="more"]').scrollIntoViewIfNeeded()
  await expect.poll(() => bulk.locator("[data-config-row]").count()).toBeGreaterThan(count)
})

test("right-click on a row: Copy key, Copy value, Reset to default", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"])
  await open(page)
  const view = row(page, "view-distance")
  await view.locator('[data-part="key"]').click({ button: "right" })
  const menu = page.getByRole("menu")
  await expect(menu.getByRole("menuitem")).toHaveText(["Copy key", "Copy value", "Reset to default"])
  await menu.getByRole("menuitem", { name: "Copy key" }).click()
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe("view-distance")

  await view.locator('[data-part="name"]').click({ button: "right" })
  await page.getByRole("menu").getByRole("menuitem", { name: "Reset to default" }).click()
  await expect(values(page)).toHaveText('{"[\\"view-distance\\"]":10}')
})

test("Shift+F10 on a switch opens the row's menu, not the switch's", async ({ page }) => {
  await open(page)
  await row(page, "pvp").getByRole("switch").focus()
  await page.keyboard.press("Shift+F10")
  await expect(page.getByRole("menu").getByRole("menuitem", { name: "Copy key" })).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(row(page, "pvp").getByRole("switch")).toBeFocused()
})

test("a managed field is read-only, says where it is set, links there, and its menu opens it", async ({ page }) => {
  await open(page)
  const port = row(page, "server-port")
  await expect(port.locator('input[data-part="input"]')).toBeDisabled()
  const badge = port.locator("a[data-config-managed]")
  await expect(badge).toHaveText("Set in Settings")
  await expect(badge).toHaveAttribute("href", "#settings")
  await badge.hover()
  await expect(page.locator("[data-lp-tooltip]", { hasText: "Assigned by the panel." })).toBeVisible()

  await port.locator('[data-part="key"]').click({ button: "right" })
  const menu = page.getByRole("menu")
  await expect(menu.getByRole("menuitem", { name: "Reset to default" })).toBeDisabled()
  await menu.getByRole("menuitem", { name: "Open where it is set" }).click()
  await expect(page).toHaveURL(/#settings$/)
})

test("a secret is masked, read-only, never in the page, and its menu does not copy it", async ({ page }) => {
  await open(page)
  const secret = row(page, "forwarding-secret")
  const input = secret.getByRole("textbox", { name: "Hidden" })
  await expect(input).toBeDisabled()
  await expect(input).toHaveValue("••••••••")
  expect(await page.content()).not.toContain("s3cr3t-value")
  await secret.locator('[data-part="key"]').click({ button: "right" })
  await expect(page.getByRole("menu").getByRole("menuitem", { name: "Copy value" })).toBeDisabled()
})

test("a row says when the value in force differs, when it applies, and where the description is from", async ({ page }) => {
  await open(page)
  const view = row(page, "view-distance")
  await expect(view.locator('[data-part="effective"]')).toHaveText("In force: 10 — differs from the file")
  await expect(view.locator('[data-part="source"]')).toHaveText("Source: Example docs · CC BY-SA 4.0 · version 1.21")
  await expect(view.locator('[data-part="source"] a')).toHaveAttribute("href", "https://example.com/docs")
  await view.locator("[data-config-machine]").hover()
  await expect(page.locator("[data-lp-tooltip]", { hasText: "Original: Sets the view distance." })).toBeVisible()
  await expect(row(page, "max-players").locator('[data-config-apply="restart"]')).toHaveText("At next start")
  await expect(row(page, "pvp").locator('[data-config-apply="live"]')).toHaveText("Applies now")
})

test("lists, maps and unknown keys edit through the kit's controls and keep their types", async ({ page }) => {
  await open(page)
  const commands = row(page, "commands").getByRole("textbox")
  await commands.fill("spawn")
  await commands.press("Enter")
  await expect(values(page)).toHaveText('{"[\\"commands\\"]":["help","spawn"]}')

  await row(page, "secrets").getByRole("textbox", { name: "Value" }).first().fill("xyz")
  await expect(values(page)).toContainText('"[\\"secrets\\"]":{"velocity":"xyz"}')

  await row(page, "odd-flag").getByRole("textbox").fill("off")
  await expect(values(page)).toContainText('"[\\"odd-flag\\"]":"off"')
})

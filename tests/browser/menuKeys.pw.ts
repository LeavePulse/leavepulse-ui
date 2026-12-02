import type { Page } from "@playwright/test"
import { expect, test } from "./fixtures"

/*
 * Menus on things that had nothing to focus: Tab now lands on them, and
 * Shift+F10 (or the menu key) opens the menu with its items.
 */
test.beforeEach(async ({ page }) => page.goto("/tests/browser/?scenario=menu-keys"))

const panel = (page: Page) => page.locator("[data-lp-context-menu-panel]")

/* Tab from the button before `testid`, expect the focus on `target`, open its menu from the keyboard. */
async function menuFromKeys(page: Page, before: string, target: ReturnType<Page["getByTestId"]>, key = "Shift+F10") {
  await page.getByTestId(before).focus()
  await page.keyboard.press("Tab")
  await expect(target).toBeFocused()
  await page.keyboard.press(key)
  await expect(panel(page)).toBeVisible()
  return panel(page)
}

test("an avatar with a menu is a named Tab stop; one without is not", async ({ page }) => {
  const avatar = page.getByTestId("avatar")
  await expect(avatar).toHaveAttribute("role", "img")
  await expect(avatar).toHaveAccessibleName("Grace Hopper")
  const menu = await menuFromKeys(page, "before-avatar", avatar)
  await menu.getByRole("menuitem", { name: "View profile" }).click()
  await expect(page.getByTestId("picked")).toHaveText("profile")
  await expect(page.getByTestId("avatar-plain")).not.toHaveAttribute("tabindex", /.*/)
})

// Vue does not run a directive on a component whose root is a fragment (the menu's), so v-hint never reaches
// the element: see docs/flaws.md.
test.fixme("v-hint lands on the avatar and the card even when they carry a menu", async ({ page }) => {
  await expect(page.getByTestId("avatar")).toHaveAttribute("data-hint", "people.ada")
  await expect(page.getByTestId("card")).toHaveAttribute("data-hint", "cards.server")
})

test("a face in an avatar group opens its menu by the menu key", async ({ page }) => {
  const face = page.getByTestId("group").getByRole("img", { name: "Ada Lovelace" })
  const menu = await menuFromKeys(page, "before-group", face, "ContextMenu")
  await expect(menu.getByRole("menuitem", { name: "Message Ada" })).toBeVisible()
})

test("a card of plain text with a menu is a Tab stop; Shift+F10 opens the menu and an item runs", async ({ page }) => {
  const card = page.getByTestId("card")
  await expect(card).toHaveAccessibleName("Server one")
  const menu = await menuFromKeys(page, "before-card", card)
  await menu.getByRole("menuitem", { name: "Restart server" }).click()
  await expect(page.getByTestId("picked")).toHaveText("restart")
  await expect(page.getByTestId("card-plain")).not.toHaveAttribute("tabindex", /.*/)
})

test("a context meter without its legend takes the stop and opens its menu", async ({ page }) => {
  const meter = page.getByTestId("meter").getByRole("meter")
  const menu = await menuFromKeys(page, "before-meter", meter)
  await expect(menu.getByRole("menuitem", { name: "Copy breakdown" })).toBeVisible()
})

test("plain bar rows with an item menu are Tab stops, each with its own menu", async ({ page }) => {
  const rows = page.getByTestId("bars").locator("[data-part=label]")
  let menu = await menuFromKeys(page, "before-bars", rows.first())
  await expect(menu.getByRole("menuitem", { name: "Inspect alpha" })).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(panel(page)).toHaveCount(0)
  await page.keyboard.press("Tab")
  await expect(rows.nth(1)).toBeFocused()
  await page.keyboard.press("Shift+F10")
  menu = panel(page)
  await menu.getByRole("menuitem", { name: "Inspect beta" }).click()
  await expect(page.getByTestId("picked")).toHaveText("inspect beta")
})

test("a short diff with no gap button and no switch focuses its body for the menu", async ({ page }) => {
  const body = page.getByTestId("diff").locator("[data-part=body]")
  const menu = await menuFromKeys(page, "before-diff", body)
  await expect(menu.getByRole("menuitem", { name: "Copy before" })).toBeVisible()
  // No view switch on this diff, so no "Split" item either.
  await expect(menu.getByRole("menuitem", { name: "Show all lines" })).toBeVisible()
})

test("a terminal with no command to copy is a Tab stop of its own", async ({ page }) => {
  const terminal = page.getByTestId("terminal")
  await expect(terminal).toHaveAccessibleName("Terminal")
  const menu = await menuFromKeys(page, "before-terminal", terminal)
  await expect(menu.getByRole("menuitem", { name: "Play again" })).toBeVisible()
})

test("Shift+F10 in the palette's filter opens the highlighted row's actions", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=context-palette")
  await page.getByRole("button", { name: "Open contextual palette", exact: true }).click()
  const input = page.getByRole("combobox").first()
  await input.fill("@Ada")
  await input.press("Shift+F10")
  // The actions mode, not a menu over the field: the browser's own menu stays shut.
  await page.getByRole("option", { name: /Copy user ID/ }).click()
  await expect(page.getByRole("status", { name: "Picked action" })).toHaveText("ada")
})

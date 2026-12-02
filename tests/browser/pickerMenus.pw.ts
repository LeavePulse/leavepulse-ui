import type { Locator, Page } from "@playwright/test"
import { expect, test } from "./fixtures"

/* Right-click a target and read the menu that opens (its panel loads on first use). */
async function menuOf(page: Page, target: Locator) {
  await target.click({ button: "right" })
  const menu = page.getByRole("menu")
  await expect(menu).toBeVisible()
  return menu
}

test.beforeEach(async ({ page }) => {
  await page.goto("/tests/browser/?scenario=picker-menus")
})

test("checkbox: Toggle and Reset from its menu, and Shift+F10 opens it", async ({ page }) => {
  const box = page.getByRole("checkbox", { name: "Agree" })
  let menu = await menuOf(page, box)
  await menu.getByRole("menuitem", { name: "Toggle" }).click()
  await expect(page.getByTestId("agreed")).toHaveText("true")

  await box.focus()
  await page.keyboard.press("Shift+F10")
  menu = page.getByRole("menu")
  await expect(menu).toBeVisible()
  await menu.getByRole("menuitem", { name: "Reset to default" }).click()
  await expect(page.getByTestId("agreed")).toHaveText("false")
  await expect(box).toBeFocused()
})

test("slider: the bounds and Reset, with the right press not moving the thumb", async ({ page }) => {
  const thumb = page.getByRole("slider", { name: "Volume" })
  const menu = await menuOf(page, thumb)
  await expect(page.getByTestId("volume")).toHaveText("40")
  await expect(menu.getByRole("menuitem", { name: /^Copy/ })).toBeVisible()
  await menu.getByRole("menuitem", { name: /Set to maximum/ }).click()
  await expect(page.getByTestId("volume")).toHaveText("100")

  await thumb.focus()
  await page.keyboard.press("Shift+F10")
  await page.getByRole("menu").getByRole("menuitem", { name: "Reset to default" }).click()
  await expect(page.getByTestId("volume")).toHaveText("50")
})

test("select: copy, and Reset back to its default", async ({ page }) => {
  const menu = await menuOf(page, page.locator("[aria-label=Fruit] [data-part=trigger]"))
  await expect(menu.getByRole("menuitem", { name: "Copy name" })).toBeVisible()
  await expect(menu.getByRole("menuitem", { name: "Copy value" })).toBeVisible()
  await menu.getByRole("menuitem", { name: "Reset to default" }).click()
  await expect(page.getByTestId("fruit")).toHaveText("apple")
})

test("repeater: a row's menu moves, duplicates and removes it", async ({ page }) => {
  const rows = page.getByTestId("row")
  let menu = await menuOf(page, rows.first())
  await expect(menu.getByRole("menuitem", { name: "Move up" })).toBeDisabled()
  await menu.getByRole("menuitem", { name: "Move down" }).click()
  await expect(rows).toHaveText(["Two", "One"])

  menu = await menuOf(page, rows.first())
  await menu.getByRole("menuitem", { name: "Duplicate" }).click()
  await expect(rows).toHaveText(["Two", "Two", "One"])

  menu = await menuOf(page, rows.last())
  await menu.getByRole("menuitem", { name: /Remove/ }).click()
  await expect(rows).toHaveText(["Two", "Two"])

  menu = await menuOf(page, page.locator("[data-lp-repeater] [data-part=header]"))
  await expect(menu.getByRole("menuitem", { name: "Duplicate" })).toHaveCount(0)
  await menu.getByRole("menuitem", { name: "Add item" }).click()
  await expect(rows).toHaveCount(3)
})

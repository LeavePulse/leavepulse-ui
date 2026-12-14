import { expect, test } from "./fixtures"

/*
 * Right-click menus on the display components: built on LpContextMenu, built
 * when they open, reachable with Shift+F10 on a focused element.
 */
test.beforeEach(async ({ page }) => page.goto("/tests/browser/?scenario=display-menus"))

const menu = (page: import("@playwright/test").Page) => page.locator("[data-lp-context-menu-panel]")

test("table: a cell's right-click keeps the app's row items and adds Copy cell and the row copies", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"])
  const cell = page.getByTestId("table").getByRole("cell", { name: "Survival" })
  await cell.click({ button: "right" })
  await expect(menu(page).getByRole("menuitem")).toHaveText(["Restart", "Copy cell", "Copy row", "Copy row as TSV", "Copy row as JSON", /Columns/])
  await menu(page).getByRole("menuitem", { name: "Copy row as TSV" }).click()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("Survival\t40\toffline")
  await cell.click({ button: "right" })
  await menu(page).getByRole("menuitem", { name: "Restart" }).click()
  await expect(page.getByTestId("restarted")).toHaveText("s2")
})

test("table: a row with its own Copy submenu gets the table's copies inside it, edited by rowCopies", async ({ page }) => {
  await page.getByTestId("table-copies").getByRole("cell", { name: "Survival" }).click({ button: "right" })
  await expect(menu(page).getByRole("menuitem")).toHaveText(["Restart", /Copy/, /Columns/])
  await menu(page).getByRole("menuitem", { name: "Copy", exact: true }).hover()
  for (const name of ["Server ID", "Copy cell", "Copy row", "Copy row as TSV", "Copy address"]) {
    await expect(page.getByRole("menuitem", { name, exact: true })).toBeVisible()
  }
  await expect(page.getByRole("menuitem", { name: "Copy row as JSON" })).toHaveCount(0)
  await page.getByRole("menuitem", { name: "Copy address" }).click()
  await expect(page.getByTestId("restarted")).toHaveText("addr:s2")
})

test("table: a status in a row leaves the right-click to the row", async ({ page }) => {
  await page.getByTestId("table").locator("[data-lp-status]").first().click({ button: "right" })
  await expect(menu(page).getByRole("menuitem", { name: "Copy cell" })).toBeVisible()
  await expect(menu(page).getByRole("menuitem", { name: "Restart" })).toBeVisible()
})

test("table: Shift+F10 on a focused row opens the row's menu without a cell", async ({ page }) => {
  await page.getByTestId("table").getByRole("cell", { name: "Lobby" }).click()
  await page.keyboard.press("Shift+F10")
  await expect(menu(page).getByRole("menuitem", { name: "Copy row", exact: true })).toBeVisible()
  await expect(menu(page).getByRole("menuitem", { name: "Copy cell" })).toHaveCount(0)
})

test("code block: Copy line names the line under the pointer; Wrap lines switches and reports it", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"])
  const block = page.getByTestId("code")
  await block.locator("[data-line='2']").click({ button: "right" })
  // Wrap lines is a tick-box item (menuitemcheckbox), so every item role is read.
  await expect(menu(page).locator("[role^=menuitem]")).toHaveText(["Copy code", "Copy line 2", "Wrap lines", "Download as sum.ts"])
  await menu(page).getByRole("menuitem", { name: "Copy line 2" }).click()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("const b = 2")
  await block.locator("[data-line='1']").click({ button: "right" })
  await menu(page).getByRole("menuitemcheckbox", { name: "Wrap lines" }).click()
  await expect(page.getByTestId("wrap")).toHaveText("true")
  await expect(block.locator("pre")).toHaveClass(/whitespace-pre-wrap/)
})

test("code block: the code is a Tab stop and Shift+F10 opens its menu", async ({ page }) => {
  await page.getByTestId("code").locator("pre").focus()
  await page.keyboard.press("Shift+F10")
  await expect(menu(page).getByRole("menuitem", { name: "Copy code" })).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(page.getByTestId("code").locator("pre")).toBeFocused()
})

test("pipeline: a failed job offers Retry when it is listened to, under the job's name", async ({ page }) => {
  await page.getByTestId("pipeline").locator("[data-lp-step='1'] [data-part=label]").click({ button: "right" })
  await expect(menu(page)).toContainText("Test")
  await expect(menu(page).getByRole("menuitem")).toHaveText(["Retry", "Copy name", "Copy ID"])
  await menu(page).getByRole("menuitem", { name: "Retry" }).click()
  await expect(page.getByTestId("retried")).toHaveText("test")
})

test("badge: with items of the app's it is a Tab stop, and Shift+F10 opens Copy and the app's item", async ({ page }) => {
  await page.getByTestId("before").focus()
  await page.keyboard.press("Tab")
  // The table and the code come first; walk until the badge has focus.
  const badge = page.getByTestId("badge")
  for (let i = 0; i < 20 && !(await badge.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press("Tab")
  await expect(badge).toBeFocused()
  await page.keyboard.press("Shift+F10")
  await expect(menu(page).getByRole("menuitem")).toHaveText(["Copy", "Tag it"])
  await menu(page).getByRole("menuitem", { name: "Tag it" }).click()
  await expect(page.getByTestId("tagged")).toHaveText("yes")
})

test("pie without a legend: the circle is focusable, named, and Shift+F10 opens Export", async ({ page }) => {
  const circle = page.getByTestId("pie").getByRole("img", { name: /Versions/ })
  await circle.focus()
  await expect(circle).toBeFocused()
  await page.keyboard.press("Shift+F10")
  await expect(menu(page).getByRole("menuitem")).toHaveText(["Export PNG", "Export CSV"])
})

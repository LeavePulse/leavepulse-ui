import { expect, test } from "./fixtures"

/* The `ui` prop, `lpConfig({ ui })` and `data-part`, component by component. */
test.beforeEach(async ({ page }) => {
  await page.goto("/tests/browser/?scenario=parts")
})

test("modal: the instance's ui and class reach their parts, the config's defaults apply, slots replace", async ({ page }) => {
  await page.getByRole("button", { name: "Open modal" }).click()
  const panel = page.getByTestId("modal-panel")
  await expect(panel).toHaveAttribute("data-part", "panel")
  await expect(panel).toHaveClass(/border-4/)
  await expect(panel.locator('[data-part="header"]')).toHaveClass(/border-b/)
  await expect(panel.locator('[data-part="title"]')).toHaveClass(/text-2xl/)
  await expect(panel.locator('[data-part="title"]')).not.toHaveClass(/text-base/)
  await expect(panel.locator('[data-part="footer"]')).toHaveClass(/justify-between/)
  await expect(panel.locator('[data-part="footer"]')).not.toHaveClass(/justify-end/)
  await expect(page.getByRole("dialog", { name: "Parts" })).toHaveAccessibleDescription("With a slot description")
  await page.keyboard.press("Escape")

  await page.getByRole("button", { name: "Open bare" }).click()
  const bare = page.getByRole("dialog", { name: "Bare" })
  await expect(bare.getByText("Own header")).toBeVisible()
  await expect(bare.getByRole("button", { name: "Close" })).toHaveCount(0)
  await bare.getByRole("button", { name: "Done" }).click()
  await expect(bare).toHaveCount(0)
})

test("drawer: class and ui reach the panel and its parts, closable hides the close button", async ({ page }) => {
  await page.getByRole("button", { name: "Open drawer" }).click()
  const panel = page.getByTestId("drawer-panel")
  await expect(panel).toHaveAttribute("data-part", "panel")
  await expect(panel).toHaveClass(/w-\[30rem\]/)
  await expect(panel.locator('[data-part="header"]')).toHaveClass(/border-b/)
  await expect(panel.locator('[data-part="body"]').first()).toHaveClass(/p-8/)
  await expect(panel.getByRole("button", { name: "Close" })).toHaveCount(0)
  await expect(page.getByRole("dialog", { name: "Drawer parts" })).toHaveAccessibleDescription("Described by a slot")
})

test("toaster: position places the viewport, ui reaches each toast's parts, icons swap", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=toaster-parts")
  await page.getByRole("button", { name: "Toast" }).click()
  const viewport = page.locator('[data-part="viewport"]')
  await expect(viewport).toHaveAttribute("data-position", "top-center")
  const box = (await viewport.boundingBox())!
  expect(box.y).toBeLessThan(40)
  const toast = page.locator('[data-part="toast"]')
  await expect(toast).toHaveClass(/rounded-none/)
  await expect(toast.locator('[data-part="title"]')).toHaveClass(/uppercase/)
  await expect(toast.locator('[data-part="action"]')).toHaveText("Undo")
  await expect(toast.locator('[data-part="icon"]')).toHaveAttribute("data-icon", /party-popper/)
})

test("command palette: class and ui reach the dialog and its parts, slots replace rows, groups, the empty state and the footer", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=palette-parts")
  await page.getByRole("button", { name: "Open palette" }).click()
  const dialog = page.locator("[data-lp-command-palette]")
  await expect(dialog).toHaveClass(/border-4/)
  await expect(dialog.locator('[data-part="group"]').first()).toHaveText("— Actions —")
  await expect(dialog.locator('[data-part="item"]').first()).toHaveClass(/py-3/)
  await expect(dialog.getByRole("option", { name: "Deploy" })).toBeVisible()
  await expect(dialog.getByTestId("own-row").first()).toHaveText("Deploy ◀")
  await expect(dialog.getByTestId("own-search-end")).toBeVisible()
  await expect(dialog.locator('[data-part="footer"]')).toHaveCount(0)
  await page.keyboard.type("zzz")
  await expect(dialog.getByTestId("own-empty")).toHaveText("Nothing for “zzz”")
})

test("select: slots draw the pick, the options and the empty list; ui sizes the panel", async ({ page }) => {
  await expect(page.getByTestId("own-selected")).toHaveText("Pro plan")
  await page.getByRole("button", { name: /^Plan/ }).click()
  const panel = page.locator('[data-part="panel"]')
  await expect(panel).toHaveClass(/w-80/)
  await expect(panel.locator('[data-part="list"]')).toHaveClass(/max-h-96/)
  await expect(panel.getByTestId("own-option")).toHaveText(["Free · $0", "Pro · $12 ✓", "Team · $40"])
  await panel.getByRole("option").first().click()
  // The pick rolls over: old and new stand together for a moment, then the new one alone.
  await expect(page.getByTestId("own-selected")).toHaveText(["Free plan"])
  await page.getByRole("button", { name: /^Plan/ }).click()
  await page.keyboard.type("zzz")
  await expect(page.getByTestId("own-select-empty")).toHaveText("No plan “zzz”")
})

test("table: the root class merges, rows take rowClass, columns their own classes, slots replace headers and the empty state", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=table-parts")
  const root = page.locator('[data-lp-table]').first()
  await expect(root).toHaveClass(/gap-8/)
  await expect(root).not.toHaveClass(/gap-3/)
  const rows = root.locator('[data-part="row"]')
  await expect(rows.filter({ hasText: "Deploy" })).toHaveClass(/text-danger/)
  await expect(rows.filter({ hasText: "Build" })).not.toHaveClass(/text-danger/)
  await expect(root.locator('[data-part="headCell"]').filter({ hasText: "Name" })).toHaveClass(/text-brand/)
  await expect(root.locator('[data-part="headCell"]').filter({ hasText: "Status ⓘ" })).toBeVisible()
  const stateCell = rows.first().locator('[data-part="cell"]').nth(1)
  await expect(stateCell).toHaveClass(/font-mono/)
  await expect(stateCell).toHaveClass(/py-1/)
  await expect(page.getByTestId("own-table-empty")).toHaveText("No jobs yet")
})

test("empty state, form field, section and alert: parts, slots and their new options", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=small-parts")
  const empty = page.getByTestId("empty")
  await expect(empty.getByTestId("own-media")).toBeVisible()
  await expect(empty.getByRole("heading", { level: 3, name: "No servers" })).toHaveClass(/text-2xl/)
  await expect(empty).toHaveClass(/items-start/)

  const field = page.getByTestId("field")
  await expect(field).toHaveAttribute("data-layout", "horizontal")
  const label = (await field.locator('[data-part="label"]').boundingBox())!
  const control = (await field.locator('[data-part="control"]').boundingBox())!
  expect(control.x).toBeGreaterThan(label.x + label.width)
  await expect(field.getByTestId("label-end")).toBeVisible()
  await expect(field.getByTestId("own-error")).toHaveText("Taken!")
  await expect(page.getByRole("textbox", { name: "Email" })).toHaveAccessibleDescription("Taken!")

  const section = page.getByTestId("section")
  await expect(section).toHaveClass(/gap-x-10/)
  await expect(section).not.toHaveClass(/gap-x-4/)
  await expect(section.locator('[data-part="title"]')).toHaveClass(/uppercase/)

  const alert = page.getByTestId("alert")
  await expect(alert.getByTestId("own-icon")).toBeVisible()
  await expect(alert.locator('[data-part="body"]')).toHaveClass(/italic/)
  await expect(alert.getByRole("button", { name: "Clean up" })).toBeVisible()
})

test("tabs, dropdown and context menus, autocomplete: parts, placement and slots", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=menu-parts")
  await expect(page.getByTestId("own-tab")).toHaveText(["Alpha •", "Beta"])
  await expect(page.getByRole("tab", { name: "Alpha" })).toHaveClass(/uppercase/)
  await page.getByRole("tab", { name: "Beta" }).click()
  await expect(page.getByTestId("own-tab")).toHaveText(["Alpha", "Beta •"])

  await page.getByRole("button", { name: "Menu" }).click()
  const panel = page.locator("[data-lp-dropdown-menu]")
  await expect(panel).toHaveClass(/w-64/)
  await expect(panel.getByTestId("menu-header")).toBeVisible()
  await expect(panel.getByTestId("own-item")).toHaveText(["» Rename", "» Delete"])
  await expect(panel.locator('[data-part="item"]').first()).toHaveClass(/py-3/)
  const trigger = (await page.getByRole("button", { name: "Menu" }).boundingBox())!
  expect((await panel.boundingBox())!.x).toBeGreaterThan(trigger.x + trigger.width - 1)
  await page.keyboard.press("Escape")

  await page.getByTestId("ctx-target").click({ button: "right" })
  const ctx = page.locator("[data-lp-context-menu-panel]")
  await expect(ctx).toHaveClass(/min-w-80/)
  await expect(ctx.getByTestId("ctx-footer")).toBeVisible()
  await page.keyboard.press("Escape")

  const city = page.getByRole("combobox", { name: "City" })
  await city.fill("v")
  await expect(page.getByTestId("own-city").first()).toContainText("🏙")
  await expect(page.locator('[data-part="panel"]').last()).toHaveClass(/w-96/)
  await city.fill("zzz")
  await expect(page.getByTestId("own-city-empty")).toHaveText("No “zzz”")
})

test("sidebar nav, breadcrumbs, inspector: sections, rows, pill, crumbs and headers take the app's own", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=nav-parts")
  const rail = page.locator("[data-lp-sidebar]")
  await expect(rail.getByTestId("own-section")).toHaveText("★ Main")
  await expect(rail.locator('[data-part="row"]').first()).toHaveClass(/py-3/)
  await expect(rail.locator('[data-part="pill"]')).toHaveClass(/bg-action-soft/)

  await expect(page.getByTestId("own-crumb")).toHaveText(["Home", "Servers", "eu-1 ◂"])
  await expect(page.locator('[data-part="current"]')).toHaveClass(/font-bold/)
  await expect(page.locator('[data-part="separator"]')).toHaveCount(2)

  await expect(page.getByTestId("own-inspector-header")).toBeVisible()
  await expect(page.getByTestId("own-section-title")).toHaveText("Facts:")
})

test("pagination, bottom nav, notification feed, workspace switcher, window: slots and parts", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=rest-parts")
  await expect(page.getByTestId("own-page").filter({ hasText: "[3]" })).toBeVisible()
  await expect(page.locator('[data-part="pill"]').first()).toHaveClass(/bg-action/)
  const bottom = page.locator("[data-lp-bottom-nav]")
  await expect(bottom).toHaveClass(/w-80/)
  await expect(bottom.getByTestId("own-bottom")).toHaveText(["Home!", "Alerts!"])
  await expect(bottom.locator('[data-part="marker"]')).toHaveClass(/bg-action/)
  await expect(page.locator('[data-part="item"][data-lp-notification]')).toHaveClass(/border-l-2/)
  await expect(page.getByTestId("own-notif")).toHaveText("Deploy finished ✉")
  await expect(page.getByTestId("own-ws")).toBeVisible()
  await expect(page.getByTestId("own-titlebar")).toBeVisible()
  await expect(page.locator('[data-part="body"]').filter({ hasText: "Tail" })).toHaveClass(/p-4/)
})

test("a toast swiped toward its side goes past a quarter of its height, a short swipe springs back", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=toaster-parts")
  await page.getByRole("button", { name: "Toast" }).click()
  const toast = page.locator('[data-part="toast"]')
  await expect(toast).toBeVisible()
  await page.waitForTimeout(400)
  const title = (await toast.locator('[data-part="title"]').boundingBox())!
  const box = (await toast.boundingBox())!
  const x = title.x + title.width / 2
  const y = title.y + title.height / 2
  const swipe = async (dy: number) => {
    await page.mouse.move(x, y)
    await page.mouse.down()
    for (let s = 1; s <= 10; s++) {
      await page.mouse.move(x, y + (dy * s) / 10)
      await page.waitForTimeout(30)
    }
    await page.waitForTimeout(150)
    await page.mouse.up()
  }
  await swipe(-box.height * 0.12)
  await page.waitForTimeout(400)
  await expect(toast).toHaveCount(1)
  expect(await toast.evaluate((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).m42)).toBe(0)
  await swipe(-box.height * 0.32) // not above the window, where Firefox under test loses the pointer
  await expect(toast).toHaveCount(0)
})

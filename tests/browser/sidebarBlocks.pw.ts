import { expect, test } from "./fixtures"

const example = (page: import("@playwright/test").Page) => page.frameLocator("iframe").first()

test("the rail without a logo shows the app's name, and the top card and account fold with it", async ({ page }) => {
  await page.goto("/component/sidebar-small-app")
  const frame = example(page)
  const rails = frame.locator("[data-lp-sidebar]")
  const open = rails.first()
  await expect(open.locator("[data-part=header]")).toContainText("Pulse VPN")
  await expect(open.locator("[data-lp-sidebar-card]")).toContainText("Frankfurt")
  await expect(open.locator("[data-lp-sidebar-card]")).not.toHaveAttribute("data-compact")

  const folded = rails.nth(1)
  const card = folded.locator("[data-lp-sidebar-card]")
  await expect(card).toHaveAttribute("data-compact", "true")
  const centre = (box: { x: number; width: number } | null) => (box ? box.x + box.width / 2 : 0)
  const iconAt = centre(await card.locator("[data-part=icon]").boundingBox())
  const rowAt = centre(await folded.locator("[data-lp-nav-row]").first().boundingBox())
  expect(Math.abs(iconAt - rowAt)).toBeLessThan(3)
  await card.hover()
  await expect(frame.locator("[data-lp-tooltip]").first()).toContainText("Protected")
  await expect(folded.locator("[data-lp-sidebar-account]")).toHaveAttribute("aria-label", "Account: Mira Kovač")
})

test("the account menu holds the app's items, help, the waiting update and sign out, the version at its foot", async ({ page }) => {
  await page.goto("/component/sidebar-small-app")
  const frame = example(page)
  await frame.locator("[data-lp-sidebar-account]").first().click()
  const menu = frame.locator("[data-lp-dropdown-menu]")
  await expect(menu.getByRole("menuitem")).toHaveText(["Account", "Settings", "Help", "Restart to update", "Sign out"])
  await expect(menu).toContainText("Version 2.4.1")
  await menu.getByRole("menuitem", { name: "Restart to update" }).click()
  await expect(frame.locator("[data-lp-sidebar-meta]").first().getByText("Update ready")).toHaveCount(0)
})

test("a section's action is a named control beside its heading, and an icon under the group when folded", async ({ page }) => {
  await page.goto("/component/sidebar-small-app")
  const frame = example(page)
  const rails = frame.locator("[data-lp-sidebar]")
  const action = rails.first().getByRole("button", { name: "Add a device", exact: true })
  await rails.first().getByText("Devices", { exact: true }).hover()
  await expect.poll(() => action.evaluate((n) => getComputedStyle(n).opacity)).toBe("1")
  await expect(rails.nth(1).getByRole("button", { name: "Add a device", exact: true })).toBeVisible()
  await expect(rails.first().locator("[data-part=section]").first()).toContainText("3")
})

test("folding the rail eases its width and keeps the account mounted", async ({ page }) => {
  await page.goto("/component/sidebar-small-app")
  const rail = example(page).locator("[data-lp-sidebar]").first()
  const account = rail.locator("[data-lp-sidebar-account]")
  await account.evaluate((n) => ((n as HTMLElement & { __mark?: boolean }).__mark = true))
  await rail.getByRole("button", { name: "Collapse the sidebar", exact: true }).click()
  await expect.poll(() => rail.evaluate((n) => Math.round(n.getBoundingClientRect().width))).toBe(64)
  expect(await account.evaluate((n) => !!(n as HTMLElement & { __mark?: boolean }).__mark)).toBe(true)
  await rail.getByRole("button", { name: "Expand the sidebar", exact: true }).click()
  await expect.poll(() => rail.evaluate((n) => Math.round(n.getBoundingClientRect().width))).toBeGreaterThan(200)
})

import type { Locator, Page } from "@playwright/test"
import { expect, test } from "./fixtures"

/* Right-click a target and read the menu that opens. */
async function menuOf(page: Page, target: Locator) {
  await target.click({ button: "right" })
  const menu = page.getByRole("menu")
  await expect(menu).toBeVisible()
  return menu
}

test("accordion, diff, json view, terminal and checkbox group open their own menus", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=gaps-one")
  let menu = await menuOf(page, page.getByRole("button", { name: "Alpha" }))
  await expect(menu.getByRole("menuitem", { name: "Collapse all" })).toBeVisible()
  await page.keyboard.press("Escape")
  menu = await menuOf(page, page.getByRole("checkbox", { name: "Write" }))
  await menu.getByRole("menuitem", { name: "Select all" }).click()
  await expect(page.getByTestId("perms")).toHaveText("read,write")
  menu = await menuOf(page, page.getByRole("button", { name: "Run", exact: true }))
  await menu.getByRole("menuitem", { name: "Run safely" }).click()
  await expect(page.getByTestId("picked")).toHaveText("safe")

  await page.goto("/tests/browser/?scenario=data-bits")
  menu = await menuOf(page, page.locator("[data-lp-diff] [data-part=header]"))
  await menu.getByRole("menuitem", { name: "Show all lines" }).click()
  await expect(page.locator("[data-lp-diff]").getByRole("button", { name: /unchanged lines/ })).toHaveCount(0)
  menu = await menuOf(page, page.locator('[data-lp-json-view] [data-path="list"] > div').first())
  await menu.getByRole("menuitem", { name: "Expand all" }).click()
  await expect(page.locator('[data-lp-json-view] [data-path="list[0].name"]')).toBeVisible()

  await page.goto("/tests/browser/?scenario=landing-bits")
  menu = await menuOf(page, page.locator("[data-lp-terminal]"))
  await expect(menu.getByRole("menuitem", { name: "Play again" })).toBeVisible()
})

test("upload rows, tree branches, carousel, rating, signature pad and checklist steps have menus", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=upload-bits")
  await page.getByRole("button", { name: "Add files" }).click()
  const slow = page.locator("[data-lp-upload-list] [data-part=row]").filter({ hasText: "slow.dat" })
  await expect(slow).toHaveAttribute("data-status", "uploading", { timeout: 5000 })
  let menu = await menuOf(page, slow)
  await menu.getByRole("menuitem", { name: "Cancel upload of slow.dat" }).click()
  await expect(slow).toHaveAttribute("data-status", "canceled")

  await page.goto("/tests/browser/?scenario=tree-bits")
  await page.getByRole("button", { name: "Region", exact: true }).click()
  menu = await menuOf(page, page.getByRole("treeitem", { name: "Europe" }))
  await menu.getByRole("menuitem", { name: "Expand all" }).click()
  await expect(page.getByRole("treeitem", { name: "Warsaw" })).toBeVisible()

  await page.goto("/tests/browser/?scenario=content-bits")
  menu = await menuOf(page, page.locator("[data-lp-rating]").first())
  await expect(menu.getByRole("menuitem", { name: "Clear rating" })).toBeVisible()
  await page.keyboard.press("Escape")
  menu = await menuOf(page, page.locator("[data-lp-signature-pad]"))
  await expect(menu.getByRole("menuitem", { name: "Clear" })).toBeVisible()
  await page.keyboard.press("Escape")
  menu = await menuOf(page, page.locator("section[data-lp-carousel], [data-lp-carousel]").first())
  await expect(menu.getByRole("menuitem", { name: "Next slide" })).toBeVisible()
  await page.keyboard.press("Escape")

  await page.goto("/tests/browser/?scenario=mobile-bits")
  const firstStep = page.locator("[data-lp-checklist] li").nth(1)
  menu = await menuOf(page, firstStep)
  await expect(menu.getByRole("menuitem", { name: /Mark as/ })).toBeVisible()
})

test("console input's menu copies, clears and brings back a recent command; locale select switches from its menu", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=console-bits")
  const input = page.getByRole("combobox", { name: "Command" })
  await input.fill("list")
  await input.press("Enter")
  await input.fill("tps")
  await input.click({ button: "right" })
  let menu = page.getByRole("menu")
  await expect(menu.getByRole("menuitem", { name: "Copy" })).toBeEnabled()
  await menu.getByRole("menuitem", { name: "Clear", exact: true }).click()
  await expect(input).toHaveValue("")
  await input.click({ button: "right" })
  await page.getByRole("menuitem", { name: "Recent commands" }).hover()
  await page.getByRole("menuitem", { name: "list", exact: true }).click()
  await expect(input).toHaveValue("list")
  await expect(page.getByTestId("sent")).toHaveText("list")

  await page.getByRole("button", { name: /^Language/ }).click({ button: "right" })
  menu = page.getByRole("menu")
  await menu.getByRole("menuitemradio", { name: "Deutsch" }).click()
  await expect(page.getByTestId("lang")).toHaveText("de")
})

test("a menu taller than the room left scrolls, and says so at the edge with more beyond it", async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 160 })
  await page.goto("/tests/browser/?scenario=gaps-one")
  await page.locator("[data-lp-input] input").first().click({ button: "right" })
  const menu = page.locator("[data-lp-context-menu-panel][data-state=open]")
  await expect(menu).toBeVisible()
  expect(await menu.evaluate((m) => m.scrollHeight > m.clientHeight + 1)).toBe(true)
  const start = menu.locator('[data-part="scroll-fade"][data-edge="start"]')
  const end = menu.locator('[data-part="scroll-fade"][data-edge="end"]')
  await expect(start).not.toHaveAttribute("data-more")
  await expect(end).toHaveAttribute("data-more", "")
  await menu.evaluate((m) => (m.scrollTop = m.scrollHeight))
  await expect(start).toHaveAttribute("data-more", "")
  await expect(end).not.toHaveAttribute("data-more")
})

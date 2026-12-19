import { expect, test } from "./fixtures"

test("the rail folds to icons and back", async ({ page }) => {
  await page.goto("/page/appshell")
  const rail = page.getByRole("navigation", { name: "Sidebar" }).nth(1)
  await rail.getByRole("button", { name: "Collapse the sidebar", exact: true }).click()
  await expect.poll(() => rail.evaluate((n) => Math.round(n.getBoundingClientRect().width))).toBe(64)
  await rail.getByRole("button", { name: "Expand the sidebar", exact: true }).click()
  await expect.poll(() => rail.evaluate((n) => Math.round(n.getBoundingClientRect().width))).toBeGreaterThan(200)
})

test("pages under a row open beside their parent without following it", async ({ page }) => {
  await page.goto("/page/appshell")
  const rail = page.getByRole("navigation", { name: "Sidebar" }).nth(1)
  const toggle = rail.getByRole("button", { name: "Show the pages under it", exact: true })
  await toggle.click()
  await expect(toggle).toHaveAttribute("aria-expanded", "true")
  await expect(rail.getByRole("button", { name: "Racks", exact: true })).toBeVisible()
})

test("a pinned row leads the nav until it is unpinned", async ({ page }) => {
  await page.goto("/page/appshell")
  const rail = page.getByRole("navigation", { name: "Sidebar" }).nth(1)
  await rail.getByRole("button", { name: "Settings", exact: true }).click({ button: "right" })
  await page.getByRole("menuitem", { name: "Pin to top", exact: true }).click()
  await expect(rail.getByText("Pinned", { exact: true })).toBeVisible()
  await rail.getByRole("button", { name: "Settings", exact: true }).first().click({ button: "right" })
  await page.getByRole("menuitem", { name: "Unpin", exact: true }).click()
  await expect(rail.getByText("Pinned", { exact: true })).toHaveCount(0)
})

test("arrows walk the rows, open the pages under one and type jumps to a row", async ({ page }) => {
  await page.goto("/page/appshell")
  const rail = page.getByRole("navigation", { name: "Sidebar" }).nth(1)
  await rail.getByRole("button", { name: "Dashboard", exact: true }).focus()
  await page.keyboard.press("ArrowDown")
  await expect(rail.getByRole("button", { name: /^Servers/ })).toBeFocused()
  await page.keyboard.press("ArrowRight")
  await expect(rail.getByRole("button", { name: "Show the pages under it", exact: true })).toHaveAttribute("aria-expanded", "true")
  await page.keyboard.press("ArrowDown")
  await expect(rail.getByRole("button", { name: "Racks", exact: true })).toBeFocused()
  await page.keyboard.press("ArrowLeft")
  await expect(rail.getByRole("button", { name: /^Servers/ })).toBeFocused()
  await page.keyboard.type("te")
  await expect(rail.getByRole("button", { name: /^Team/ })).toBeFocused()
})

test("a click on a folded group opens its pages, not only a rest of the pointer", async ({ page }) => {
  await page.goto("/page/appshell")
  const rail = page.getByRole("navigation", { name: "Sidebar" }).nth(1)
  await rail.getByRole("button", { name: "Collapse the sidebar", exact: true }).click()
  const group = rail.getByRole("button", { name: "Account", exact: true })
  await group.dispatchEvent("click")
  await expect(group).toHaveAttribute("aria-expanded", "true")
  await expect(page.getByRole("button", { name: /^Team/ }).last()).toBeVisible()
  await rail.getByRole("button", { name: "Expand the sidebar", exact: true }).click()
})

test("pins reorder by dragging and from the menu, and a page dragged into the pinned block is pinned there", async ({ page }) => {
  await page.goto("/page/appshell")
  const rail = page.getByRole("navigation", { name: "Sidebar" }).nth(1)
  const pinned = rail.locator("[data-lp-pinned]")
  const names = () => pinned.locator("[data-lp-nav-row]").evaluateAll((rows) => rows.map((r) => r.getAttribute("data-drag-key")))
  const row = (name: string) => rail.getByRole("button", { name, exact: true }).last()

  // Nothing pinned yet: an empty place to drop on opens at the top while a page is held.
  const dashboard = (await row("Dashboard").boundingBox())!
  await page.mouse.move(dashboard.x + 30, dashboard.y + dashboard.height / 2)
  await page.mouse.down()
  await page.mouse.move(dashboard.x + 30, dashboard.y + dashboard.height / 2 + 12, { steps: 4 })
  const place = rail.locator("[data-lp-pin-drop]")
  await expect(place).toBeVisible()
  await expect.poll(async () => (await place.boundingBox())?.height ?? 0).toBeGreaterThan(20)
  const spot = (await place.boundingBox())!
  await page.mouse.move(spot.x + 30, spot.y + spot.height / 2, { steps: 12 })
  await page.mouse.up()
  await expect.poll(names).toHaveLength(1)

  await row("Settings").click({ button: "right" })
  await page.getByRole("menuitem", { name: "Pin to top", exact: true }).click()
  await expect.poll(names).toHaveLength(2)
  const [a, b] = await names()

  // The second pin dragged above the first.
  const top = (await pinned.locator("[data-lp-nav-row]").first().boundingBox())!
  const second = (await pinned.locator("[data-lp-nav-row]").nth(1).boundingBox())!
  await page.mouse.move(second.x + 30, second.y + second.height / 2)
  await page.mouse.down()
  await page.mouse.move(second.x + 30, second.y + second.height / 2 - 8, { steps: 4 })
  await page.mouse.move(top.x + 30, top.y + 3, { steps: 12 })
  await page.mouse.up()
  await expect.poll(names).toEqual([b, a])

  await pinned.locator("[data-lp-nav-row]").first().click({ button: "right" })
  await page.getByRole("menuitem", { name: "Move down", exact: true }).click()
  await expect.poll(names).toEqual([a, b])
})

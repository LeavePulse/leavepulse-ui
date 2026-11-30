import type { Page } from "@playwright/test"
import { expect, test } from "./fixtures"

const box = async (page: Page, selector: string) => (await page.locator(selector).first().boundingBox())!

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
})

test("sidebar (default): the rail beside everything, the header beside the page, the brand in the rail", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=shell-layouts")
  const rail = await box(page, '[data-part="rail"]')
  const header = await box(page, 'header[data-part="header"]')
  expect(rail.x).toBe(0)
  expect(rail.y).toBe(0)
  expect(header.x).toBeGreaterThanOrEqual(rail.width - 1)
  await expect(page.locator('[data-part="rail"]').getByTestId("logo")).toBeVisible()
  // Centred against the whole bar.
  const centre = await box(page, '[data-testid="center"]')
  expect(Math.abs(centre.x + centre.width / 2 - (header.x + header.width / 2))).toBeLessThan(2)
})

test("header-first: the header across the whole width, the rail under it, the brand in the header", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=shell-layouts&layout=header-first")
  const rail = await box(page, '[data-part="rail"]')
  const header = await box(page, 'header[data-part="header"]')
  expect(header.x).toBe(0)
  expect(header.width).toBe(1280)
  expect(rail.y).toBeGreaterThanOrEqual(header.height - 1)
  await expect(page.locator("header").getByTestId("logo")).toBeVisible()
})

test("topbar: no rail, the items are links in the header, the current one marked", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=shell-layouts&layout=topbar")
  await expect(page.locator('[data-lp-app-shell] > [data-part="rail"]')).toBeHidden()
  const nav = page.getByRole("navigation", { name: "Main" })
  await expect(nav.getByRole("button", { name: "Servers" })).toHaveAttribute("aria-current", "page")
  await expect(nav.getByRole("button", { name: "Home" })).not.toHaveAttribute("aria-current", /.*/)
  // On a phone the links give way to the burger and the drawer.
  await page.setViewportSize({ width: 500, height: 800 })
  await expect(nav).toBeHidden()
  await page.getByRole("button", { name: "Open menu" }).click()
  await expect(page.getByRole("dialog").getByRole("button", { name: "Servers" })).toBeVisible()
})

test("side=right: the rail on the right, its border on its left", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=shell-layouts&side=right")
  const rail = await box(page, '[data-part="rail"]')
  expect(rail.x + rail.width).toBeCloseTo(1280, 0)
  await expect(page.locator("[data-lp-sidebar]")).toHaveClass(/border-l/)
})

test("inset: the header and the page stand as one raised card", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=shell-layouts&inset")
  await expect(page.locator('header[data-part="header"]')).toHaveClass(/rounded-t-card/)
  await expect(page.locator("main")).toHaveClass(/rounded-b-card/)
})

test("#sidebar replaces the rail with the app's own", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=shell-layouts&own")
  await expect(page.getByTestId("own-rail")).toBeVisible()
  await expect(page.locator("[data-lp-sidebar]")).toHaveCount(0)
})

test("LpShell parts: placed by area whatever their order, header across, sidebar and aside in view as the window scrolls", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=shell-parts")
  await expect(page.getByTestId("frame")).toHaveClass(/bg-surface-soft/)
  const header = await box(page, '[data-testid="header"]')
  const sidebar = await box(page, '[data-testid="sidebar"]')
  const main = await box(page, '[data-testid="main"]')
  const aside = await box(page, '[data-testid="aside"]')
  expect(header.y).toBe(0)
  expect(header.width).toBe(1280)
  expect(sidebar.x).toBe(0)
  expect(sidebar.y).toBeGreaterThanOrEqual(header.height - 1)
  expect(main.x).toBeGreaterThanOrEqual(sidebar.width - 1)
  expect(aside.x).toBeGreaterThan(main.x)
  await page.mouse.wheel(0, 1500)
  await expect.poll(async () => (await box(page, '[data-testid="header"]')).y).toBe(0)
  expect((await box(page, '[data-testid="sidebar"]')).y).toBeCloseTo(header.height, 0)
  expect((await box(page, '[data-testid="aside"]')).y).toBeCloseTo(header.height, 0)
})

test("LpShell parts: side=right puts the sidebar on the right, with no errors", async ({ page }) => {
  const errors: string[] = []
  page.on("pageerror", (e) => errors.push(e.message))
  await page.goto("/tests/browser/?scenario=shell-parts&side=right")
  const sidebar = await box(page, '[data-testid="sidebar"]')
  expect(sidebar.x + sidebar.width).toBeCloseTo(1280, 0)
  expect(errors).toEqual([])
})

test("topbar: a disabled item cannot be used, a group opens its pages in a panel", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=shell-layouts&layout=topbar")
  const nav = page.getByRole("navigation", { name: "Main" })
  await expect(nav.getByRole("button", { name: "Billing" })).toBeDisabled()
  await nav.getByRole("button", { name: "Admin" }).click()
  const panel = page.getByRole("navigation", { name: "Admin" })
  await expect(panel.getByRole("button", { name: "Audit log" })).toBeVisible()
})

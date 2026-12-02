import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => page.goto("/tests/browser/?scenario=catalog"))

const list = (page: import("@playwright/test").Page) => page.getByTestId("results")
const items = (page: import("@playwright/test").Page) => list(page).locator("[data-lp-catalog-item]")

test("result list: / focuses the search, the query is sent after the pause", async ({ page }) => {
  const search = list(page).getByRole("searchbox")
  await page.locator("body").click({ position: { x: 2, y: 2 } })
  await page.keyboard.press("/")
  await expect(search).toBeFocused()
  await search.pressSequentially("lens")
  await expect(page.getByTestId("query")).toHaveText("lens")
  await expect(items(page).first()).toContainText("GitLens")
})

test("result list: one Tab stop, arrows walk, up from the top returns to the search, past the end asks for more", async ({ page }) => {
  const search = list(page).getByRole("searchbox")
  await search.focus()
  await page.keyboard.press("ArrowDown")
  await expect(items(page).first()).toBeFocused()
  await expect(list(page).locator("[data-lp-catalog-item][tabindex='0']")).toHaveCount(1)
  await page.keyboard.press("End")
  await expect(items(page).last()).toBeFocused()
  await page.keyboard.press("ArrowDown")
  await expect(page.getByTestId("log")).toHaveText("more")
  await page.keyboard.press("Home")
  await page.keyboard.press("ArrowUp")
  await expect(search).toBeFocused()
})

test("catalog item: Enter opens, Space toggles, the toggle reads Added", async ({ page }) => {
  await list(page).getByRole("searchbox").focus()
  await page.keyboard.press("ArrowDown")
  await page.keyboard.press("Enter")
  await expect(page.getByTestId("log")).toHaveText("open ext-0")
  await page.keyboard.press(" ")
  await expect(page.getByTestId("log")).toHaveText("add ext-0")
  await expect(items(page).first().locator("[data-lp-catalog-toggle]")).toHaveText(/Added/)
})

test("catalog item: unavailable keeps Add a Tab stop that says why, and adds nothing", async ({ page }) => {
  const live = list(page).locator("[data-lp-catalog-item][data-unavailable]").first()
  const add = live.getByRole("button", { name: "Add" })
  await expect(add).toHaveAttribute("aria-disabled", "true")
  await add.focus()
  await expect(page.locator("[data-lp-tooltip]", { hasText: "Needs a signed-in account" })).toBeVisible()
  await add.click({ force: true })
  await expect(page.getByTestId("log")).toHaveText("")
})

test("catalog item: right-click opens its menu with Add and Copy name", async ({ page }) => {
  await items(page).first().click({ button: "right" })
  await expect(page.getByRole("menuitem", { name: "Add" })).toBeVisible()
  await expect(page.getByRole("menuitem", { name: "Copy name" })).toBeVisible()
  await page.keyboard.press("Escape")
})

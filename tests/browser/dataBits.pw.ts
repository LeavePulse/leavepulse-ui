import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => page.goto("/tests/browser/?scenario=data-bits"))

test("diff marks changes, folds the unchanged middle, unfolds it, and switches to split", async ({ page }) => {
  const diff = page.locator("[data-lp-diff]")
  await expect(diff.locator("[data-part=header]")).toContainText("+2")
  await expect(diff.locator('tr[data-op="add"]')).toHaveCount(2)
  await expect(diff.locator('tr[data-op="remove"]')).toHaveCount(2)
  const gap = diff.getByRole("button", { name: /unchanged lines/ }).first()
  await expect(gap).toBeVisible()
  const before = await diff.locator("tr").count()
  await gap.click()
  expect(await diff.locator("tr").count()).toBeGreaterThan(before)
  await diff.getByRole("radio", { name: "Split" }).or(diff.getByRole("button", { name: "Split" })).click()
  await expect(diff).toHaveAttribute("data-mode", "split")
})

test("json view folds branches, copies a path, and reports invalid text", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"])
  const view = page.locator("[data-lp-json-view]").first()
  const list = view.locator('[role=treeitem][data-path="list"]')
  await expect(list).toHaveAttribute("aria-expanded", "false")
  await expect(list).toContainText("1 items")
  await list.locator("span", { hasText: '"list"' }).click()
  await expect(list).toHaveAttribute("aria-expanded", "true")
  await view.locator('[data-path="list[0]"] > div button[aria-hidden]').first().click()
  await view.locator('[data-path="list[0].name"]').hover()
  await view.getByRole("button", { name: "Copy path: list[0].name" }).click()
  await expect(page.getByTestId("copied")).toHaveText("list[0].name")
  await expect(view.locator('[data-path=\'["odd key"]\']')).toBeVisible()
  await expect(page.locator("[data-lp-json-view]").nth(1)).toContainText("Not valid JSON")
})

import { expect, test } from "./fixtures"

test("tree select opens branches with the keyboard, picks a leaf, and shows its path", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=tree-bits")
  await page.getByRole("button", { name: "Region", exact: true }).click()
  const tree = page.getByRole("tree")
  await expect(tree.getByRole("treeitem", { name: "Europe" })).toBeFocused()
  await page.keyboard.press("ArrowRight")
  await expect(tree.getByRole("treeitem", { name: "Europe" })).toHaveAttribute("aria-expanded", "true")
  await page.keyboard.press("ArrowRight")
  await expect(tree.getByRole("treeitem", { name: "Frankfurt" })).toBeFocused()
  await page.keyboard.press("ArrowDown")
  await page.keyboard.press("Enter")
  await expect(page.getByTestId("node")).toHaveText("waw")
  await expect(page.getByRole("tree")).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Region", exact: true })).toContainText("Europe › Warsaw")
})

test("search keeps matches and the way to them; multiple ticks several and skips disabled", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=tree-bits")
  await page.getByRole("button", { name: "Regions" }).click()
  await page.getByRole("searchbox").fill("york")
  const items = page.getByRole("treeitem")
  await expect(items).toHaveCount(2)
  await items.filter({ hasText: "New York" }).click()
  await page.getByRole("searchbox").fill("")
  await page.getByRole("treeitem", { name: "Europe" }).click()
  await page.getByRole("treeitem", { name: "Frankfurt" }).click()
  await expect(page.getByTestId("many")).toHaveText("fra,nyc")
  await page.getByRole("treeitem", { name: "Americas" }).click()
  // Wait out its entrance: a row still growing from 0 is outside the viewport.
  await expect(page.getByRole("treeitem", { name: "Dallas" })).toHaveCSS("height", "32px")
  await page.getByRole("treeitem", { name: "Dallas" }).click({ force: true })
  await expect(page.getByTestId("many")).toHaveText("fra,nyc")
})

test("inside a form field the tree select is named by its label and carries its error", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=tree-bits")
  const trigger = page.getByRole("button", { name: /^Home node/ })
  await expect(trigger).toHaveAttribute("aria-invalid", "true")
  await expect(trigger).toHaveAccessibleDescription(/Pick a node/)
  await trigger.click()
  await expect(page.getByRole("tree", { name: "Home node" })).toBeVisible()
})

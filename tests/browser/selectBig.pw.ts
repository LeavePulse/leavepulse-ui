import { expect, test } from "./fixtures"

test("options with a group are listed under its heading, groups in first-seen order", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=select-big")
  await page.getByRole("button", { name: /^Region/ }).click()
  const groups = page.getByRole("group")
  await expect(groups).toHaveCount(2)
  await expect(groups.nth(0)).toContainText("Europe")
  await expect(groups.nth(0).getByRole("option")).toHaveCount(3)
  await expect(groups.nth(1)).toContainText("Americas")
  await page.getByRole("option", { name: "New York" }).click()
  await expect(page.getByRole("button", { name: /^Region/ })).toContainText("New York")
})

test("load fetches on open and as the query changes, and the pick keeps its name", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=select-big")
  await page.getByRole("button", { name: /^Player/ }).click()
  await expect(page.getByRole("option")).toHaveCount(6)
  await page.getByRole("combobox", { name: "Search options" }).or(page.getByRole("textbox", { name: "Search options" })).fill("in")
  await expect(page.getByRole("option")).toHaveCount(1)
  await expect(page.getByTestId("calls")).toHaveText("|in")
  await page.getByRole("option", { name: "Dinnerbone" }).click()
  await expect(page.getByTestId("player")).toHaveText("dinnerbone")
  await expect(page.getByRole("button", { name: /^Player/ })).toContainText("Dinnerbone")
})

test("a list of thousands renders only what is in view, and search still finds the far end", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=select-big")
  await page.getByRole("button", { name: /^Item/ }).click()
  const rendered = await page.getByRole("option").count()
  expect(rendered).toBeGreaterThan(3)
  expect(rendered).toBeLessThan(80)
  await page.getByRole("combobox", { name: "Search options" }).or(page.getByRole("textbox", { name: "Search options" })).fill("Item 4999")
  await page.getByRole("option", { name: "Item 4999" }).click()
  await expect(page.getByTestId("item")).toHaveText("4999")
})

test("creatable offers what was typed when nothing matches it, and the app adds it", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=select-big")
  await page.getByRole("button", { name: /^Tag/ }).click()
  const search = page.getByRole("combobox", { name: "Search options" }).or(page.getByRole("textbox", { name: "Search options" }))
  await search.fill("pvp")
  await expect(page.locator('[data-part="create"]')).toHaveCount(0)
  await search.fill("Hardcore")
  await page.getByRole("option", { name: "Create “Hardcore”" }).click()
  await expect(page.getByTestId("tag")).toHaveText("hardcore")
  await expect(page.getByRole("button", { name: /^Tag/ })).toContainText("Hardcore")
})

test("in a virtual list an option with a description gets a taller row, so no row runs into the next", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=select-big")
  await page.getByRole("button", { name: /^Build/ }).click()
  const options = page.getByRole("option")
  await expect(options.first()).toBeVisible()
  const boxes = await options.evaluateAll((els) => els.slice(0, 8).map((e) => e.getBoundingClientRect()).map((r) => ({ top: r.top, bottom: r.bottom })).sort((a, b) => a.top - b.top))
  expect(boxes.length).toBeGreaterThan(4)
  for (let i = 1; i < boxes.length; i++) expect(boxes[i]!.top).toBeGreaterThanOrEqual(boxes[i - 1]!.bottom - 0.5)
})

import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => page.goto("/tests/browser/?scenario=panel-asks"))

test("a switch takes form.field() whole: invalid and error, with no stray attribute", async ({ page }) => {
  const warnings: string[] = []
  page.on("console", (m) => m.type() === "warning" && warnings.push(m.text()))
  await page.getByRole("button", { name: "Check" }).click()
  await expect(page.getByRole("switch", { name: "Proxied" })).toHaveAttribute("aria-invalid", "true")
  await expect(page.getByText("Turn it on")).toBeVisible()
  await expect(page.getByTestId("switch")).not.toHaveAttribute("invalid", /.*/)
  expect(warnings.filter((w) => /invalid/i.test(w))).toEqual([])
})

test("a row canSelect turns down has a disabled tick and stays out of select all", async ({ page }) => {
  const ticks = page.getByRole("checkbox")
  // The header's "select every row", then one per row.
  await expect(ticks).toHaveCount(4)
  await expect(ticks.nth(2)).toBeDisabled()
  await page.getByRole("checkbox", { name: "Select every row" }).click()
  await expect(page.getByTestId("selected")).toHaveText("a,c")
  // All that can be picked is picked: the header tick reads checked, not mixed.
  await expect(page.getByRole("checkbox", { name: "Select every row" })).toHaveAttribute("aria-checked", "true")
  await page.keyboard.press("Escape")
})

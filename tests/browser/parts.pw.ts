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

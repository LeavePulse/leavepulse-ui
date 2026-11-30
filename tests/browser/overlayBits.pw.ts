import { expect, test } from "./fixtures"

test("useOverlay opens a component from code and resolves with what it emits as close", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=overlay-bits")
  await page.getByRole("button", { name: "Rename server" }).click()
  const dialog = page.getByRole("dialog", { name: "Rename" })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole("textbox", { name: "Name" })).toHaveValue("survival")
  await dialog.getByRole("textbox", { name: "Name" }).fill("creative")
  await dialog.getByRole("button", { name: "Save name" }).click()
  await expect(page.getByTestId("result")).toHaveText("creative")
  await expect(dialog).toHaveCount(0)
})

test("dismissing the overlay resolves undefined, and it opens fresh the next time", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=overlay-bits")
  await page.getByRole("button", { name: "Rename server" }).click()
  await expect(page.getByRole("dialog", { name: "Rename" })).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(page.getByTestId("result")).toHaveText("(dismissed)")
  await expect(page.getByRole("dialog")).toHaveCount(0)
  await page.getByRole("button", { name: "Rename server" }).click()
  await expect(page.getByRole("textbox", { name: "Name" })).toHaveValue("survival")
})

test("a modal's own class wins over its width and surface", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=overlay-bits")
  await page.getByRole("button", { name: "Rename server" }).click()
  const dialog = page.getByRole("dialog", { name: "Rename" })
  await expect(dialog).toBeVisible()
  expect(Math.round((await dialog.boundingBox())!.width)).toBe(480)
})

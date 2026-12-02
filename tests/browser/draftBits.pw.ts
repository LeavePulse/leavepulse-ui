import { expect, test } from "./fixtures"

test("with draftKey, what is typed survives a reload; once the field is emptied (sent), the draft goes", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=draft-bits")
  await page.getByLabel("Title").fill("Server down")
  await page.getByLabel("Body").fill("Since 03:40, the map shows nothing.")
  await page.reload()
  await expect(page.getByLabel("Title")).toHaveValue("Server down")
  await expect(page.getByLabel("Body")).toHaveValue("Since 03:40, the map shows nothing.")
  await page.getByRole("button", { name: "Send" }).click()
  await expect(page.getByLabel("Body")).toHaveValue("")
  await page.reload()
  await expect(page.getByLabel("Body")).toHaveValue("")
  // The other field keeps its own draft.
  await expect(page.getByLabel("Title")).toHaveValue("Server down")
})

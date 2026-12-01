import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => page.goto("/tests/browser/?scenario=page-guard"))

test("nothing unsaved: navigation goes through without a question", async ({ page }) => {
  await page.getByTestId("go").click()
  await expect(page.getByTestId("outcome")).toHaveText("left")
  await expect(page.getByRole("alertdialog")).toHaveCount(0)
})

test("unsaved: leaving asks; Stay keeps the page, Leave goes", async ({ page }) => {
  await page.getByTestId("dirty").check()
  await page.getByTestId("go").click()
  const dialog = page.getByRole("alertdialog", { name: "Leave without saving?" })
  await expect(dialog).toBeVisible()
  await dialog.getByRole("button", { name: "Stay" }).click()
  await expect(page.getByTestId("outcome")).toHaveText("stayed")

  await page.getByTestId("go").click()
  await page.getByRole("alertdialog").getByRole("button", { name: "Leave" }).click()
  await expect(page.getByTestId("outcome")).toHaveText("left")
})

test("unsaved: closing the tab raises the browser's question; saved, it does not", async ({ page }) => {
  await page.getByTestId("dirty").check()
  const asked = await page.evaluate(() => {
    const e = new Event("beforeunload", { cancelable: true })
    window.dispatchEvent(e)
    return e.defaultPrevented
  })
  expect(asked).toBe(true)
  await page.getByTestId("dirty").uncheck()
  const clean = await page.evaluate(() => {
    const e = new Event("beforeunload", { cancelable: true })
    window.dispatchEvent(e)
    return e.defaultPrevented
  })
  expect(clean).toBe(false)
})

import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => page.goto("/tests/browser/?scenario=undo-bits"))

/* Types a phrase, then walks the history: two undos a word each, one redo. */
async function walk(page: import("@playwright/test").Page, name: string) {
  const field = page.getByLabel(name, { exact: true })
  await field.click()
  await page.keyboard.type("abc def ghi", { delay: 20 })
  const seen = [await field.inputValue()]
  await page.keyboard.press("ControlOrMeta+z")
  seen.push(await field.inputValue())
  await page.keyboard.press("ControlOrMeta+z")
  seen.push(await field.inputValue())
  await page.keyboard.press("ControlOrMeta+Shift+z")
  seen.push(await field.inputValue())
  return seen
}

for (const name of ["plain", "framed", "counted", "area", "grow", "ghost", "pass", "auto"]) {
  test(`${name}: Ctrl+Z undoes a word at a time and Ctrl+Shift+Z brings it back`, async ({ page }) => {
    expect(await walk(page, name)).toEqual(["abc def ghi", "abc def ", "abc ", "abc def "])
  })
}

test("a value the component writes (the clear button) is a step Ctrl+Z takes back", async ({ page }) => {
  const field = page.getByLabel("framed", { exact: true })
  await field.click()
  await page.keyboard.type("keep me", { delay: 20 })
  await page.getByRole("button", { name: /clear/i }).first().click()
  await expect(field).toHaveValue("")
  await field.click()
  await page.keyboard.press("ControlOrMeta+z")
  await expect(field).toHaveValue("keep me")
  // Ctrl+Y redoes too, as on Windows.
  await page.keyboard.press("Control+y")
  await expect(field).toHaveValue("")
})

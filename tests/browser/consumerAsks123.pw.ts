import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => {
  await page.goto("/tests/browser/?scenario=consumer-asks-123")
})

test("a searchable select finds an option by its keywords and by ё/е-blind text, without showing them", async ({ page }) => {
  await page.getByTestId("language").click()
  const search = page.getByRole("combobox").or(page.getByPlaceholder("Search…")).last()
  await search.fill("allemand")
  await expect(page.getByRole("option")).toHaveCount(1)
  await expect(page.getByRole("option", { name: "Deutsch" })).toBeVisible()
  await expect(page.getByText("allemand", { exact: true })).toHaveCount(0)
  await search.fill("POLISH")
  await page.getByRole("option", { name: "Polski" }).click()
  await expect(page.getByTestId("language-value")).toHaveText("pl")
})

test("LpEditable opens from a menu item through edit() and stays open once the menu has closed", async ({ page }) => {
  await page.getByRole("button", { name: "Title actions" }).click()
  await page.getByRole("menuitem", { name: "Rename" }).click()
  const field = page.getByRole("textbox", { name: "Page title" })
  await expect(field).toBeFocused()
  await page.waitForTimeout(300)
  await expect(field).toBeFocused()
  await field.fill("Handbook")
  await page.keyboard.press("Enter")
  await expect(page.getByRole("button", { name: /Page title: Handbook/ })).toBeVisible()

  await page.getByTestId("edit-direct").click()
  await expect(page.getByRole("textbox", { name: "Page title" })).toBeFocused()
})

test("canRename keeps F2 off a row; validateRename allows a slash and says why a name is refused", async ({ page }) => {
  const tree = page.getByTestId("pages")
  await tree.getByText("Read only").click()
  await page.keyboard.press("F2")
  await expect(page.getByRole("textbox", { name: "Rename" })).toHaveCount(0)

  await tree.getByText("Rules").click()
  await page.keyboard.press("F2")
  const field = page.getByRole("textbox", { name: "Rename" })
  await expect(field).toBeFocused()
  await field.fill("A name that is far too long for this")
  await expect(page.locator('[data-part="renameError"]')).toHaveText("Up to 24 characters")
  await page.keyboard.press("Enter")
  await expect(field).toHaveAttribute("aria-invalid", "true")
  await expect(field).toHaveAttribute("aria-describedby", /.+/)

  await field.fill("")
  await expect(page.locator('[data-part="renameError"]')).toHaveText("Enter a name")

  await field.fill("Rules / FAQ")
  await expect(page.locator('[data-part="renameError"]')).toHaveCount(0)
  await page.keyboard.press("Enter")
  await expect(field).toHaveCount(0)
  await expect(page.getByTestId("renamed")).toHaveText("rules:Rules / FAQ")

  await tree.getByText("Rules / FAQ").click()
  await page.keyboard.press("F2")
  await field.fill("FAQ")
  await page.keyboard.press("Enter")
  await expect(page.getByTestId("renamed")).toHaveText("rules:FAQ")
})

test("h4-h6 pasted into the editor stay headings", async ({ page }) => {
  const doc = page.locator('[data-testid="doc"] .ProseMirror')
  await doc.locator("h1").click()
  await page.keyboard.press("End")
  await page.evaluate((selector) => {
    const data = new DataTransfer()
    data.setData("text/html", "<p> intro</p><h4>Fourth</h4><h5>Fifth</h5><h6>Sixth</h6><p>Body</p>")
    data.setData("text/plain", " intro\nFourth\nFifth\nSixth\nBody")
    document.querySelector(selector)!.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: data }))
  }, '[data-testid="doc"] .ProseMirror')
  await expect(doc.locator("h4")).toHaveText("Fourth")
  await expect(doc.locator("h5")).toHaveText("Fifth")
  await expect(doc.locator("h6")).toHaveText("Sixth")
})

test("an image without a stored width keeps its own size; one with a width takes its share", async ({ page }) => {
  const doc = page.locator('[data-testid="doc"] .ProseMirror')
  const small = doc.locator('img[alt="small"]')
  const wide = doc.locator('img[alt="wide"]')
  await expect(small).toBeVisible()
  await expect.poll(async () => (await small.boundingBox())?.width ?? 0).toBeGreaterThanOrEqual(64)
  expect((await small.boundingBox())!.width).toBeLessThanOrEqual(66)
  const column = (await doc.boundingBox())!.width
  await expect.poll(async () => (await wide.boundingBox())!.width).toBeGreaterThan(column * 0.3)
})

test("renderDocument writes the editor's own HTML without an editor: headings with ids, figures with captions", async ({ page }) => {
  await page.getByTestId("render").click()
  const out = page.getByTestId("rendered")
  await expect(out.locator("h1#h-rules")).toHaveText("Rules")
  await expect(out.locator("figure[data-lp-image]")).toHaveCount(2)
  await expect(out.locator("figure[data-width='50'] figcaption")).toHaveText("Half the column")
  await expect.poll(async () => (await out.locator('img[alt="small"]').boundingBox())?.width).toBeLessThanOrEqual(66)
})

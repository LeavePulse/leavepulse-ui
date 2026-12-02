import type { Page } from "@playwright/test"
import { expect, test } from "./fixtures"

// LpTextarea attachmentsPlace="inline": the editor field loads in place of the textarea.
const ROOT = "[data-lp-textarea-inline]"
const DOC = `${ROOT} .ProseMirror`
const CHIP = `${DOC} .lp-attachment:not(.lp-attachment-ghost) [data-part="file"]`
const PNG_1X1 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="

test.beforeEach(async ({ page }) => {
  await page.goto("/tests/browser/?scenario=textarea-inline")
  await expect(page.locator(DOC)).toBeVisible()
})

/* The caret after the first `offset` characters of "Hello world" (no picture before them). */
async function caretAt(page: Page, offset: number) {
  // From the start: a picture already in the line is one more step from the end, never from the start
  // when it sits after the offset.
  await page.locator(DOC).click()
  await page.keyboard.press("Home")
  for (let i = 0; i < offset; i++) await page.keyboard.press("ArrowRight")
  await page.waitForTimeout(100)
}

async function paste(page: Page, name: string) {
  await page.evaluate(
    ([selector, name, b64]) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
      const data = new DataTransfer()
      data.items.add(new File([bytes], name, { type: "image/png" }))
      document.querySelector(selector)!.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: data }))
    },
    [DOC, name, PNG_1X1] as const,
  )
}

const text = (page: Page) => page.getByTestId("text")
const files = (page: Page) => page.getByTestId("files")

test("the editor field takes the textarea's place, with its text, and the stand-in goes", async ({ page }) => {
  await expect(page.locator(`${DOC} p`).first()).toHaveText("Hello world")
  await expect(page.locator("[data-lp-textarea-standin]")).toHaveCount(0)
  await expect(page.locator(`${ROOT} [data-part="control"]`)).toHaveAttribute("aria-multiline", "true")
  await expect(page.getByLabel("Report")).toBeVisible()
})

test("a picture pasted between the words sits there, the string has [name], files hold it", async ({ page }) => {
  await caretAt(page, 6)
  await paste(page, "shot.png")
  await expect(page.locator(CHIP)).toHaveCount(1)
  await expect(text(page)).toHaveText('"Hello [shot.png]world"')
  await expect(files(page)).toHaveText("shot.png")
})

test("files follow the order of the text, not of pasting", async ({ page }) => {
  await caretAt(page, 11)
  await paste(page, "late.png")
  await caretAt(page, 0)
  await paste(page, "early.png")
  await expect(page.locator(CHIP)).toHaveCount(2)
  await expect(text(page)).toHaveText('"[early.png]Hello world[late.png]"')
  await expect(files(page)).toHaveText("early.png,late.png")
})

test("Backspace after a picture takes it out of the text and the files", async ({ page }) => {
  await caretAt(page, 6)
  await paste(page, "shot.png")
  await expect(files(page)).toHaveText("shot.png")
  await page.keyboard.press("Backspace")
  await expect(text(page)).toHaveText('"Hello world"')
  await expect(files(page)).toHaveText("")
})

test("switching place and back keeps the text and the files, the marker turning into a chip again", async ({ page }) => {
  await caretAt(page, 6)
  await paste(page, "shot.png")
  await page.getByTestId("place").click()
  await expect(page.locator(DOC)).toHaveCount(0)
  await expect(page.locator("textarea[data-lp-textarea]")).toHaveValue("Hello [shot.png]world")
  await expect(files(page)).toHaveText("shot.png")
  await page.getByTestId("place").click()
  await expect(page.locator(CHIP)).toHaveCount(1)
  await expect(text(page)).toHaveText('"Hello [shot.png]world"')
})

test("a string set from outside gets chips back for the files it names", async ({ page }) => {
  await caretAt(page, 11)
  await paste(page, "shot.png")
  await page.getByTestId("set").click()
  await expect(text(page)).toHaveText('"Set [shot.png] from outside"')
  await expect(page.locator(CHIP)).toHaveCount(1)
  await expect(files(page)).toHaveText("shot.png")
})

test("the kit's menu works the text, pictures and all: Copy takes the line, Clear empties text and files", async ({ page }) => {
  await caretAt(page, 6)
  await paste(page, "shot.png")
  await page.locator(DOC).click({ button: "right" })
  const menu = page.locator("[data-lp-context-menu-panel][data-state=open]")
  await expect(menu).toBeVisible()
  await expect(menu.getByRole("menuitem", { name: "Undo" })).toBeEnabled()
  await expect(menu.getByRole("menuitem", { name: "Paste" })).toBeVisible()
  await menu.getByRole("menuitem", { name: "Clear" }).click()
  await expect(text(page)).toHaveText('""')
  await expect(files(page)).toHaveText("")
  // Shift+F10 on the text opens it from the keyboard too.
  await page.locator(DOC).focus()
  await page.keyboard.press("Shift+F10")
  await expect(menu.getByRole("menuitem", { name: "Undo" })).toBeVisible()
})

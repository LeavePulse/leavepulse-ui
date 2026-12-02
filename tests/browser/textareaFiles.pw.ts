import type { Page } from "@playwright/test"
import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => {
  await page.goto("/tests/browser/?scenario=textarea-files")
})

const FIELD = "[data-lp-textarea-attachments] textarea"
// A real 1x1 PNG, so the thumbnail actually decodes.
const PNG_1X1 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="

/* Paste and drop events made in the page: an OS clipboard or file drag cannot be scripted. */
async function paste(page: Page, file: { name: string; type: string; base64?: string }) {
  await page.evaluate(([selector, file]) => {
    const bytes = file.base64 ? Uint8Array.from(atob(file.base64), (c) => c.charCodeAt(0)) : new Uint8Array([1, 2, 3])
    const data = new DataTransfer()
    data.items.add(new File([bytes], file.name, { type: file.type }))
    document.querySelector(selector)!.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: data }))
  }, [FIELD, file] as const)
}

async function drag(page: Page, type: string, file: { name: string; type: string }) {
  await page.evaluate(([selector, type, file]) => {
    const data = new DataTransfer()
    data.items.add(new File(["hello"], file.name, { type: file.type }))
    document.querySelector(selector)!.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: data }))
  }, [FIELD, type, file] as const)
}

test("a pasted image becomes a chip with a thumbnail and lands in v-model:files", async ({ page }) => {
  await paste(page, { name: "shot.png", type: "image/png", base64: PNG_1X1 })
  const chip = page.locator('[data-lp-textarea-files] [data-part="file"]')
  await expect(chip).toHaveCount(1)
  await expect(chip.locator('[data-part="thumb"]')).toHaveAttribute("src", /^blob:/)
  await expect(chip.locator('[data-part="fileName"]')).toHaveText("shot.png")
  await expect(page.getByTestId("files")).toHaveText("shot.png")
  // A paste of nothing but files puts no text in the box.
  await expect(page.locator(FIELD)).toHaveValue("")
})

test("a dropped file becomes a chip; the drop overlay shows while it is dragged over", async ({ page }) => {
  const file = { name: "notes.txt", type: "text/plain" }
  await drag(page, "dragenter", file)
  await drag(page, "dragover", file)
  await expect(page.locator('[data-lp-textarea-drop]')).toBeVisible()
  await drag(page, "drop", file)
  await expect(page.locator('[data-lp-textarea-drop]')).toHaveCount(0)
  await expect(page.getByTestId("files")).toHaveText("notes.txt")
  const chip = page.locator('[data-lp-textarea-files] [data-part="file"]')
  await expect(chip.locator('[data-part="fileIcon"]')).toBeVisible()
})

test("the chip's remove button takes the file away; Backspace in an empty box takes the last", async ({ page }) => {
  await drag(page, "drop", { name: "a.txt", type: "text/plain" })
  await drag(page, "drop", { name: "b.txt", type: "text/plain" })
  await expect(page.getByTestId("files")).toHaveText("a.txt,b.txt")
  await page.getByRole("button", { name: "Remove a.txt" }).click()
  await expect(page.getByTestId("files")).toHaveText("b.txt")
  await expect(page.getByRole("button", { name: "Remove a.txt" })).toHaveCount(0)
  await expect(page.locator(FIELD)).toBeFocused()
  await page.locator(FIELD).press("Backspace")
  await expect(page.getByTestId("files")).toHaveText("")
  await expect(page.locator('[data-lp-textarea-files] [data-part="file"]')).toHaveCount(0)
})

test("a file outside accept is rejected and gets no chip", async ({ page }) => {
  await paste(page, { name: "report.pdf", type: "application/pdf" })
  await expect(page.getByTestId("rejected")).toHaveText("report.pdf:type")
  await drag(page, "drop", { name: "data.bin", type: "application/octet-stream" })
  await expect(page.getByTestId("rejected")).toHaveText("report.pdf:type,data.bin:type")
  await expect(page.getByTestId("files")).toHaveText("")
  await expect(page.locator('[data-lp-textarea-files] [data-part="file"]')).toHaveCount(0)
})

test("the paperclip is in the Tab order after the box and opens the picker", async ({ page }) => {
  await page.getByTestId("before").focus()
  await page.keyboard.press("Tab")
  await expect(page.locator(FIELD)).toBeFocused()
  await page.keyboard.press("Tab")
  const clip = page.getByRole("button", { name: "Attach files" })
  await expect(clip).toBeFocused()
  await expect(clip).toHaveAttribute("data-part", "attach")
  const chooser = page.waitForEvent("filechooser")
  await page.keyboard.press("Enter")
  await (await chooser).setFiles([{ name: "pick.png", mimeType: "image/png", buffer: Buffer.from(PNG_1X1, "base64") }])
  await expect(page.getByTestId("files")).toHaveText("pick.png")
})

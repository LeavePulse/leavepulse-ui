import type { Page } from "@playwright/test"
import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => {
  await page.goto("/tests/browser/?scenario=editor-field")
  await expect(page.locator(".ProseMirror")).toBeVisible()
})

const DOC = ".ProseMirror"
const CHIP = `${DOC} .lp-attachment:not(.lp-attachment-ghost) [data-part="file"]`
const GHOST = `${DOC} .lp-attachment-ghost`
// A real 1x1 PNG, so the thumbnail actually decodes.
const PNG_1X1 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="

/* The caret after the first `offset` characters of "Hello world", counted back from its end. */
async function caretAt(page: Page, offset: number) {
  await page.locator(DOC).click()
  await page.keyboard.press("End")
  for (let i = 0; i < "Hello world".length - offset; i++) await page.keyboard.press("ArrowLeft")
  // ProseMirror reads a moved caret on the browser's selectionchange, a task later.
  await page.waitForTimeout(100)
}

async function paste(page: Page, name = "shot.png") {
  await page.evaluate(([selector, name, b64]) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
    const data = new DataTransfer()
    data.items.add(new File([bytes], name, { type: "image/png" }))
    document.querySelector(selector)!.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: data }))
  }, [DOC, name, PNG_1X1] as const)
}

/* What the line holds, in order: text runs and "[chip]" for each chip. */
const line = (page: Page) =>
  page.locator(`${DOC} p`).first().evaluate((p) =>
    [...p.childNodes]
      .map((node) => (node instanceof HTMLElement && node.classList.contains("lp-attachment") ? (node.classList.contains("lp-attachment-ghost") ? "" : "[chip]") : node.textContent))
      .join(""),
  )

/* Samples a property of the first match on every frame until it is gone (or a second passes). */
async function sampleUntilGone(page: Page, selector: string, read: "opacity" | "width") {
  return page.evaluate(
    ([selector, read]) =>
      new Promise<number[]>((resolve) => {
        const seen: number[] = []
        const start = performance.now()
        const tick = () => {
          const el = document.querySelector(selector) as HTMLElement | null
          if (!el || performance.now() - start > 1500) return resolve(seen)
          seen.push(read === "opacity" ? Number(getComputedStyle(el).opacity) : el.getBoundingClientRect().width)
          requestAnimationFrame(tick)
        }
        tick()
      }),
    [selector, read] as const,
  )
}

test("a picture pasted mid-sentence sits between the words as a chip, and lands in v-model:files", async ({ page }) => {
  await caretAt(page, 6)
  await paste(page)
  await expect(page.locator(CHIP)).toHaveCount(1)
  await expect(page.locator(CHIP).locator('[data-part="thumb"]')).toHaveAttribute("src", /^blob:/)
  expect(await line(page)).toBe("Hello [chip]world")
  await expect(page.getByTestId("files")).toHaveText("shot.png")
  // The chip sits in the line: its box is within the line's height band.
  const [chip, text] = [(await page.locator(CHIP).boundingBox())!, (await page.locator(`${DOC} p`).first().boundingBox())!]
  expect(chip.height).toBeLessThan(28)
  expect(chip.y).toBeGreaterThanOrEqual(text.y - 3)
  // The plain text stands the file in as its name.
  await page.getByTestId("text").click()
  await expect(page.getByTestId("text")).toHaveAttribute("data-text", "Hello [shot.png]world")
})

test("Backspace after the chip takes it and its file away, fading it out; undo brings both back", async ({ page }) => {
  await caretAt(page, 6)
  await paste(page)
  await expect(page.locator(CHIP)).toHaveCount(1)
  // Past the history's grouping window, so the undo is of the Backspace alone.
  await page.waitForTimeout(600)
  await page.keyboard.press("Backspace")
  const opacities = await sampleUntilGone(page, GHOST, "opacity")
  await expect(page.locator(CHIP)).toHaveCount(0)
  await expect(page.getByTestId("files")).toHaveText("")
  expect(opacities.some((o) => o > 0.05 && o < 0.95)).toBe(true)
  await expect(page.locator(GHOST)).toHaveCount(0)
  expect(await line(page)).toBe("Hello world")
  await page.keyboard.press("Control+z")
  await expect(page.locator(CHIP)).toHaveCount(1)
  await expect(page.getByTestId("files")).toHaveText("shot.png")
})

test("under reduced motion a deleted chip goes at once, with no ghost", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await caretAt(page, 6)
  await paste(page)
  await expect(page.locator(CHIP)).toHaveCount(1)
  await page.keyboard.press("Backspace")
  await expect(page.locator(CHIP)).toHaveCount(0)
  expect(await page.locator(GHOST).count()).toBe(0)
  await expect(page.getByTestId("files")).toHaveText("")
})

test("a dropped file lands where it was dropped", async ({ page }) => {
  await page.evaluate((selector) => {
    const p = document.querySelector(`${selector} p`)!
    const range = document.createRange()
    range.setStart(p.firstChild!, 5)
    range.setEnd(p.firstChild!, 5)
    const rect = range.getBoundingClientRect()
    const data = new DataTransfer()
    data.items.add(new File(["hello"], "notes.txt", { type: "text/plain" }))
    const init = { bubbles: true, cancelable: true, dataTransfer: data, clientX: rect.left + 1, clientY: rect.top + rect.height / 2 }
    const el = document.querySelector(selector)!
    el.dispatchEvent(new DragEvent("dragenter", init))
    el.dispatchEvent(new DragEvent("dragover", init))
    el.dispatchEvent(new DragEvent("drop", init))
  }, DOC)
  await expect(page.locator(CHIP)).toHaveCount(1)
  expect(await line(page)).toBe("Hello[chip] world")
  await expect(page.getByTestId("files")).toHaveText("notes.txt")
  await expect(page.locator(CHIP).locator('[data-part="fileIcon"]')).toBeVisible()
  await expect(page.locator("[data-lp-rich-editor]")).not.toHaveAttribute("data-dragging", "")
})

test("a file outside accept is refused and leaves the text alone", async ({ page }) => {
  await caretAt(page, 6)
  await page.evaluate((selector) => {
    const data = new DataTransfer()
    data.items.add(new File([new Uint8Array([1])], "report.pdf", { type: "application/pdf" }))
    document.querySelector(selector)!.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: data }))
  }, DOC)
  await expect(page.getByTestId("rejected")).toHaveText("report.pdf:type")
  expect(await line(page)).toBe("Hello world")
})

test("right-click on the chip shows its own menu; Remove takes it and the file", async ({ page }) => {
  await caretAt(page, 6)
  await paste(page)
  await page.locator(CHIP).click({ button: "right" })
  const menu = page.locator("[data-lp-context-menu-panel]")
  await expect(menu).toBeVisible()
  await expect(menu.getByRole("menuitem", { name: "Open" })).toBeVisible()
  await expect(menu.getByRole("menuitem", { name: "Edit" })).toBeVisible()
  await expect(menu.getByRole("menuitem", { name: "Copy image" })).toBeVisible()
  await expect(menu.getByRole("menuitem", { name: "Download" })).toBeVisible()
  // The editor's own menu (Cut, Paste…) is not the one that opened.
  await expect(menu.getByRole("menuitem", { name: "Cut" })).toHaveCount(0)
  await menu.getByRole("menuitem", { name: "Remove shot.png" }).click()
  await expect(page.locator(CHIP)).toHaveCount(0)
  await expect(page.getByTestId("files")).toHaveText("")
  expect(await line(page)).toBe("Hello world")
})

test("selected with the arrow keys, Enter opens the picture large", async ({ page }) => {
  await caretAt(page, 6)
  await paste(page)
  await page.keyboard.press("ArrowLeft")
  await expect(page.locator(`${DOC} .lp-attachment.ProseMirror-selectednode`)).toHaveCount(1)
  await page.keyboard.press("Enter")
  await expect(page.getByRole("dialog")).toBeVisible()
  // Enter opened it: no new line was made.
  await expect(page.locator(`${DOC} p`)).toHaveCount(1)
  await page.keyboard.press("Escape")
  await expect(page.getByRole("dialog")).toHaveCount(0)
})

test("taking the files away from outside takes the chips out of the text", async ({ page }) => {
  await caretAt(page, 6)
  await paste(page)
  await expect(page.locator(CHIP)).toHaveCount(1)
  await page.getByTestId("clear").click()
  await expect(page.locator(CHIP)).toHaveCount(0)
  expect(await line(page)).toBe("Hello world")
})

test("the field looks like a textarea: a frame with a focus ring, Enter makes a new line", async ({ page }) => {
  const frame = page.locator("[data-lp-rich-editor]")
  await expect(frame).toHaveAttribute("data-part", "field")
  await page.locator(DOC).click()
  await page.keyboard.press("End")
  await page.keyboard.press("Enter")
  await page.keyboard.type("Second line")
  await expect(page.locator(`${DOC} p`)).toHaveCount(2)
  expect(await frame.evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe("none")
  await expect(page.getByRole("toolbar")).toHaveCount(0)
})

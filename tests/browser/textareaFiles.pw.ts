import type { Page } from "@playwright/test"
import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => {
  await page.goto("/tests/browser/?scenario=textarea-files")
})

const FIELD = "textarea[aria-label=Note]"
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
  const clip = page.getByRole("button", { name: "Attach files" }).first()
  await expect(clip).toBeFocused()
  await expect(clip).toHaveAttribute("data-part", "attach")
  const chooser = page.waitForEvent("filechooser")
  await page.keyboard.press("Enter")
  await (await chooser).setFiles([{ name: "pick.png", mimeType: "image/png", buffer: Buffer.from(PNG_1X1, "base64") }])
  await expect(page.getByTestId("files")).toHaveText("pick.png")
})

test("inside: the chips sit within the field's frame, above the text, and the frame carries the focus ring", async ({ page }) => {
  const frame = page.locator("[data-part=frame]").filter({ has: page.getByRole("textbox", { name: "Inside" }) })
  const field = frame.getByRole("textbox", { name: "Inside" })
  await field.focus()
  await field.evaluate((el, b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
    const data = new DataTransfer()
    data.items.add(new File([bytes], "inside.png", { type: "image/png" }))
    el.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: data }))
  }, PNG_1X1)
  const chip = frame.locator("[data-part=file]")
  await expect(chip).toHaveCount(1)
  // Once the row has folded open.
  await expect.poll(async () => {
    const [chipBox, fieldBox] = [(await chip.boundingBox())!, (await field.boundingBox())!]
    return chipBox.y + chipBox.height - fieldBox.y
  }).toBeLessThanOrEqual(1)
  // The ring is the frame's: the bare box inside draws none of its own.
  expect(await frame.evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe("none")
  expect(await field.evaluate((el) => getComputedStyle(el).borderTopWidth)).toBe("0px")
})

/* Samples on every frame for `ms`: the chip's opacity and scale, or an element's top. */
function sample(page: Page, selector: string, what: "fade" | "top", ms = 700) {
  return page.evaluate(
    ([selector, what, ms]) =>
      new Promise<number[][]>((resolve) => {
        const seen: number[][] = []
        const start = performance.now()
        const tick = () => {
          const el = document.querySelector(selector) as HTMLElement | null
          if (el) {
            const style = getComputedStyle(el)
            seen.push(what === "fade" ? [Number(style.opacity), Number(style.scale === "none" ? 1 : style.scale)] : [el.getBoundingClientRect().top])
          }
          if (performance.now() - start > ms) return resolve(seen)
          requestAnimationFrame(tick)
        }
        tick()
      }),
    [selector, what, ms] as const,
  )
}

test("a removed chip fades and shrinks out on the tokens while the row folds shut", async ({ page }) => {
  await drag(page, "drop", { name: "a.txt", type: "text/plain" })
  const chip = '[data-lp-textarea-files][data-place=below] [data-lp-file-chip]'
  await expect(page.locator(chip)).toHaveCount(1)
  await page.waitForTimeout(400)
  const [samples] = await Promise.all([sample(page, chip, "fade"), page.getByRole("button", { name: "Remove a.txt" }).click()])
  expect(samples.some(([o, s]) => o > 0.05 && o < 0.95 && s! < 1)).toBe(true)
  await expect(page.locator(chip)).toHaveCount(0)
})

test("under reduced motion a removed chip goes at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await drag(page, "drop", { name: "a.txt", type: "text/plain" })
  await page.getByRole("button", { name: "Remove a.txt" }).click()
  expect(await page.locator('[data-lp-textarea-files] [data-lp-file-chip]').count()).toBe(0)
})

test.describe("switching attachmentsPlace", () => {
test.beforeEach(async ({ page }) => {
  await page.goto("/tests/browser/?scenario=textarea-files&moving")
})

test("switching attachmentsPlace moves the chips and eases the field's height instead of jumping", async ({ page }) => {
  const moving = page.getByTestId("moving")
  await expect(moving.locator("[data-place=below] [data-part=file]")).toHaveCount(1)
  const after = "[data-testid=after-moving]"
  await page.waitForTimeout(400)
  const before = (await page.locator(after).boundingBox())!.y
  const [tops] = await Promise.all([sample(page, after, "top", 800), page.getByTestId("flip").click()])
  await expect(moving.locator("[data-place=inside] [data-part=file]")).toHaveCount(1)
  await expect(moving.locator("[data-place=below] [data-part=file]")).toHaveCount(0)
  const end = (await page.locator(after).boundingBox())!.y
  const ys = tops.map(([y]) => y!)
  // Somewhere on the way, neither where it started nor where it ends.
  expect(ys.some((y) => Math.abs(y - before) > 1 && Math.abs(y - end) > 1)).toBe(true)
  // The chip is inside the frame, above the text.
  const [chipBox, fieldBox] = [(await moving.locator("[data-part=file]").boundingBox())!, (await moving.getByRole("textbox").boundingBox())!]
  expect(chipBox.y + chipBox.height).toBeLessThanOrEqual(fieldBox.y + 1)
})

test("under reduced motion switching attachmentsPlace is instant", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  const moving = page.getByTestId("moving")
  await page.getByTestId("flip").click()
  expect(await moving.locator("[data-place=inside] [data-part=file]").count()).toBe(1)
  expect(await moving.locator("[data-place=below] [data-part=file]").count()).toBe(0)
})
})

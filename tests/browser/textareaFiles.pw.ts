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

/*
 * One row folds shut as the other opens, on the same tokens and with the same
 * padding: the field's total height holds (what follows it never moves) and
 * only the text slides, through the way and not in a jump, both ways round.
 */
for (const [from, to] of [["below", "inside"], ["inside", "below"]] as const) {
  test(`${from} to ${to}: the text slides, nothing after the field jumps`, async ({ page }) => {
    const moving = page.getByTestId("moving")
    if (from === "inside") {
      await page.getByTestId("flip").click()
      await expect(moving.locator("[data-place=below] [data-part=file]")).toHaveCount(0)
    }
    await expect(moving.locator(`[data-place=${from}] [data-part=file]`)).toHaveCount(1)
    await page.waitForTimeout(500)
    const box = "textarea[aria-label=Moving]"
    const after = "[data-testid=after-moving]"
    const [boxStart, afterStart] = [(await page.locator(box).boundingBox())!.y, (await page.locator(after).boundingBox())!.y]
    const [[texts, afters]] = await Promise.all([
      Promise.all([sample(page, box, "top", 800), sample(page, after, "top", 800)]),
      page.getByTestId("flip").click(),
    ])
    await expect(moving.locator(`[data-place=${to}] [data-part=file]`)).toHaveCount(1)
    await expect(moving.locator(`[data-place=${from}] [data-part=file]`)).toHaveCount(0)
    const boxEnd = (await page.locator(box).boundingBox())!.y
    expect(Math.abs(boxEnd - boxStart)).toBeGreaterThan(10)
    // Somewhere on the way, neither where it started nor where it ends.
    expect(texts.some(([y]) => Math.abs(y! - boxStart) > 1 && Math.abs(y! - boxEnd) > 1)).toBe(true)
    expect(afters.every(([y]) => Math.abs(y! - afterStart) <= 1.5)).toBe(true)
    if (to === "inside") {
      // The chip is inside the frame, above the text.
      const [chipBox, fieldBox] = [(await moving.locator("[data-part=file]").boundingBox())!, (await moving.getByRole("textbox").boundingBox())!]
      expect(chipBox.y + chipBox.height).toBeLessThanOrEqual(fieldBox.y + 1)
    }
  })
}

test("under reduced motion switching attachmentsPlace is instant", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  const moving = page.getByTestId("moving")
  await page.getByTestId("flip").click()
  expect(await moving.locator("[data-place=inside] [data-part=file]").count()).toBe(1)
  expect(await moving.locator("[data-place=below] [data-part=file]").count()).toBe(0)
})
})

test.describe("maxFiles", () => {
test.beforeEach(async ({ page }) => {
  await page.goto("/tests/browser/?scenario=textarea-files&limited")
})

const LIMITED = "textarea[aria-label=Limited]"
async function dropOn(page: Page, names: string[]) {
  await page.evaluate(([selector, names]) => {
    const data = new DataTransfer()
    for (const name of names) data.items.add(new File([name], name, { type: "text/plain", lastModified: 1 }))
    document.querySelector(selector)!.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: data }))
  }, [LIMITED, names] as const)
}

test("a file past the limit is refused out loud: a chip that shakes and drops out, the reason said", async ({ page }) => {
  const field = page.getByTestId("limited")
  await dropOn(page, ["1.txt", "2.txt", "3.txt"])
  await expect(field.locator("[data-part=file]")).toHaveCount(2)
  await expect(page.getByTestId("limited-rejected")).toHaveText("3.txt:count")
  const refused = field.locator("[data-part=refused]")
  await expect(refused).toHaveCount(1)
  await expect(refused).toContainText("3.txt")
  expect(await refused.evaluate((el) => el.getAnimations().length)).toBe(1)
  await expect(field.getByRole("status").filter({ hasText: "3.txt" })).toHaveCount(1)
  await expect(refused).toHaveCount(0, { timeout: 5000 })
})

test("full, the paperclip is marked disabled and its tip names the limit", async ({ page }) => {
  const field = page.getByTestId("limited")
  await dropOn(page, ["1.txt", "2.txt"])
  const clip = field.locator("[data-part=attach]")
  await expect(clip).toHaveAttribute("aria-disabled", "true")
  await expect(clip).toHaveAccessibleName(/2/)
})

test("raising the limit lets more in; lowering it under the files marks the extra ones and says so", async ({ page }) => {
  const field = page.getByTestId("limited")
  await dropOn(page, ["1.txt", "2.txt"])
  await page.getByTestId("limit-up").click()
  await expect(field.locator("[data-part=attach]")).not.toHaveAttribute("aria-disabled", "true")
  await dropOn(page, ["3.txt"])
  await expect(field.locator("[data-part=file]")).toHaveCount(3)
  await page.getByTestId("limit-down").click()
  await page.getByTestId("limit-down").click()
  // Kept, not dropped behind the writer's back: the last two are over the limit.
  await expect(field.locator("[data-part=file]")).toHaveCount(3)
  await expect(field.locator("[data-part=file][data-over]")).toHaveCount(2)
  await expect(field.locator("[data-part=file]").first()).not.toHaveAttribute("data-over", "")
  await expect(field.getByRole("status").filter({ hasText: "over it" })).toHaveCount(1)
  await page.getByRole("button", { name: "Remove 3.txt" }).click()
  await expect(field.locator("[data-part=file][data-over]")).toHaveCount(1)
})

test("with attachments the counter sits in the frame, on the paperclip's line, beside it", async ({ page }) => {
  const field = page.getByTestId("limited")
  const frame = field.locator("[data-part=frame]")
  const counter = field.locator("[data-lp-counter]")
  const clip = field.locator("[data-part=attach]")
  await expect(counter).toBeVisible()
  await page.waitForTimeout(400)
  const [f, c, p, t] = [(await frame.boundingBox())!, (await counter.boundingBox())!, (await clip.boundingBox())!, (await field.getByRole("textbox").boundingBox())!]
  // In the frame, under the text, centred on the paperclip's line and ending just before it.
  expect(c.y).toBeGreaterThanOrEqual(t.y + t.height - 1)
  expect(c.y + c.height).toBeLessThanOrEqual(f.y + f.height)
  expect(Math.abs(c.y + c.height / 2 - (p.y + p.height / 2))).toBeLessThanOrEqual(1.5)
  expect(c.x + c.width).toBeLessThanOrEqual(p.x)
  expect(p.x - (c.x + c.width)).toBeLessThan(12)
})
})

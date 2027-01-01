import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => {
  await page.goto("/tests/browser/?scenario=agent-bits")
})

test("agent status names its state and settles on done", async ({ page }) => {
  const status = page.locator("[data-lp-agent-status]")
  await expect(status).toHaveAttribute("data-state", "thinking")
  await expect(status.getByRole("status")).toContainText("Thinking")
  await page.getByRole("button", { name: "done", exact: true }).click()
  await expect(status.getByRole("status")).toContainText("Done")
  await expect(status.locator(".lp-agent-orb")).toHaveAttribute("data-state", "done")
})

test("composer: Enter sends and empties, Shift+Enter breaks the line, busy turns send into stop", async ({ page }) => {
  const box = page.getByRole("textbox", { name: "Message" })
  await box.press("Enter")
  await expect(page.getByTestId("sent")).toHaveText("")
  await box.fill("hello")
  await box.press("Shift+Enter")
  await box.pressSequentially("there")
  await box.press("Enter")
  await expect(page.getByTestId("sent")).toHaveText("hello\nthere|0")
  await expect(box).toHaveValue("")
  const stop = page.locator("[data-lp-chat-send]")
  await expect(stop).toHaveAttribute("data-lp-chat-send", "stop")
  await box.fill("again")
  await box.press("Enter")
  await expect(page.getByTestId("sent")).toHaveText("hello\nthere|0")
  await stop.click()
  await expect(page.getByTestId("stopped")).toHaveText("1")
  await expect(stop).toHaveAttribute("data-lp-chat-send", "send")
})

test("composer: files attach from the picker and are sent with the text; past maxLength it will not send", async ({ page }) => {
  const chooser = page.waitForEvent("filechooser")
  await page.locator("[data-lp-chat-attach]").click()
  await (await chooser).setFiles([{ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hi") }])
  await expect(page.getByRole("button", { name: "Remove notes.txt" })).toBeVisible()
  const box = page.getByRole("textbox", { name: "Message" })
  await box.fill("x".repeat(45))
  await box.press("Enter")
  await expect(page.getByTestId("sent")).toHaveText("")
  await box.fill("see file")
  await box.press("Enter")
  await expect(page.getByTestId("sent")).toHaveText("see file|1")
  await expect(page.getByRole("button", { name: "Remove notes.txt" })).toHaveCount(0)
})

/* Drag events made in the page: a real file drag from the OS cannot be scripted. */
async function drag(page: import("@playwright/test").Page, type: string, target: string, opts: { file?: [string, string, number]; relatedTo?: string } = {}) {
  await page.evaluate(([type, target, opts]) => {
    const data = new DataTransfer()
    if (opts.file) {
      const [name, mime, size] = opts.file
      data.items.add(new File(["x".repeat(size)], name, { type: mime }))
    }
    const related = opts.relatedTo ? document.querySelector(opts.relatedTo) : null
    document.querySelector(target)!.dispatchEvent(
      new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: data, relatedTarget: related }),
    )
  }, [type, target, opts] as const)
}

const BOX = "[data-lp-chat-composer] > div"
const FIELD = "[data-lp-chat-composer] textarea"
const PNG: [string, string, number] = ["shot.png", "image/png", 10]

test("composer: a file dragged over a child and out does not leave the box lit", async ({ page }) => {
  const lit = page.locator("[data-lp-chat-drop]")
  await drag(page, "dragenter", BOX, { file: PNG })
  await drag(page, "dragover", BOX, { file: PNG })
  await expect(lit).toBeVisible()
  // Into the field: the child's enter bubbles to the box, and the box's own
  // leave towards the child does not come (browsers skip it at times).
  await drag(page, "dragenter", FIELD, { file: PNG })
  await drag(page, "dragover", FIELD, { file: PNG })
  await expect(lit).toBeVisible()
  // Out of the page from the field: an enter/leave counter is at 2 - 1 = 1
  // here and keeps the box lit; asking where the pointer went does not.
  await drag(page, "dragleave", FIELD, { file: PNG, relatedTo: "body" })
  await expect(lit).toHaveCount(0)
  // Text dragged over is the field's, not an attachment.
  await drag(page, "dragover", BOX)
  await expect(lit).toHaveCount(0)
})

test("composer: a drop or paste outside accept or over maxBytes is rejected, a matching one attaches", async ({ page }) => {
  await drag(page, "dragover", BOX, { file: ["report.pdf", "application/pdf", 10] })
  await drag(page, "drop", BOX, { file: ["report.pdf", "application/pdf", 10] })
  await expect(page.getByTestId("rejected")).toHaveText("report.pdf:type")
  await expect(page.locator("[data-lp-chat-drop]")).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Remove report.pdf" })).toHaveCount(0)

  await drag(page, "dragover", BOX, { file: ["huge.png", "image/png", 2000] })
  await drag(page, "drop", BOX, { file: ["huge.png", "image/png", 2000] })
  await expect(page.getByTestId("rejected")).toHaveText("report.pdf:type,huge.png:size")

  await drag(page, "dragover", BOX, { file: PNG })
  await drag(page, "drop", BOX, { file: PNG })
  await expect(page.getByRole("button", { name: "Remove shot.png" })).toBeVisible()

  await page.evaluate((field) => {
    const data = new DataTransfer()
    data.items.add(new File(["x"], "data.csv", { type: "text/csv" }))
    document.querySelector(field)!.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: data }))
  }, FIELD)
  await expect(page.getByTestId("rejected")).toHaveText("report.pdf:type,huge.png:size,data.csv:type")
  await expect(page.getByRole("button", { name: "Remove data.csv" })).toHaveCount(0)
})

test("ghost input: the rest shows greyed, Tab takes it, Ctrl+→ a word, Escape dismisses", async ({ page }) => {
  const input = page.getByLabel("Command")
  await input.pressSequentially("dep")
  await expect(page.locator("[data-lp-ghost]")).toHaveText("loy to production")
  await input.press("Control+ArrowRight")
  await expect(page.getByTestId("query")).toHaveText("deploy")
  await input.press("Tab")
  await expect(page.getByTestId("query")).toHaveText("deploy to production")
  await expect(input).toBeFocused()

  await input.fill("roll")
  await expect(page.locator("[data-lp-ghost]")).toHaveText("back last release")
  await input.press("Escape")
  await expect(page.locator("[data-lp-ghost]")).toHaveCount(0)
  await input.press("Tab")
  await expect(page.getByTestId("query")).toHaveText("roll")
})

test("chat: a continued turn lines up with the run's first, with an avatar and without one", async ({ page }) => {
  const left = async (text: string) => (await page.getByTestId("turns").getByText(text, { exact: true }).boundingBox())!.x
  expect(await left("Two")).toBe(await left("One"))
  expect(await left("Four")).toBe(await left("Three"))
  expect(await left("Three")).toBeGreaterThan(await left("One"))
})

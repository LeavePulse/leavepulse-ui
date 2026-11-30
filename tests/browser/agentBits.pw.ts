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
  await page.locator("[data-lp-chat-composer] input[type=file]").setInputFiles([
    { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hi") },
  ])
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

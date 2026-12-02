import AxeBuilder from "@axe-core/playwright"
import type { Page } from "@playwright/test"
import { expect, settledBox, test } from "./fixtures"

/*
 * LpCodeBlock's editing aids: completions at the caret, hover documentation
 * and locked lines. The scenario's text starts as
 *   0 "# managed"   1 "locked: yes"   (both locked)   2 "port: 1"   3 ""
 */
test.beforeEach(async ({ page }) => {
  await page.goto("/tests/browser/?scenario=code-editing")
  await expect(editor(page)).toBeVisible()
})

const editor = (page: Page) => page.getByTestId("editor").locator("textarea")
const list = (page: Page) => page.getByRole("listbox", { name: "Suggestions" })
const text = (page: Page) => page.getByTestId("text")

async function atEnd(page: Page) {
  await editor(page).click()
  await page.keyboard.press("Control+End")
}

test("typing a word opens the list at the caret; arrows pick and Enter writes the item", async ({ page }) => {
  await atEnd(page)
  await page.keyboard.type("p")
  await expect(list(page)).toBeVisible()
  const options = list(page).getByRole("option")
  // Prefix matches first, then those that merely contain the letter.
  await expect(options).toHaveText([/port/, /pvp/, /players/, /deprecated-key/])
  await expect(options.first()).toHaveAttribute("aria-selected", "true")
  await expect(editor(page)).toHaveAttribute("aria-activedescendant", (await options.first().getAttribute("id"))!)
  await expect(editor(page)).toHaveAttribute("aria-controls", (await list(page).getAttribute("id"))!)

  // The list hangs under the caret's line, not under the whole block.
  const caretLine = await settledBox(page.getByTestId("editor").locator('[data-line="4"]'))
  const panel = await settledBox(page.locator("[data-lp-code-completions]"))
  expect(Math.abs(panel.y - (caretLine.y + caretLine.height))).toBeLessThan(12)

  await page.keyboard.press("ArrowDown")
  await expect(options.nth(1)).toHaveAttribute("aria-selected", "true")
  await expect(page.locator('[data-lp-code-completions] [data-part="docs"]')).toHaveText("Docs for pvp.")
  await page.keyboard.press("Enter")
  await expect(list(page)).toBeHidden()
  await expect(text(page)).toHaveText(JSON.stringify("# managed\nlocked: yes\nport: 1\npvp: "))
  await expect(page.getByTestId("completed")).toHaveText("server.pvp")
  await expect(editor(page)).toBeFocused()

  // A value after the colon, taken with Tab.
  await page.keyboard.type("t")
  await expect(list(page).getByRole("option")).toHaveText([/true/])
  await page.keyboard.press("Tab")
  await expect(text(page)).toHaveText(JSON.stringify("# managed\nlocked: yes\nport: 1\npvp: true"))
  await expect(editor(page)).toBeFocused()
})

test("the list wraps, pages, closes on Escape and when nothing matches; Ctrl+Space opens it", async ({ page }) => {
  await atEnd(page)
  await page.keyboard.press("Control+Space")
  const options = list(page).getByRole("option")
  await expect(options).toHaveCount(6)
  await page.keyboard.press("ArrowUp")
  await expect(options.last()).toHaveAttribute("aria-selected", "true")
  await page.keyboard.press("Home")
  await expect(options.first()).toHaveAttribute("aria-selected", "true")
  await page.keyboard.press("PageDown")
  await expect(options.last()).toHaveAttribute("aria-selected", "true")
  // Deprecated items are struck through.
  await expect(options.last().locator(".line-through")).toHaveText("deprecated-key")
  await page.keyboard.press("Escape")
  await expect(list(page)).toBeHidden()
  // Ctrl+I asks too, for a desktop whose Ctrl+Space switches the layout.
  await page.keyboard.press("Control+KeyI")
  await expect(options).toHaveCount(6)
  await page.keyboard.press("Escape")
  await expect(list(page)).toBeHidden()

  // Closed, Enter is a line break as ever.
  await page.keyboard.press("Enter")
  await expect(text(page)).toHaveText(JSON.stringify("# managed\nlocked: yes\nport: 1\n\n"))

  await page.keyboard.type("zz")
  await page.waitForTimeout(200)
  await expect(list(page)).toBeHidden()

  // Leaving the word closes it.
  await page.keyboard.press("Enter")
  await page.keyboard.type("mo")
  await expect(list(page).getByRole("option")).toHaveText([/motd/])
  await page.keyboard.press("Space")
  await expect(list(page)).toBeHidden()
})

test("an answer overtaken by a newer question is dropped", async ({ page }) => {
  await page.getByTestId("slow").check()
  await atEnd(page)
  await page.keyboard.type("p")
  await page.waitForTimeout(150)
  await page.keyboard.type("o")
  await expect(list(page).getByRole("option")).toHaveText([/port/])
  // The slow first answer (every key) arrives now and must not replace the list.
  await page.waitForTimeout(500)
  await expect(list(page).getByRole("option")).toHaveText([/port/])
})

test("edits into locked lines are refused with the reason and the action", async ({ page }) => {
  const before = JSON.stringify("# managed\nlocked: yes\nport: 1\n")
  await editor(page).click()
  await page.keyboard.press("Control+Home")
  await page.keyboard.press("ArrowDown")
  await page.keyboard.press("End")
  await page.keyboard.type("x")
  await expect(text(page)).toHaveText(before)
  await expect(page.getByTestId("refused")).toHaveText("0-1: Managed by the panel.")
  const tip = page.locator("[data-lp-code-tip]")
  await expect(tip).toContainText("Managed by the panel.")
  await expect(tip).toHaveAttribute("role", "status")

  // Tab reaches the action, which runs and hands the keyboard back.
  await page.keyboard.press("Tab")
  await expect(tip.getByRole("button", { name: "Open panel" })).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(page.getByTestId("actions")).toHaveText("1")
  await expect(tip).toBeHidden()
  await expect(editor(page)).toBeFocused()

  // A new line right after the run is fine; joining it back is not.
  await page.keyboard.press("Enter")
  await expect(text(page)).toHaveText(JSON.stringify("# managed\nlocked: yes\n\nport: 1\n"))
  await page.keyboard.press("Backspace")
  await expect(text(page)).toHaveText(JSON.stringify("# managed\nlocked: yes\n\nport: 1\n"))
  await expect(tip).toBeVisible()
  // Moving the caret puts the note away.
  await page.keyboard.press("ArrowDown")
  await expect(tip).toBeHidden()

  // Deleting a selection inside the run, and cutting it.
  await page.keyboard.press("Control+Home")
  await page.keyboard.press("Shift+End")
  await page.keyboard.press("Delete")
  await page.keyboard.press("Control+X")
  await expect(text(page)).toHaveText(JSON.stringify("# managed\nlocked: yes\n\nport: 1\n"))

  // A paste at the start of the run is cancelled before it lands.
  await page.keyboard.press("Control+Home")
  const landed = await editor(page).evaluate((el) =>
    el.dispatchEvent(new InputEvent("beforeinput", { inputType: "insertFromPaste", data: "pasted", bubbles: true, cancelable: true })),
  )
  expect(landed).toBe(false)
  await expect(text(page)).toHaveText(JSON.stringify("# managed\nlocked: yes\n\nport: 1\n"))
})

test("an undo that would rewrite a locked line is refused", async ({ page }) => {
  await editor(page).click()
  await page.keyboard.press("Control+Home")
  // A line break above the run is allowed; the scenario then locks the new empty line too.
  await page.keyboard.press("Enter")
  await expect(text(page)).toHaveText(JSON.stringify("\n# managed\nlocked: yes\nport: 1\n"))
  await expect(page.getByTestId("editor").locator('[data-line="1"]')).toHaveAttribute("data-locked", "")
  await page.keyboard.press("Control+Z")
  await expect(text(page)).toHaveText(JSON.stringify("\n# managed\nlocked: yes\nport: 1\n"))
  await expect(page.getByTestId("refused")).toHaveText("0-2: Managed by the panel.")
  await page.keyboard.press("Escape")
  await expect(page.locator("[data-lp-code-tip]")).toBeHidden()
})

test("hovering a word shows its documentation; the gutter lock shows its reason", async ({ page }) => {
  const reader = page.getByTestId("reader")
  const line = await settledBox(reader.locator('[data-line="1"]'))
  await page.mouse.move(line.x + 8, line.y + line.height / 2)
  const tip = page.locator("[data-lp-code-tip]")
  await expect(tip).toHaveAttribute("role", "tooltip")
  await expect(tip).toContainText("The port to listen on.")
  await expect(tip.getByRole("link", { name: "Port docs" })).toHaveAttribute("href", "https://example.com/port")
  // The pointer can travel onto the tip without it going.
  const box = await settledBox(tip)
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 })
  await page.waitForTimeout(300)
  await expect(tip).toBeVisible()
  await page.mouse.move(0, 0)
  await expect(tip).toBeHidden()

  const locked = await settledBox(reader.locator('[data-line="2"]'))
  await expect(reader.locator('[data-line="2"] [data-part="locked"]')).toBeVisible()
  await page.mouse.move(locked.x - 5, locked.y + locked.height / 2)
  await expect(tip).toContainText("Read-only row.")
})

test("Alt+F1 shows the caret word's documentation and Escape hides it", async ({ page }) => {
  await editor(page).click()
  await page.keyboard.press("Control+Home")
  await page.keyboard.press("ArrowDown")
  await page.keyboard.press("ArrowDown")
  await page.keyboard.press("ArrowRight")
  await page.keyboard.press("Alt+F1")
  const tip = page.locator("[data-lp-code-tip]")
  await expect(tip).toContainText("The port to listen on.")
  await expect(editor(page)).toHaveAttribute("aria-describedby", (await tip.getAttribute("id"))!)
  await page.keyboard.press("Escape")
  await expect(tip).toBeHidden()
  await expect(editor(page)).toBeFocused()
})

test("axe finds nothing wrong with the list open", async ({ page }) => {
  await atEnd(page)
  await page.keyboard.type("p")
  await expect(list(page)).toBeVisible()
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .disableRules(["region", "landmark-one-main", "page-has-heading-one", "document-title", "html-has-lang", "color-contrast"])
    .analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([])
})

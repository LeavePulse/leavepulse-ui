import { expect, test } from "./fixtures"
import type { Locator, Page } from "@playwright/test"

/* A press where a person would make it: on the words, which the row's or card's link lies over. */
async function pressOn(page: Page, target: Locator) {
  await target.scrollIntoViewIfNeeded()
  const box = (await target.boundingBox())!
  await page.mouse.click(box.x + Math.min(20, box.width / 2), box.y + box.height / 2)
}

/* A mouse drag from one element to another, past the drag's slop first. */
async function dragTo(page: Page, from: Locator, to: Locator) {
  await from.scrollIntoViewIfNeeded()
  const a = (await from.boundingBox())!
  const b = (await to.boundingBox())!
  await page.mouse.move(a.x + 10, a.y + 6)
  await page.mouse.down()
  await page.mouse.move(a.x + 30, a.y + 24, { steps: 4 })
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 })
  await page.mouse.up()
}

test.beforeEach(async ({ page }) => {
  await page.goto("/tests/browser/?scenario=consumer-asks-125-sweep")
})

test("object row: a free body wraps under the title and the row grows; the row and its action press apart", async ({ page }) => {
  const row = page.getByTestId("row")
  const body = row.locator("[data-part=content]")
  await expect(body).toContainText("Spamming invites")
  const box = (await body.boundingBox())!
  expect(box.height).toBeGreaterThan(30)
  await pressOn(page, body)
  await expect(page.getByTestId("row-presses")).toHaveText("1:0")
  await page.getByTestId("row-action").click()
  await expect(page.getByTestId("row-presses")).toHaveText("1:1")
  await page.getByRole("button", { name: "Warning" }).press("Enter")
  await expect(page.getByTestId("row-presses")).toHaveText("2:1")
})

test("card: pressed as a whole while its own button stays its own, with no button inside a button", async ({ page }) => {
  const card = page.getByTestId("card")
  await pressOn(page, card.getByText("Three days left"))
  await expect(page.getByTestId("card-presses")).toHaveText("1:0")
  await page.getByTestId("card-action").click()
  await expect(page.getByTestId("card-presses")).toHaveText("1:1")
  expect(await card.locator("button button, [role=button] button").count()).toBe(0)
  await page.getByRole("button", { name: "Summer poster" }).focus()
  await page.keyboard.press("Space")
  await expect(page.getByTestId("card-presses")).toHaveText("2:1")
})

test("mentions: a trigger opens suggestions at the caret, arrows and Enter take one, the host's Enter waits", async ({ page }) => {
  const box = page.getByRole("textbox", { name: "Message" })
  await box.click()
  await box.pressSequentially("hi @m")
  const list = page.locator("[data-lp-mentions]")
  await expect(list.getByRole("option")).toHaveCount(2)
  const fieldBox = (await box.boundingBox())!
  const listBox = (await list.boundingBox())!
  expect(listBox.y).toBeGreaterThan(fieldBox.y)
  expect(listBox.y).toBeLessThan(fieldBox.y + fieldBox.height + 40)
  await expect(box).toHaveAttribute("aria-expanded", "true")
  await page.keyboard.press("ArrowDown")
  await expect(list.getByRole("option", { name: /max/ })).toHaveAttribute("aria-selected", "true")
  await page.keyboard.press("Enter")
  await expect(page.getByTestId("message")).toHaveText("hi <@2>")
  await expect(page.getByTestId("sent")).toHaveText("0")
  await expect(page.getByTestId("mention")).toHaveText("@2@3-8")
  await expect(list).toHaveCount(0)
  await page.keyboard.press("Enter")
  await expect(page.getByTestId("sent")).toHaveText("1")
})

test("mentions: Escape closes until the caret leaves the trigger; a click picks; an input works too", async ({ page }) => {
  const box = page.getByRole("textbox", { name: "Message" })
  await box.click()
  await box.pressSequentially("#ru")
  const list = page.locator("[data-lp-mentions]")
  await expect(list.getByRole("option")).toHaveCount(1)
  await page.keyboard.press("Escape")
  await expect(list).toHaveCount(0)
  await box.pressSequentially("l")
  await expect(list).toHaveCount(0)
  const input = page.getByRole("textbox", { name: "Channel" })
  await input.click()
  await input.pressSequentially("see #n")
  await list.getByRole("option", { name: /news/ }).click()
  await expect(page.getByTestId("short")).toHaveText("see #news")
})

test("pickFiles opens the browser's picker from a press and hands back the files", async ({ page }) => {
  const chooser = page.waitForEvent("filechooser")
  await page.getByTestId("import").click()
  const fc = await chooser
  expect(fc.isMultiple()).toBe(true)
  await fc.setFiles([{ name: "a.txt", mimeType: "text/plain", buffer: Buffer.from("a") }, { name: "b.txt", mimeType: "text/plain", buffer: Buffer.from("b") }])
  await expect(page.getByTestId("picked")).toHaveText("a.txt,b.txt")
  await expect(page.locator("[data-lp-file-picker]")).toHaveCount(0)
})

test("week grid: days over hours, overlapping events side by side, whole-day ones on top, a drag moves one", async ({ page }) => {
  const week = page.getByTestId("week")
  await week.scrollIntoViewIfNeeded()
  await expect(week.getByRole("heading")).toContainText(/1[34]/)
  const standup = week.locator("[data-part=event]", { hasText: "Standup" })
  const review = week.locator("[data-part=event]", { hasText: "Review" })
  const a = (await standup.boundingBox())!
  const b = (await review.boundingBox())!
  expect(b.x).toBeGreaterThan(a.x + a.width - 4)
  expect(Math.abs(b.y - a.y - a.height / 2)).toBeLessThan(6)
  await expect(week.locator("[data-part=gutter]")).toBeVisible()
  await expect(week.locator("[data-part=event]", { hasText: "Wipe" })).toBeVisible()
  await week.locator('[data-drop-zone="2026-11-16|720"]').scrollIntoViewIfNeeded()
  await dragTo(page, standup, week.locator('[data-drop-zone="2026-11-16|720"]'))
  await expect(page.getByTestId("moved")).toHaveText("standup:16:12:0:-")
  await week.getByRole("button", { name: "Next week" }).click()
  await expect(week.getByRole("heading")).toContainText(/2[01]/)
})

test("week grid with lanes: rows per lane, an event dragged to another day and lane", async ({ page }) => {
  const lanes = page.getByTestId("lanes")
  await expect(lanes.locator("[data-part=lane]")).toHaveText(["Events team", "Moderators"])
  await dragTo(page, lanes.locator("[data-part=event]", { hasText: "Raid night" }), lanes.locator('[data-drop-zone="2026-11-19|mods"]'))
  await expect(page.getByTestId("moved")).toHaveText("raid:19:20:0:mods")
})

test("choice markers fill with the pick; a segmented track and a link button; pressable chips", async ({ page }) => {
  const quiz = page.getByTestId("quiz")
  await expect(quiz.locator("[data-part=marker]")).toHaveText(["A", "B", "C"])
  await quiz.getByText("Rome").click()
  const fill = (i: number) => quiz.locator("[data-part=marker]").nth(i).evaluate((el) => getComputedStyle(el).backgroundColor)
  await expect.poll(() => fill(1)).not.toBe(await fill(0))
  await expect(page.getByTestId("quiz-many").locator("[data-part=marker]")).toHaveText(["A", "B", "C"])
  const segments = page.getByTestId("segments").locator("[data-part=segment]")
  await expect(segments).toHaveCount(4)
  await expect(segments.nth(2)).toHaveAttribute("aria-current", "step")
  // A part without a label is as wide as one with: the bar is split evenly.
  await expect.poll(async () => Math.round((await segments.nth(2).boundingBox())!.width - (await segments.nth(0).boundingBox())!.width)).toBe(0)
  expect((await segments.nth(3).boundingBox())!.width).toBeGreaterThan(40)
  await expect(page.getByTestId("segments").locator("[data-part=legend] li")).toHaveCount(2)
  await expect(page.getByTestId("segments").getByRole("progressbar")).toHaveAttribute("aria-valuetext", "Right: 1, Wrong: 1")
  const link = page.getByTestId("link-button")
  await expect(link).toHaveJSProperty("tagName", "BUTTON")
  const lh = (await link.boundingBox())!.height
  expect(lh).toBeLessThan(26)
  await link.click()
  await expect(page.getByTestId("link-presses")).toHaveText("1")
  const role = page.getByTestId("role-chip")
  await expect(role).toHaveJSProperty("tagName", "BUTTON")
  await expect(role).toHaveAttribute("aria-pressed", "false")
  await role.click()
  await expect(role).toHaveAttribute("aria-pressed", "true")
  const tag = page.getByTestId("tag-chip")
  await tag.locator("[data-part=press]").click()
  await tag.getByRole("button", { name: "Remove" }).click()
  await expect(page.getByTestId("chips")).toHaveText("true:1:1")
  expect(await tag.locator("button button").count()).toBe(0)
  const wrap = (await page.getByTestId("wrap-chip").boundingBox())!
  expect(wrap.height).toBeGreaterThan(28)
})

test("card: an external link opens in a new tab", async ({ page }) => {
  const link = page.getByTestId("card-external").locator("[data-part=link]")
  await expect(link).toHaveAttribute("href", "https://example.com/")
  await expect(link).toHaveAttribute("target", "_blank")
  await expect(link).toHaveAttribute("rel", "noopener noreferrer")
})

test("stat: a tile with select is one button that reports being pressed", async ({ page }) => {
  const stat = page.getByTestId("stat")
  const surface = stat.getByRole("button", { name: "On vacation" })
  await expect(surface).toHaveAttribute("aria-pressed", "false")
  await pressOn(page, stat.getByText("On vacation"))
  await expect(surface).toHaveAttribute("aria-pressed", "true")
  await expect(stat).toHaveAttribute("data-pressed", "")
})

test("select: v-model:open opens the list from elsewhere and follows it closing", async ({ page }) => {
  await page.getByTestId("open-select").click()
  await expect(page.getByRole("option", { name: "Pear" })).toBeVisible()
  await page.getByRole("option", { name: "Pear" }).click()
  await expect(page.getByTestId("select-open")).toHaveText("false")
  await expect(page.getByTestId("select")).toContainText("Pear")
})

test("select: opened through v-model:open inside a window stays open", async ({ page }) => {
  await page.getByTestId("open-modal-select").click()
  await expect(page.getByRole("option", { name: "Apple" })).toBeVisible()
  await page.waitForTimeout(400)
  await expect(page.getByRole("option", { name: "Apple" })).toBeVisible()
})

test("card: a control inside a wrapper of a raised pressable card stays its own", async ({ page }) => {
  await page.getByTestId("card-nested-action").click()
  await expect(page.getByTestId("card-nested-presses")).toHaveText("0:1")
  await pressOn(page, page.getByTestId("card-nested").getByText("Linked poster"))
  await expect(page.getByTestId("card-nested-presses")).toHaveText("1:1")
})

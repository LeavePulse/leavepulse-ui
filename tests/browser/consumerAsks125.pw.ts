import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => {
  await page.goto("/tests/browser/?scenario=consumer-asks-125")
})

/* Selects `from`..`to` in a field the way a person would end up with it: focused, then the range set. */
async function selectIn(page: import("@playwright/test").Page, testId: string, word: string) {
  const field = page.getByTestId(testId).locator("xpath=descendant-or-self::*[self::textarea or self::input]").first()
  await field.focus()
  await field.evaluate((el: HTMLTextAreaElement | HTMLInputElement, w: string) => {
    const at = el.value.indexOf(w)
    el.setSelectionRange(at, at + w.length)
    el.dispatchEvent(new Event("select", { bubbles: true }))
  }, word)
  return field
}

test("selection actions: a selection inside a textarea shows the pill at the words and replaces just them", async ({ page }) => {
  const field = await selectIn(page, "note", "Churn it first thing Saturday.")
  const pill = page.locator("[data-lp-selection-pill]")
  await expect(pill).toBeVisible()
  // The pill sits near the selected words (the second sentence, on the field's first line), not at the page's corner.
  const fieldBox = (await field.boundingBox())!
  const pillBox = (await pill.boundingBox())!
  expect(pillBox.y).toBeGreaterThan(fieldBox.y)
  expect(pillBox.y).toBeLessThan(fieldBox.y + fieldBox.height + 60)
  expect(pillBox.x).toBeGreaterThan(fieldBox.x + 40)
  await pill.getByRole("button", { name: "Shorten" }).click()
  await expect(page.getByTestId("note-value")).toHaveText("Pistachio holds the top slot all weekend. Churn early.")
  await expect(page.getByTestId("picked")).toHaveText("shorten:Churn it first thing Saturday.:42-72:TEXTAREA")
  await expect(page.getByTestId("replaced")).toHaveText("Churn it first thing Saturday.->Churn early.@42-54")
  // The new words are left selected, and the pill does not come back for them.
  expect(await field.evaluate((el: HTMLTextAreaElement) => el.value.slice(el.selectionStart, el.selectionEnd))).toBe("Churn early.")
  await expect(pill).toHaveCount(0)
})

test("selection actions: an input works the same, and Escape gives the selection back", async ({ page }) => {
  const field = await selectIn(page, "title", "flavour")
  const pill = page.locator("[data-lp-selection-pill]")
  await expect(pill).toBeVisible()
  await page.keyboard.press("Alt+Enter")
  await expect(pill.getByRole("button", { name: "Shorten" })).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(pill).toHaveCount(0)
  await expect(field).toBeFocused()
  expect(await field.evaluate((el: HTMLInputElement) => el.value.slice(el.selectionStart!, el.selectionEnd!))).toBe("flavour")
  await selectIn(page, "title", "plan")
  await expect(pill).toBeVisible()
  await pill.getByRole("button", { name: "Upper" }).click()
  await expect(page.getByTestId("title-value")).toHaveText("Weekend flavour PLAN")
})

test("selection actions: a collapsed caret in the field closes the pill", async ({ page }) => {
  const field = await selectIn(page, "note", "Pistachio")
  const pill = page.locator("[data-lp-selection-pill]")
  await expect(pill).toBeVisible()
  await field.evaluate((el: HTMLTextAreaElement) => {
    el.setSelectionRange(3, 3)
    el.dispatchEvent(new Event("select", { bubbles: true }))
  })
  await page.keyboard.press("ArrowRight")
  await expect(pill).toHaveCount(0)
})

test("markdown: partial text streams in safely, marks read as meant, then the finished text", async ({ page }) => {
  const md = page.getByTestId("md")
  await page.getByRole("button", { name: "feed-a", exact: true }).click()
  await expect(md.locator("h4")).toHaveText("Plan")
  await expect(md.locator("[data-part=caret]")).toHaveCount(1)
  await page.getByRole("button", { name: "feed-b", exact: true }).click()
  // "Churn **pistac" is already bold, without the stars.
  await expect(md.locator("strong")).toHaveText(/^pistac/)
  await expect(md).not.toContainText("**")
  await page.getByRole("button", { name: "feed-c", exact: true }).click()
  await expect(md.locator("li")).toHaveCount(2)
  await expect(md.locator("[data-part=code][data-open]")).toHaveCount(1)
  await page.getByRole("button", { name: "feed-all", exact: true }).click()
  await expect(md.locator("[data-part=caret]")).toHaveCount(0)
  await expect(md.locator("[data-part=code][data-open]")).toHaveCount(0)
  await expect(md.locator("code").filter({ hasText: "vanilla" })).toHaveCount(1)
  await expect(md.locator("a[href='https://example.com']")).toHaveAttribute("rel", "noopener noreferrer")
  await expect(md.locator("[data-part=mention]")).toHaveText("@mira")
  await expect(md).not.toHaveAttribute("aria-busy", "true")
})

test("markdown: no HTML and no unsafe links", async ({ page }) => {
  const md = page.getByTestId("md-safe")
  await expect(md.locator("a")).toHaveCount(0)
  await expect(md.locator("b")).toHaveCount(0)
  await expect(md).toContainText("bad and <b>not html</b>")
})

test("thread: opens at the bottom and follows growth, lets go on scroll up, jumps back", async ({ page }) => {
  const scroller = page.getByTestId("thread").locator("[data-part=scroller]")
  const gap = () => scroller.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight)
  await expect.poll(gap).toBeLessThan(4)
  await page.getByTestId("grow").click()
  await page.getByTestId("grow").click()
  await expect.poll(gap).toBeLessThan(4)
  await scroller.evaluate((el) => el.scrollBy(0, -300))
  const jump = page.locator("[data-lp-chat-jump]")
  await expect(jump).toBeVisible()
  const before = await scroller.evaluate((el) => el.scrollTop)
  await page.getByTestId("grow").click()
  await page.waitForTimeout(100)
  expect(await scroller.evaluate((el) => el.scrollTop)).toBe(before)
  await jump.click()
  await expect.poll(gap).toBeLessThan(4)
  await expect(jump).toHaveCount(0)
})

test("thread: following growth glides down over a few frames instead of jumping", async ({ page }) => {
  const scroller = page.getByTestId("thread").locator("[data-part=scroller]")
  const gap = () => scroller.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight)
  await expect.poll(gap).toBeLessThan(4)
  const trail = await scroller.evaluate(async (el) => {
    const button = document.querySelector<HTMLButtonElement>("[data-testid=grow]")!
    button.click()
    button.click()
    button.click()
    const gaps: number[] = []
    for (let i = 0; i < 40; i++) {
      await new Promise((done) => requestAnimationFrame(done))
      gaps.push(el.scrollHeight - el.scrollTop - el.clientHeight)
    }
    return gaps
  })
  expect(trail.some((g) => g > 4)).toBe(true)
  expect(trail.at(-1)!).toBeLessThan(4)
})

test("thread: scrolls with the kit's bar, not the browser's", async ({ page }) => {
  const scroller = page.getByTestId("thread").locator("[data-part=scroller]")
  await expect(scroller.locator(":scope > [data-lp-panel-scrollbar]")).toHaveCount(1)
  expect(await scroller.evaluate((el) => getComputedStyle(el).scrollbarWidth)).toBe("none")
})

test("thread: loading older keeps the turns on screen where they were", async ({ page }) => {
  const scroller = page.getByTestId("thread").locator("[data-part=scroller]")
  const turn = page.locator("[data-turn='0']")
  await scroller.evaluate((el) => el.scrollTo({ top: 0 }))
  await expect(page.getByTestId("older-loads")).toHaveText("1")
  await expect(page.locator("[data-turn='100']")).toHaveCount(1)
  const top = (await turn.boundingBox())!.y
  const box = (await scroller.boundingBox())!
  // The first old turn stays in view near where it was, not pushed off by the five above it.
  expect(top).toBeGreaterThan(box.y - 10)
  expect(top).toBeLessThan(box.y + box.height)
})

test("parts: sent files as chips, restored trace counts steps, prose diff wraps", async ({ page }) => {
  const chips = page.getByTestId("chips").locator("[data-part=file]")
  await expect(chips).toHaveCount(2)
  await expect(page.getByTestId("chips").locator("[data-part=remove]")).toHaveCount(0)
  await expect(page.getByTestId("chips").locator("img[data-part=thumb]")).toHaveCount(1)
  await expect(page.getByTestId("with-files").locator("[data-part=file]")).toHaveCount(2)
  await expect(page.getByTestId("restored").locator("[data-part=header]")).toHaveText("Steps: 3")
  const fits = (id: string) => page.getByTestId(id).locator("[data-part=body]").evaluate((el) => el.scrollWidth <= el.clientWidth + 1)
  expect(await fits("prose-diff")).toBe(true)
  expect(await fits("code-diff")).toBe(false)
})

test("hints: news with `when` false leaves no dot on its page until it turns true", async ({ page }) => {
  const row = (name: string) => page.getByTestId("news").getByRole("button", { name })
  const dot = (name: string) => row(name).locator("span.size-2.rounded-full.bg-brand")
  await expect(dot("All page")).toHaveCount(1)
  await expect(dot("Owner page")).toHaveCount(0)
  await page.getByTestId("owner").check()
  await expect(dot("Owner page")).toHaveCount(1)
})

test("row: a mark in the meta shows its tooltip, a click on it opens the row, a right click anywhere opens the row's menu", async ({ page }) => {
  const mark = page.getByTestId("row-mark")
  await mark.hover()
  await expect(page.getByText("Possible double staff").first()).toBeVisible()
  await mark.click()
  await expect(page.getByTestId("row-opened")).toHaveText("1")
  await page.mouse.move(0, 0)
  await page.keyboard.press("Escape")
  await page.getByTestId("rows").locator("[data-lp-person-row]").click({ button: "right", position: { x: 300, y: 20 } })
  await page.getByRole("menuitem", { name: "Open card" }).click()
  await expect(page.getByTestId("row-menu")).toHaveText("card")
})

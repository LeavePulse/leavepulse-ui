import type { Page } from "@playwright/test"
import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => page.goto("/tests/browser/?scenario=ghost-bits"))

const words = (page: Page) => page.locator("[data-lp-ghost-word]")

test("ghost input: waits for the pause, then streams the suggestion in word by word", async ({ page }) => {
  const input = page.getByLabel("Draft")
  await input.pressSequentially("hi")
  await page.waitForTimeout(300)
  await expect(words(page)).toHaveCount(0)
  // Once it starts, the words come one after another, not all at once.
  await expect(words(page).first()).toBeVisible({ timeout: 2000 })
  const early = await words(page).count()
  expect(early).toBeLessThan(6)
  await expect(words(page)).toHaveCount(6)
  await expect(page.locator("[data-lp-ghost]")).toHaveText(" sam, quick update on the launch")
})

test("ghost input: → takes one word, Tab the rest", async ({ page }) => {
  const input = page.getByLabel("Draft")
  await input.pressSequentially("hi")
  await expect(words(page)).toHaveCount(6)
  await input.press("ArrowRight")
  await expect(page.getByTestId("line")).toHaveText("hi sam,")
  await expect(input).toHaveValue("hi sam,")
  await input.press("Tab")
  await expect(input).toHaveValue("hi sam, quick update on the launch")
  await expect(input).toBeFocused()
  await expect(page.getByTestId("taken")).toHaveText("sam,| quick update on the launch")
})

test("ghost input: pressing a grey word takes everything up to and including it", async ({ page }) => {
  const input = page.getByLabel("Draft")
  await input.pressSequentially("hi")
  await expect(words(page)).toHaveCount(6)
  await words(page).filter({ hasText: "update" }).click()
  await expect(input).toHaveValue("hi sam, quick update")
  await expect(input).toBeFocused()
  // What is left keeps showing after the caret.
  await expect(page.locator("[data-lp-ghost]")).toHaveText(" on the launch")
})

/* Selects `text` inside the host the way a drag would. */
async function select(page: Page, testid: string, text: string) {
  await page.getByTestId(testid).evaluate((host, text) => {
    const walker = host.ownerDocument.createTreeWalker(host, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const at = n.textContent!.indexOf(text)
      if (at < 0) continue
      const range = host.ownerDocument.createRange()
      range.setStart(n, at)
      range.setEnd(n, at + text.length)
      const sel = host.ownerDocument.getSelection()!
      sel.removeAllRanges()
      sel.addRange(range)
      return
    }
    throw new Error(`no ${text}`)
  }, text)
}

const pill = (page: Page) => page.locator("[data-lp-selection-pill]")

test("selection actions: the pill sits under the selection; rewrite thinks, then the words arrive in place", async ({ page }) => {
  await select(page, "model-host", "Churn it first thing Saturday.")
  await expect(pill(page)).toHaveAttribute("data-phase", "actions")
  const sel = await page.evaluate(() => getSelection()!.getRangeAt(0).getBoundingClientRect().bottom)
  const box = (await pill(page).boundingBox())!
  expect(box.y).toBeGreaterThan(sel)
  expect(box.y - sel).toBeLessThan(20)

  // Watched from inside the page: the words are plain text again once they have arrived, sooner than a busy machine asks.
  await page.getByTestId("model-host").evaluate((host) => {
    const seen = new Set<string>()
    const look = () => {
      for (const el of host.querySelectorAll("[data-lp-rewrite] .lp-reveal__part--in")) seen.add(getComputedStyle(el).animationDelay)
      Object.assign(window, { __delays: [...seen] })
    }
    look()
    new MutationObserver(look).observe(host, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] })
  })
  await pill(page).getByRole("button", { name: "Rewrite" }).click()
  await expect(pill(page)).toHaveAttribute("data-phase", "thinking")
  await expect(pill(page)).toContainText("Thinking")
  await page.waitForTimeout(150)
  await expect(pill(page)).toHaveAttribute("data-phase", "thinking")
  await expect(pill(page)).toHaveCount(0)
  // Arriving out of a blur, word by word.
  expect(await page.evaluate(() => (window as unknown as { __delays: string[] }).__delays)).toHaveLength(5)
  await expect(page.getByTestId("draft")).toHaveText("Pistachio holds the top slot all weekend. Make it early on Saturday.")
  await expect(page.getByTestId("replaced")).toHaveText("Churn it first thing Saturday.->Make it early on Saturday.@42")
})

test("selection actions: a new selection while the pill is open moves the pill under it", async ({ page }) => {
  const gapAndOffset = async () => {
    const sel = await page.evaluate(() => {
      const r = getSelection()!.getRangeAt(0).getBoundingClientRect()
      return { bottom: r.bottom, mid: r.left + r.width / 2 }
    })
    const box = (await pill(page).boundingBox())!
    return { gap: box.y - sel.bottom, off: box.x + box.width / 2 - sel.mid }
  }
  // The first pick by hand (a double-click), the second by the keyboard-free API, as a script or a
  // shift-click would: nothing scrolls or resizes in between, so only the new selection can move it.
  await page.getByTestId("model-host").getByText("Pistachio", { exact: false }).first().dblclick({ position: { x: 20, y: 10 } })
  await expect(pill(page)).toHaveAttribute("data-phase", "actions")
  await page.waitForTimeout(300)
  await select(page, "model-host", "Saturday")
  // Centred under it, give or take the edge padding the pill keeps from the viewport.
  await expect.poll(async () => Math.abs((await gapAndOffset()).off)).toBeLessThan(30)
  const { gap } = await gapAndOffset()
  expect(gap).toBeGreaterThan(0)
  expect(gap).toBeLessThan(20)
})

test("selection actions: keyboard — shortcut into the pill, arrows, Escape gives focus and selection back", async ({ page }) => {
  await page.getByTestId("before").focus()
  await select(page, "model-host", "top slot")
  await expect(pill(page)).toBeVisible()
  await page.keyboard.press("Alt+Enter")
  const explain = pill(page).getByRole("button", { name: "Explain" })
  await expect(explain).toBeFocused()
  await page.keyboard.press("ArrowRight")
  await expect(pill(page).getByRole("button", { name: "Rewrite" })).toBeFocused()
  // The rest hide behind the chevron; → reaches it, Enter opens them.
  await page.keyboard.press("ArrowRight")
  await expect(pill(page).getByRole("button", { name: "More actions" })).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(pill(page).getByRole("button", { name: "Tone" })).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(pill(page)).toHaveCount(0)
  await expect(page.getByTestId("before")).toBeFocused()
  expect(await page.evaluate(() => getSelection()!.toString())).toBe("top slot")
})

test("selection actions: a note action opens the pill into a note with the answer", async ({ page }) => {
  await select(page, "model-host", "Churn it")
  await page.keyboard.press("Alt+Enter")
  await page.keyboard.press("Enter")
  await expect(pill(page)).toHaveAttribute("data-phase", "thinking")
  await expect(pill(page)).toHaveAttribute("data-phase", "note")
  await expect(pill(page).locator("[data-part=note]")).toContainText("It means make it early.")
  // The pill grows into the note's width (w-72) over the medium duration.
  await expect.poll(async () => (await pill(page).boundingBox())!.width).toBeGreaterThan(280)
  await expect(pill(page).getByRole("button", { name: "Close" })).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(pill(page)).toHaveCount(0)
  await expect(page.getByTestId("draft")).toContainText("Churn it first")
})

test("selection actions: the action event can hand back text; slot content changes in place", async ({ page }) => {
  await select(page, "dom-host", "churn")
  await pill(page).getByRole("button", { name: "More actions" }).click()
  await pill(page).getByRole("button", { name: "Tone" }).click()
  await expect(page.getByTestId("dom-host")).toHaveText("Plain words to CHURN through here.")
  await expect(page.getByTestId("dom-host").locator("[data-lp-rewrite]")).toHaveCount(0)
  await expect(page.getByTestId("chosen")).toHaveText("tone")
})

test("selection actions: default labels, right-click lists the actions, nothing selected closes the pill", async ({ page }) => {
  await select(page, "slot-host", "own words")
  await expect(pill(page).getByRole("button", { name: "Explain" })).toBeVisible()
  await expect(pill(page).getByRole("button", { name: "Improve" })).toBeVisible()
  await expect(pill(page).getByRole("button", { name: "Shorten" })).toHaveCount(0)
  const box = (await page.evaluate(() => {
    const r = getSelection()!.getRangeAt(0).getBoundingClientRect()
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
  }))
  await page.mouse.click(box.x, box.y, { button: "right" })
  const menu = page.locator("[data-lp-context-menu-panel]")
  await expect(menu.getByRole("menuitem", { name: "Shorten" })).toBeVisible()
  await expect(menu.getByRole("menuitem", { name: "Copy" })).toBeVisible()
  await page.keyboard.press("Escape")
  await page.evaluate(() => getSelection()!.removeAllRanges())
  await expect(pill(page)).toHaveCount(0)
})

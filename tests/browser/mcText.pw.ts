import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => page.goto("/tests/browser/?scenario=mc-text"))

const select = (page: import("@playwright/test").Page, id: string, word: string) =>
  page.getByTestId(id).locator("textarea").evaluate((t: HTMLTextAreaElement, w) => {
    const i = t.value.indexOf(w)
    t.focus()
    t.setSelectionRange(i, i + w.length)
    t.dispatchEvent(new Event("select"))
  }, word)

test("mc text: a swatch colours the selection, the text after keeps its style, the preview follows", async ({ page }) => {
  await select(page, "legacy", "world")
  await page.getByTestId("legacy").locator("[data-mc-color]").click()
  await page.locator('[data-mc-swatch="c"]').click()
  await expect(page.getByTestId("legacy-value")).toHaveText("§aHello §cworld")
  await expect(page.getByTestId("legacy").locator('[data-part="run"]', { hasText: "world" })).toHaveCSS("color", "rgb(255, 85, 85)")
})

test("mc text: Ctrl+B presses Bold, Ctrl+Z takes the edit back", async ({ page }) => {
  await select(page, "legacy", "Hello")
  await page.keyboard.press("Control+b")
  await expect(page.getByTestId("legacy-value")).toHaveText("§a§lHello§a world")
  await expect(page.getByTestId("legacy").locator('[data-mc-deco="bold"]')).toHaveAttribute("aria-pressed", "true")
  await page.waitForTimeout(300)
  await page.keyboard.press("Control+z")
  await expect(page.getByTestId("legacy-value")).toHaveText("§aHello world")
})

test("mc text: MiniMessage wraps the selection and keeps the tags it does not draw", async ({ page }) => {
  await page.getByTestId("mini").locator("textarea").evaluate((t: HTMLTextAreaElement) => {
    t.focus()
    t.setSelectionRange(0, 0)
    t.dispatchEvent(new Event("select"))
  })
  await page.getByTestId("mini").locator('[data-mc-deco="italic"]').click()
  await expect(page.getByTestId("mini-value")).toHaveText("<italic>Hi <click:open_url:'https://x'>there</click></italic>")
  await expect(page.getByTestId("mini").locator('[data-part="raw"]').first()).toHaveText("<click:open_url:'https://x'>")
})

test("mc text: the right-click menu offers Format and Colour", async ({ page }) => {
  await page.getByTestId("legacy").locator("textarea").click({ button: "right" })
  await expect(page.getByRole("menuitem", { name: "Format" })).toBeVisible()
  await expect(page.getByRole("menuitem", { name: "Colour" })).toBeVisible()
})

test("mc text: the obfuscation timer runs only while there is obfuscated text on screen and the window is awake", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __ticking: Set<number> }
    w.__ticking = new Set()
    const set = window.setInterval.bind(window)
    const clear = window.clearInterval.bind(window)
    window.setInterval = ((fn: TimerHandler, ms?: number, ...rest: unknown[]) => {
      const id = set(fn, ms, ...rest)
      if (ms === 90) w.__ticking.add(id)
      return id
    }) as typeof window.setInterval
    window.clearInterval = ((id?: number) => {
      if (id !== undefined) w.__ticking.delete(id)
      clear(id)
    }) as typeof window.clearInterval
  })
  const ticking = () => page.evaluate(() => (window as unknown as { __ticking: Set<number> }).__ticking.size)
  await page.goto("/tests/browser/?scenario=mc-text")
  await expect(page.getByTestId("shown")).toHaveText("plain text")
  expect(await ticking()).toBe(0)
  await page.getByRole("button", { name: "Obfuscate", exact: true }).click()
  await expect.poll(ticking).toBe(1)
  const first = await page.getByTestId("shown").textContent()
  await expect.poll(() => page.getByTestId("shown").textContent()).not.toBe(first)
  await page.getByRole("button", { name: "Save power" }).click()
  await expect.poll(ticking).toBe(0)
  await page.getByRole("button", { name: "Wake" }).click()
  await expect.poll(ticking).toBe(1)
  await page.getByRole("button", { name: "Plain" }).click()
  await expect.poll(ticking).toBe(0)
})

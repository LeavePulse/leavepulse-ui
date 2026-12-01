import { expect, test } from "./fixtures"
import type { Locator } from "@playwright/test"

test.beforeEach(async ({ page }) => page.goto("/tests/browser/?scenario=like-bits"))

/* The columns of a like button's count: how many glyphs each holds right now (2 while it rolls). */
const columns = (button: Locator) =>
  button.locator(".lp-roll__col").evaluateAll((cols) => cols.map((c) => ({ glyphs: c.children.length, delay: (c as HTMLElement).style.getPropertyValue("--lp-roll-delay") })))
// Scripted animations only: a CSS colour transition is not motion.
const running = (el: Locator) =>
  el.evaluate((e) => e.getAnimations({ subtree: true }).filter((a) => a.playState === "running" && !(a instanceof CSSTransition) && !(a instanceof CSSAnimation)).length)

test("like: the heart fills, a ring and seven pairs of dots burst, the count goes up with its changed digits rolling right to left", async ({ page }) => {
  const like = page.getByTestId("like")
  await expect(like).toHaveAttribute("aria-pressed", "false")
  await expect(like).toHaveAccessibleName("Like 19")
  await expect(like.locator("[data-part=heart] > span.rounded-full")).toHaveCount(15) // the disc and 14 dots
  await like.click()
  await expect(page.getByTestId("like-state")).toHaveText("true 20")
  await expect(like).toHaveAttribute("aria-pressed", "true")
  // The heart, the disc and the 14 dots move at once.
  expect(await running(like.locator("[data-part=heart]"))).toBeGreaterThanOrEqual(16)
  // 19 → 20: both digits changed; the ones goes first, the tens a beat after.
  await expect.poll(() => columns(like)).toEqual([
    { glyphs: 2, delay: "70ms" },
    { glyphs: 2, delay: "0ms" },
  ])
  await expect(like.locator(".lp-roll-up-enter-active").first()).toBeAttached()
  // It all lands: one glyph per column, nothing moving, the heart round again.
  await expect.poll(() => columns(like), { timeout: 3000 }).toEqual([
    { glyphs: 1, delay: "70ms" },
    { glyphs: 1, delay: "0ms" },
  ])
  await expect.poll(() => running(like.locator("[data-part=heart]")), { timeout: 3000 }).toBe(0)
  await expect(like).toHaveAccessibleName("Like 20")
})

test("only the digits that changed roll: 10 → 11 leaves the tens still", async ({ page }) => {
  const ten = page.getByTestId("ten")
  await ten.click()
  await expect.poll(() => columns(ten)).toEqual([
    { glyphs: 1, delay: "0ms" },
    { glyphs: 2, delay: "0ms" },
  ])
})

test("unliking rolls the digits down, without a burst", async ({ page }) => {
  const like = page.getByTestId("like")
  await like.click()
  await expect.poll(() => running(like.locator("[data-part=heart]")), { timeout: 3000 }).toBe(0)
  await page.waitForTimeout(600)
  await like.click()
  await expect(page.getByTestId("like-state")).toHaveText("false 19")
  await expect(like.locator(".lp-roll-down-enter-active").first()).toBeAttached()
  await expect(like.locator(".lp-roll-up-enter-active")).toHaveCount(0)
  expect(await like.locator("[data-part=heart] > span.rounded-full").evaluateAll((els) => els.filter((e) => e.getAnimations().length).length)).toBe(0)
})

test("keyboard: Tab in, a ring, Space and Enter toggle; Shift+F10 opens like/unlike and copy", async ({ page }) => {
  await page.getByTestId("pre-like").focus()
  await page.keyboard.press("Tab")
  const like = page.getByTestId("like")
  await expect(like).toBeFocused()
  expect(await like.evaluate((e) => getComputedStyle(e).boxShadow)).not.toBe("none")
  await page.keyboard.press("Space")
  await expect(page.getByTestId("like-state")).toHaveText("true 20")
  await page.keyboard.press("Enter")
  await expect(page.getByTestId("like-state")).toHaveText("false 19")
  await page.keyboard.press("Shift+F10")
  await expect(page.getByRole("menuitem", { name: "Copy count" })).toBeVisible()
  await page.getByRole("menuitem", { name: "Like" }).click()
  await expect(page.getByTestId("like-state")).toHaveText("true 20")
  await expect(like).toBeFocused()
  await like.click({ button: "right" })
  await expect(page.getByRole("menuitem", { name: "Unlike" })).toBeVisible()
  await page.keyboard.press("Escape")
  // Without a count there is nothing to copy.
  await page.getByTestId("bare").click({ button: "right" })
  await expect(page.getByRole("menuitem", { name: "Like" })).toBeVisible()
  await expect(page.getByRole("menuitem", { name: "Copy count" })).toHaveCount(0)
})

test("reduced motion: the heart just fills, nothing bursts", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  const like = page.getByTestId("like")
  await like.click()
  await expect(like).toHaveAttribute("aria-pressed", "true")
  expect(await running(like.locator("[data-part=heart]"))).toBe(0)
})

test.describe("reactions", () => {
  const openPicker = async (page: import("@playwright/test").Page) => {
    await page.getByRole("button", { name: "Add reaction" }).click()
    const picker = page.getByRole("dialog", { name: "Add reaction" })
    await expect(picker).toBeVisible()
    await page.waitForTimeout(400)
    return picker
  }
  const glyphScale = (button: Locator) => button.locator("span").first().evaluate((e) => getComputedStyle(e).scale)

  test("the emoji under the pointer pops to full size alone and shows its name", async ({ page }) => {
    const picker = await openPicker(page)
    const heart = picker.getByRole("button", { name: "red heart" })
    const fire = picker.getByRole("button", { name: "fire" })
    await heart.hover()
    await expect.poll(() => glyphScale(heart)).toBe("1")
    // The neighbours stay as they are: no falloff.
    expect(await glyphScale(picker.getByRole("button", { name: "thumbs up" }))).toBe("0.8")
    expect(await glyphScale(picker.getByRole("button", { name: "tears of joy" }))).toBe("0.8")
    await expect(picker.locator("[data-part=tip]")).toHaveText("red heart")
    await fire.hover()
    await expect(picker.locator("[data-part=tip]")).toHaveText("fire")
    await expect.poll(() => glyphScale(heart)).toBe("0.8")
  })

  test("a pick lays the pill out, flies a copy to it, squashes it, and only then rolls the count", async ({ page }) => {
    const picker = await openPicker(page)
    await picker.getByRole("button", { name: "thumbs up" }).click()
    await expect(page.getByTestId("reactions")).toHaveText("👍3*")
    const pill = page.locator("[data-lp-reactions] [data-emoji='👍']")
    const flight = page.locator("[data-lp-reaction-flight]")
    await expect(flight).toHaveCount(1)
    // While the copy is in the air the pill still reads the old count.
    await expect(pill.locator(".lp-nf .sr-only")).toHaveText("2")
    await expect(flight).toHaveCount(0, { timeout: 2000 })
    await expect(pill.locator(".lp-nf .sr-only")).toHaveText("3")
    // The landing squash runs on the pill.
    expect(await pill.evaluate((e) => e.getAnimations().length)).toBeGreaterThan(0)
  })

  test("a new reaction's pill appears with its emoji held back until the copy lands; Shift keeps the picker for another", async ({ page }) => {
    const picker = await openPicker(page)
    await picker.getByRole("button", { name: "fire" }).click({ modifiers: ["Shift"] })
    await expect(picker).toBeVisible()
    await expect(page.getByTestId("reactions")).toHaveText("👍2 🔥1*")
    const fire = page.locator("[data-lp-reactions] [data-emoji='🔥']")
    await expect(fire.locator("[data-part=glyph]")).toHaveClass(/opacity-0/)
    await expect(fire.locator(".lp-nf .sr-only")).toHaveText("0")
    await expect(fire.locator("[data-part=glyph]")).not.toHaveClass(/opacity-0/, { timeout: 2000 })
    await expect(fire.locator(".lp-nf .sr-only")).toHaveText("1")
    // By keyboard too: Enter on a focused emoji flies it.
    const joy = picker.getByRole("button", { name: "tears of joy" })
    await joy.focus()
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("reactions")).toHaveText("👍2 🔥1* 😂1*")
    await expect(page.locator("[data-lp-reaction-flight]")).toHaveCount(1)
  })

  test("reduced motion: no flight, the count changes at once", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    const picker = await openPicker(page)
    await picker.getByRole("button", { name: "thumbs up" }).click()
    await expect(page.locator("[data-lp-reaction-flight]")).toHaveCount(0)
    await expect(page.locator("[data-lp-reactions] [data-emoji='👍'] .lp-nf .sr-only")).toHaveText("3")
  })
})

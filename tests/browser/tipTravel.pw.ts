import { expect, test } from "./fixtures"
import type { Page } from "@playwright/test"

test.beforeEach(async ({ page }) => page.goto("/tests/browser/?scenario=scrub-bits"))

const centre = async (page: Page, name: string) => {
  const b = (await page.getByRole("button", { name, exact: true }).boundingBox())!
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}
const tip = (page: Page, text: string) => page.locator(".lp-tip-glide", { hasText: text })
const tipX = (page: Page, text: string) =>
  tip(page, text).evaluate((e) => {
    const b = e.getBoundingClientRect()
    return b.left + b.width / 2
  })

test("a tip moves on to the neighbour on a spring instead of closing and reopening", async ({ page }) => {
  const bold = await centre(page, "Bold")
  const italic = await centre(page, "Italic")
  await page.mouse.move(bold.x, bold.y)
  await expect(tip(page, "Bold")).toBeVisible()
  await expect(tip(page, "Bold")).toHaveAttribute("data-state", "delayed-open")
  await page.waitForTimeout(400)
  // Every frame for a while, where the Italic tip is seen (in the page, so a slow test runner misses nothing).
  const seen = page.evaluate(
    () =>
      new Promise<{ t: number; x: number }[]>((done) => {
        const out: { t: number; x: number }[] = []
        const t0 = performance.now()
        const frame = () => {
          const el = [...document.querySelectorAll<HTMLElement>(".lp-tip-glide")].find((e) => e.textContent?.includes("Italic"))
          if (el && getComputedStyle(el).visibility !== "hidden") {
            const b = el.getBoundingClientRect()
            out.push({ t: performance.now() - t0, x: b.left + b.width / 2 })
          }
          if (performance.now() - t0 < 900) requestAnimationFrame(frame)
          else done(out)
        }
        requestAnimationFrame(frame)
      }),
  )
  await page.mouse.move(italic.x, italic.y, { steps: 4 })
  // It opens at once (no second delay), starting over Bold and travelling right.
  const samples = await seen
  expect(samples.length).toBeGreaterThan(0)
  expect(samples[0]!.t).toBeLessThan(300)
  const xs = samples.map((s) => s.x)
  const rest = await tipX(page, "Italic")
  expect(Math.abs(rest - italic.x)).toBeLessThan(3)
  expect(Math.min(...xs)).toBeLessThan(rest - 10) // it was seen on its way
  // The old tip did not play its own exit beside it.
  const oldShown = await tip(page, "Bold").evaluateAll((els) => els.filter((e) => getComputedStyle(e).visibility !== "hidden").length)
  expect(oldShown).toBe(0)
  await expect(page.getByRole("button", { name: "Italic", exact: true })).toHaveAttribute("aria-label", "Italic")
})

test("keyboard focus carries the tip along the toolbar too", async ({ page }) => {
  await page.getByRole("button", { name: "Bold", exact: true }).focus()
  await page.keyboard.press("Tab")
  await page.keyboard.press("Shift+Tab")
  await expect(tip(page, "Bold")).toBeVisible()
  await page.keyboard.press("Tab")
  await expect(tip(page, "Italic")).toBeVisible()
  await expect(tip(page, "Italic")).toHaveAttribute("style", /translate/, { timeout: 200 })
  await page.keyboard.press("Escape")
  await expect(tip(page, "Italic")).toHaveCount(0)
})

test("the tip grows out of the button and drains back into it on leave", async ({ page }) => {
  const bold = await centre(page, "Bold")
  await page.mouse.move(bold.x, bold.y)
  await expect(tip(page, "Bold")).toBeVisible()
  const anim = await tip(page, "Bold").evaluate((e) => getComputedStyle(e).animationName)
  expect(anim).toBe("lp-tip-grow")
  await page.waitForTimeout(400)
  const drained = page.waitForFunction(
    () => [...document.querySelectorAll(".lp-tip-glide[data-state=closed]")].some((e) => getComputedStyle(e).animationName === "lp-tip-drain"),
    undefined,
    { polling: "raf" },
  )
  await page.mouse.move(bold.x, bold.y + 200)
  await drained
  await expect(tip(page, "Bold")).toHaveCount(0)
})

test("reduced motion: the tip swaps at once, no travel", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  const bold = await centre(page, "Bold")
  const italic = await centre(page, "Italic")
  await page.mouse.move(bold.x, bold.y)
  await expect(tip(page, "Bold")).toBeVisible()
  await page.mouse.move(italic.x, italic.y, { steps: 4 })
  await expect(tip(page, "Italic")).toBeVisible()
  expect(Math.abs((await tipX(page, "Italic")) - italic.x)).toBeLessThan(3)
  expect(await tip(page, "Italic").getAttribute("style")).not.toMatch(/translate/)
})

test("running along the faces switches the card without closing: no second delay, one card", async ({ page }) => {
  const ada = (await page.getByTestId("face-Ada").boundingBox())!
  const grace = (await page.getByTestId("face-Grace").boundingBox())!
  await page.mouse.move(ada.x + ada.width / 2, ada.y + ada.height / 2)
  await expect(page.getByTestId("card-Ada")).toBeVisible()
  await page.mouse.move(grace.x + grace.width / 2, grace.y + grace.height / 2, { steps: 4 })
  // Well under its 400ms open delay.
  await expect(page.getByTestId("card-Grace")).toBeVisible({ timeout: 200 })
  const adaShown = await page.getByTestId("card-Ada").evaluateAll((els) => els.filter((e) => e.checkVisibility({ visibilityProperty: true })).length)
  expect(adaShown).toBe(0)
  await page.waitForTimeout(700)
  const card = (await page.getByTestId("card-Grace").locator("xpath=ancestor::*[@data-state][1]").boundingBox())!
  expect(Math.abs(card.x + card.width / 2 - (grace.x + grace.width / 2))).toBeLessThan(40)
})

test("the pointer resting in the gap for a moment does not make the tip blink", async ({ page }) => {
  const bold = await centre(page, "Bold")
  const italic = await centre(page, "Italic")
  await page.mouse.move(bold.x, bold.y)
  await expect(tip(page, "Bold")).toBeVisible()
  await page.waitForTimeout(400)
  // On every frame, how plainly the plainest tip is seen.
  const seen = page.evaluate(async () => {
    const out: number[] = []
    const since = performance.now()
    while (performance.now() - since < 700) {
      await new Promise(requestAnimationFrame)
      const tips = [...document.querySelectorAll<HTMLElement>(".lp-tip-glide")]
      out.push(Math.max(0, ...tips.map((e) => (getComputedStyle(e).visibility === "hidden" ? 0 : Number(getComputedStyle(e).opacity)))))
    }
    return out
  })
  const edge = (await page.getByRole("button", { name: "Bold", exact: true }).boundingBox())!
  await page.mouse.move(edge.x + edge.width + 2, bold.y)
  await page.waitForTimeout(30)
  await page.mouse.move(italic.x, italic.y)
  expect(Math.min(...(await seen))).toBeGreaterThan(0.98)
  await expect(tip(page, "Italic")).toBeVisible()
  await expect(tip(page, "Bold")).toHaveCount(0)
})

import { expect, test } from "./fixtures"
import type { Page } from "@playwright/test"

const playState = (page: Page, id: string) => page.getByTestId(id).evaluate((el) => el.getAnimations()[0]?.playState ?? "none")

test("idle pauses ambient loops, keeps work running while seen, and stops useInView", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=idle")
  await expect(page.getByTestId("idle")).toHaveText("awake")
  await expect(page.locator("html")).not.toHaveAttribute("data-lp-idle")
  expect(await playState(page, "ambient")).toBe("running")
  expect(await playState(page, "work")).toBe("running")
  expect(await playState(page, "held")).toBe("paused")
  await expect(page.getByTestId("watched")).toHaveText("in view")

  await page.getByRole("button", { name: "Save power" }).click()
  await expect(page.locator("html")).toHaveAttribute("data-lp-idle", "user")
  expect(await playState(page, "ambient")).toBe("paused")
  expect(await playState(page, "work")).toBe("running")
  await expect(page.getByTestId("watched")).toHaveText("out of view")
  await expect(page.getByTestId("loading")).toHaveText("in view")

  await page.getByRole("button", { name: "Minimise" }).click()
  await expect(page.locator("html")).toHaveAttribute("data-lp-idle", "minimized user")
  expect(await playState(page, "work")).toBe("paused")

  await page.getByRole("button", { name: "Restore" }).click()
  await page.getByRole("button", { name: "Wake" }).click()
  await expect(page.locator("html")).not.toHaveAttribute("data-lp-idle")
  expect(await playState(page, "ambient")).toBe("running")
  expect(await playState(page, "work")).toBe("running")
  await expect(page.getByTestId("watched")).toHaveText("in view")
})

test("a window that loses focus goes idle after a moment and wakes at once", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=idle")
  await expect(page.getByTestId("idle")).toHaveText("awake")
  const left = Date.now()
  await page.evaluate(() => window.dispatchEvent(new Event("blur")))
  await page.waitForTimeout(600)
  await expect(page.getByTestId("idle")).toHaveText("awake")
  await expect(page.getByTestId("reasons")).toHaveText("blur")
  expect(Date.now() - left).toBeGreaterThan(1000)
  expect(await playState(page, "ambient")).toBe("paused")
  await page.evaluate(() => window.dispatchEvent(new Event("focus")))
  await expect(page.getByTestId("idle")).toHaveText("awake", { timeout: 100 })
  expect(await playState(page, "ambient")).toBe("running")
})

test("a quick trip to another window does not go idle", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=idle")
  await page.evaluate(() => window.dispatchEvent(new Event("blur")))
  await page.waitForTimeout(400)
  await page.evaluate(() => window.dispatchEvent(new Event("focus")))
  await page.waitForTimeout(1600)
  await expect(page.getByTestId("idle")).toHaveText("awake")
})

const halo = (page: Page) => page.getByTestId("status").locator('[data-part="halo"]')
const haloTiming = (page: Page) =>
  halo(page).evaluate((el) => el.getAnimations().map((a) => ({ state: a.playState, iterations: a.effect?.getComputedTiming().iterations })))

test("a steady online light is still; starting and down pulse; arriving at online pulses three times, then rests", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=idle")
  expect(await haloTiming(page)).toEqual([])
  await page.getByRole("button", { name: "Start" }).click()
  await expect.poll(() => haloTiming(page)).toEqual([{ state: "running", iterations: Infinity }])
  await page.getByRole("button", { name: "Up" }).click()
  await expect.poll(() => haloTiming(page)).toEqual([{ state: "running", iterations: 3 }])
  await halo(page).evaluate((el) => el.getAnimations().forEach((a) => a.finish()))
  await expect.poll(() => haloTiming(page)).toEqual([])
  await page.getByRole("button", { name: "Fail" }).click()
  await expect.poll(() => haloTiming(page)).toEqual([{ state: "running", iterations: Infinity }])
  // `down` says something is wrong: progress, it keeps pulsing on a power save and pauses only when nobody can see it.
  await page.getByRole("button", { name: "Save power" }).click()
  await page.waitForTimeout(100)
  expect(await haloTiming(page)).toEqual([{ state: "running", iterations: Infinity }])
  await page.getByRole("button", { name: "Minimise" }).click()
  await expect.poll(() => haloTiming(page)).toEqual([{ state: "paused", iterations: Infinity }])
})

test("under reduced motion no status light pulses, arriving included", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/tests/browser/?scenario=idle")
  await page.getByRole("button", { name: "Start" }).click()
  await page.getByRole("button", { name: "Up" }).click()
  expect(await haloTiming(page)).toEqual([])
  await expect(halo(page)).toHaveCSS("opacity", "0")
})

const ring = (page: Page, id: string) =>
  page.getByTestId(id).evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => (a as CSSAnimation).animationName === "lp-glow-spin").map((a) => a.playState))

test("a glow ring turns only on screen and while awake; what it wraps keeps moving", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=idle")
  await expect.poll(() => ring(page, "glow")).toEqual(["running"])
  await expect.poll(() => ring(page, "card-glow")).toEqual(["running"])
  await expect.poll(() => ring(page, "glow-below")).toEqual(["paused"])
  await page.getByTestId("glow-below").scrollIntoViewIfNeeded()
  await expect.poll(() => ring(page, "glow-below")).toEqual(["running"])
  await expect.poll(() => ring(page, "glow")).toEqual(["paused"])
  await page.getByTestId("glow").scrollIntoViewIfNeeded()
  await page.getByRole("button", { name: "Save power" }).click()
  await expect.poll(() => ring(page, "glow")).toEqual(["paused"])
  await expect.poll(() => ring(page, "card-glow")).toEqual(["paused"])
  expect(await playState(page, "inner")).toBe("running")
})

test("idle cannot stick when the focus comes back without a focus event", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=idle")
  // The window really has the focus; only the blur event arrives, its focus never does.
  await page.evaluate(() => window.dispatchEvent(new Event("blur")))
  await expect(page.getByTestId("reasons")).toHaveText("blur")
  const since = Date.now()
  await expect(page.getByTestId("idle")).toHaveText("awake", { timeout: 3000 })
  expect(Date.now() - since).toBeLessThan(2600)
})

test("any input wakes a blurred window at once; still unfocused, it goes idle again after the delay", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=idle")
  await page.evaluate(() => {
    document.hasFocus = () => false
    window.dispatchEvent(new Event("blur"))
  })
  await expect(page.getByTestId("reasons")).toHaveText("blur")
  await page.mouse.move(40, 40)
  await expect(page.getByTestId("idle")).toHaveText("awake", { timeout: 100 })
  await expect(page.getByTestId("reasons")).toHaveText("blur", { timeout: 2500 })
  await page.keyboard.press("Shift")
  await expect(page.getByTestId("idle")).toHaveText("awake", { timeout: 100 })
  await expect(page.getByTestId("reasons")).toHaveText("blur", { timeout: 2500 })
  // The focus is back, its event lost: the periodic look notices.
  await page.evaluate(() => (document.hasFocus = () => true))
  await expect(page.getByTestId("idle")).toHaveText("awake", { timeout: 2500 })
  await page.waitForTimeout(2000)
  await expect(page.getByTestId("idle")).toHaveText("awake")
})

import type { Page } from "@playwright/test"
import { expect, test } from "./fixtures"

const open = (page: Page, query = "") => page.goto(`/tests/browser/?scenario=flex${query}`)
const at = (page: Page, id: string) => page.getByTestId(id)
const css = (page: Page, id: string, name: string) => at(page, id).evaluate((el, prop) => getComputedStyle(el).getPropertyValue(prop), name)
const set = (page: Page, values: Record<string, unknown>) =>
  page.evaluate((v) => {
    const knobs = (window as unknown as { flex: Record<string, { value: unknown }> }).flex
    for (const name in v) knobs[name]!.value = v[name]
  }, values)
const frameTime = (page: Page) =>
  page.frameLocator("iframe").locator(".frame-moving").evaluate((el) => getComputedStyle(el).transitionProperty + " " + getComputedStyle(el).transitionDuration)

test("motion: the device decides until the app does, live, in the page and in a frame", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await open(page)
  await expect(at(page, "calm")).toHaveText("true")
  expect(await css(page, "moving", "transition-property")).toBe("none")
  await expect(page.locator("html")).not.toHaveAttribute("data-lp-motion-level")

  await set(page, { level: "full" })
  await expect(at(page, "calm")).toHaveText("false")
  await expect(page.locator("html")).toHaveAttribute("data-lp-motion-level", "full")
  await expect.poll(() => css(page, "moving", "transition-duration")).toBe("0.3s")
  expect(await css(page, "moving", "transition-property")).toBe("opacity")
  await expect.poll(() => frameTime(page)).toBe("opacity 0.3s")

  await set(page, { level: undefined })
  await expect(at(page, "calm")).toHaveText("true")
  await expect.poll(() => css(page, "moving", "transition-property")).toBe("none")
})

test("motion: calm and off on a device that asks for nothing", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await open(page, "&level=calm")
  await expect(at(page, "calm")).toHaveText("true")
  await expect.poll(() => css(page, "moving", "transition-property")).toBe("none")

  await set(page, { level: "off" })
  await expect.poll(async () => parseFloat(await css(page, "token", "transition-duration"))).toBeLessThan(0.001)
  await at(page, "modal").click()
  await expect(at(page, "in-layer")).toBeVisible()
  // The layer is teleported, and nothing in it is still on its way.
  expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running" && (a.effect?.getComputedTiming().duration as number) > 1).length)).toBe(0)
  await page.keyboard.press("Escape")
  await expect(at(page, "in-layer")).toHaveCount(0)
})

test("motion: the pace multiplies the times, tokens included, and goes back", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await open(page)
  const token = parseFloat(await css(page, "token", "transition-duration"))
  await set(page, { speed: 2 })
  await expect.poll(async () => parseFloat(await css(page, "token", "transition-duration"))).toBeCloseTo(token / 2, 3)
  expect(await css(page, "moving", "transition-duration")).toBe("0.15s")
  // A sheet that comes later is taken in too.
  await page.addStyleTag({ content: "[data-testid=moving]{transition-duration:800ms!important}" })
  await expect.poll(() => css(page, "moving", "transition-duration")).toBe("0.4s")
  await set(page, { speed: 1 })
  await expect.poll(async () => parseFloat(await css(page, "token", "transition-duration"))).toBeCloseTo(token, 3)
})

test("defaults: the prop, then the nearest section, then the app; the kit's own parts keep theirs", async ({ page }) => {
  await open(page)
  const own = await page.getByTestId("alert").locator("button").first().boundingBox()
  await open(page, "&defaults")
  await expect(at(page, "plain")).toHaveAttribute("data-size", "sm")
  await expect(at(page, "written")).toHaveAttribute("data-size", "lg")
  await expect(at(page, "section")).toHaveAttribute("data-size", "xs")
  await expect(at(page, "section")).toHaveAttribute("data-variant", "soft")
  await expect(at(page, "inner")).toHaveAttribute("data-size", "lg")
  await expect(at(page, "inner")).toHaveAttribute("data-variant", "soft")
  await expect(at(page, "row-short")).toHaveAttribute("data-size", "xs")
  await expect(at(page, "badge")).toHaveAttribute("data-size", "sm")
  await expect(at(page, "badge")).toHaveAttribute("data-tone", "success")
  expect((await page.getByTestId("alert").locator("button").first().boundingBox())?.height).toBe(own?.height)
  const small = (await at(page, "plain").boundingBox())!.height
  await set(page, { size: "lg" })
  await expect(at(page, "plain")).toHaveAttribute("data-size", "lg")
  expect((await at(page, "plain").boundingBox())!.height).toBeGreaterThan(small)
})

test("ui: what the app says about a part beats the class of its state", async ({ page }) => {
  await open(page, "&sticky&mine&ui")
  const steps = page.locator("[data-lp-sticky-scroll] [data-part=step]")
  for (const step of await steps.all()) expect(await step.evaluate((el) => getComputedStyle(el).opacity)).toBe("1")
  // The config's padding, over the size's, which the template adds; the instance's opacity over the config's.
  const items = at(page, "segmented").locator("[data-part=item]")
  expect(await items.count()).toBe(2)
  for (const item of await items.all()) {
    expect(await item.evaluate((el) => getComputedStyle(el).paddingLeft)).toBe("28px")
    await expect.poll(() => item.evaluate((el) => getComputedStyle(el).opacity)).toBe("0.7")
  }
})

test("object row: cut by default, wrapped on request, actions under a squeezed text", async ({ page }) => {
  await open(page)
  const box = async (id: string, part: string) => (await at(page, id).locator(`[data-part=${part}]`).boundingBox())!
  const cut = (id: string) => at(page, id).locator("[data-part=text]").evaluate((el) => el.scrollWidth > el.clientWidth + 1)
  expect(await cut("row")).toBe(true)
  expect(await cut("row-wrap")).toBe(false)
  expect((await box("row-wrap", "text")).height).toBeGreaterThan((await box("row", "text")).height)
  expect((await box("row-wrap", "actions")).y).toBeGreaterThanOrEqual((await box("row-wrap", "body")).y + (await box("row-wrap", "body")).height)
  expect((await box("row", "actions")).y).toBeLessThan((await box("row", "body")).y + (await box("row", "body")).height)
  // There is room here: beside the text, as ever.
  expect((await box("row-short", "actions")).y).toBeLessThan((await box("row-short", "body")).y + (await box("row-short", "body")).height)

  expect(await cut("row-section")).toBe(false)
  expect(await cut("row-cut")).toBe(true)
  await set(page, { text: "wrap" })
  await expect.poll(() => cut("row")).toBe(false)
  expect(await cut("row-cut")).toBe(true)
  await set(page, { text: "wrap-narrow" })
  await expect.poll(() => cut("row")).toBe(true)
  await page.setViewportSize({ width: 390, height: 800 })
  await expect.poll(() => cut("row")).toBe(false)
})

test("object row: xs is a 32px line with a mouse and 44px under a finger", async ({ page, browser, browserName }) => {
  await open(page)
  expect((await at(page, "row-xs").boundingBox())!.height).toBe(32)
  test.skip(browserName === "firefox", "Playwright's Firefox has no touch device")
  const phone = await browser.newContext({ hasTouch: true, isMobile: browserName === "chromium", viewport: { width: 390, height: 800 }, baseURL: new URL(page.url()).origin })
  const touch = await phone.newPage()
  await open(touch)
  const coarse = await touch.evaluate(() => matchMedia("(pointer: coarse)").matches)
  if (coarse) expect((await at(touch, "row-xs").boundingBox())!.height).toBe(44)
  await phone.close()
})

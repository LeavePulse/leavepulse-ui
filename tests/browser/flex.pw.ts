import type { Page } from "@playwright/test"
import { expect, test } from "./fixtures"

/* A font of one wide box for every letter: any text in it takes twice the room. */
const FONT = "AAEAAAAKAIAAAwAgT1MvMkScQ6oAAAEoAAAAYGNtYXAAXwG+AAABkAAAAPJnbHlm32nfaAAAAowAAAA0aGVhZDGtv4YAAACsAAAANmhoZWEHbgUWAAAA5AAAACRobXR4BRQAZAAAAYgAAAAGbG9jYQAaAA0AAAKEAAAABm1heHAABAAGAAABCAAAACBuYW1lTz1qZgAAAsAAAABXcG9zdAADAAAAAAMYAAAAIAABAAAAAQAAQbHwVl8PPPUAAwPoAAAAAOdXvicAAAAA51e+JwBkAAADhAJYAAAAAwACAAAAAAAAAAEAAAOE/zgAAASwAGQBLAOEAAEAAAAAAAAAAAAAAAAAAAABAAEAAAACAAQAAQAAAAAAAgAAAAAAAAAAAAAAAAAAAAAAAwSwAZAABQAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAPz8/PwAAACAAfgOE/zgAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAEsABkAGQAAAAAAAIAAAADAAAAFAADAAEAAAAUAAQA3gAAAAQABAABAAAAfv//AAAAIP//AAAAAQAEAAAAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAEAAQABAAAAAAANABoAAAABAGQAAAOEAlgAAwAAMxEhEWQDIAJY/agAAAEAZAAAA4QCWAADAAAzESERZAMgAlj9qAAAAAAEADYAAQAAAAAAAQAEAAAAAQAAAAAAAgAHAAQAAwABBAkAAQAIAAsAAwABBAkAAgAOABNMYXRlUmVndWxhcgBMAGEAdABlAFIAZQBnAHUAbABhAHIAAAMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="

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
  await expect.poll(async () => (await at(page, "plain").boundingBox())!.height).toBeGreaterThan(small)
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

test("a choice's control stands in the middle of its first line at any text size", async ({ page }) => {
  await open(page, "&choices")
  const off = () =>
    page.getByTestId("choices").evaluate((root) =>
      [...root.querySelectorAll("label")].flatMap((label) => {
        const walker = document.createTreeWalker(label, NodeFilter.SHOW_TEXT)
        let text = walker.nextNode()
        while (text && !text.textContent!.includes("Choice")) text = walker.nextNode()
        const range = document.createRange()
        range.selectNodeContents(text!)
        const line = range.getClientRects()[0]!
        const middle = (box: DOMRect) => box.top + box.height / 2
        const parts = [...label.querySelectorAll("[data-part=control], [data-part=marker]")]
        return parts.map((part) => Math.abs(middle(part.getBoundingClientRect()) - middle(line)))
      }),
    )
  for (const size of ["16px", "20.8px", "28px"]) {
    await page.evaluate((to) => (document.documentElement.style.fontSize = to), size)
    await expect.poll(async () => Math.max(...(await off())), size).toBeLessThanOrEqual(1)
  }
})

test("a fact's value stands on the line of its label, on the page and in a frame", async ({ page }) => {
  await open(page, "&choices")
  // A frame's document is in quirks mode, where a line has no height of its own.
  for (const list of [page.getByTestId("facts"), page.frameLocator("iframe[title='Facts in a frame']").getByTestId("facts")]) {
    await expect(list).toBeVisible()
    const off = await list.evaluate((el) =>
      [...el.querySelectorAll("[data-lp-data-row]")].map((row) => Math.abs(row.querySelector("dt")!.getBoundingClientRect().top - row.querySelector("dd")!.getBoundingClientRect().top)),
    )
    expect(off).toHaveLength(2)
    expect(Math.max(...off)).toBeLessThanOrEqual(1.5)
  }
})

test("a player button says its size and how it opens, whatever draws it", async ({ page }) => {
  await open(page, "&choices")
  const marks = (action: string) => page.locator(`[data-lp-player-button][data-action=${action}]`)
  await expect(marks("play")).toHaveAttribute("data-size", "lg")
  await expect(marks("rate")).toHaveAttribute("data-player-variant", "popover")
  await expect(marks("rate")).toHaveAttribute("data-size", "md")
  await expect(marks("queue")).toHaveAttribute("data-player-variant", "side")
  await expect(marks("queue")).toHaveAttribute("data-part", "root")
})

test("a component's own stylesheet gives way to `ui`", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await open(page, "&choices")
  expect(await page.locator("[data-testid=choices] [data-lp-skeleton]").evaluate((el) => getComputedStyle(el).animationName)).toBe("none")
})

const LATE = "@font-face{font-family:Late;src:url(/late.ttf);font-display:swap}.late *{font-family:Late,sans-serif!important}"
/** The page with a row in it, a web font held back until `send`, and where the row stands. */
async function lateFont(page: Page, kind: string, query = "") {
  await page.emulateMedia({ reducedMotion: "reduce" })
  let send = () => {}
  const wait = new Promise<void>((done) => (send = done))
  await page.route("**/late.ttf", async (route) => {
    await wait
    await route.fulfill({ body: Buffer.from(FONT, "base64"), contentType: "font/ttf" })
  })
  await open(page, `&late${query}`)
  const root = at(page, `late-${kind}`)
  await expect(root).toBeVisible()
  await page.addStyleTag({ content: LATE })
  await page.waitForTimeout(300)
  const place = () =>
    root.evaluate((el) => {
      const row = [el, ...el.querySelectorAll<HTMLElement>("*")].find((one) => /auto|scroll/.test(getComputedStyle(one).overflowX)) as HTMLElement
      const picked = el.querySelector("[aria-selected=true], [aria-checked=true], [data-state=on], [data-state=active]")!.getBoundingClientRect()
      const box = row.getBoundingClientRect()
      return { over: row.scrollWidth - row.clientWidth, seen: picked.left >= box.left - 1 && picked.right <= box.right + 1 }
    })
  return { root, place, send }
}

for (const kind of ["segmented", "tabs"] as const) {
  test(`a web font that arrives late leaves the picked item of ${kind} in view`, async ({ page }) => {
    const { place, send } = await lateFont(page, kind)
    expect((await place()).over).toBeLessThanOrEqual(1)
    send()
    await expect.poll(async () => (await place()).over).toBeGreaterThan(20)
    await expect.poll(async () => (await place()).seen).toBe(true)
  })

  test(`a web font that arrives late leaves ${kind} where someone scrolled it`, async ({ page }) => {
    const { root, place, send } = await lateFont(page, kind, "&narrow")
    const { over } = await place()
    expect(over).toBeGreaterThan(20)
    await root.hover()
    await page.mouse.wheel(-2000, 0)
    await expect.poll(async () => (await place()).seen).toBe(false)
    send()
    await expect.poll(async () => (await place()).over).toBeGreaterThan(over + 20)
    await page.waitForTimeout(200)
    expect((await place()).seen).toBe(false)
  })
}

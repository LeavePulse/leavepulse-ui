import { expect, test } from "./fixtures"

/* Micro-interactions on basics: the checkbox's ink, swell and drawn tick; the
   copy button's merging pages and sheen; the dropzone's refused chip and the
   upload list's spring chips. */

const open = (page: import("@playwright/test").Page) => page.goto("/tests/browser/?scenario=micro-bits")

test("checkbox: ink from the centre, one swell, then the tick draws; unticking runs it back", async ({ page }) => {
  await open(page)
  const box = page.getByRole("checkbox", { name: "Remember me" })
  const ink = box.locator(".lp-check__ink")
  const tick = box.locator("svg path").first()
  await expect(ink).toHaveCSS("scale", "0")
  await expect(tick).toHaveCSS("stroke-dashoffset", "1px")

  // The swell is a one-off on the click, cleared when it ends: listened for, since a slow round trip can miss it.
  await box.evaluate((el) => el.addEventListener("animationstart", (event) => ((window as unknown as { swelled: string }).swelled = (event as AnimationEvent).animationName)))
  await box.click()
  await expect(box).toHaveAttribute("aria-checked", "true")
  await expect.poll(() => page.evaluate(() => (window as unknown as { swelled?: string }).swelled ?? "")).toContain("swell")
  // The tick waits for the ink.
  const delay = await tick.evaluate((el) => parseFloat(el.ownerDocument.defaultView!.getComputedStyle(el).transitionDelay))
  expect(delay).toBeGreaterThan(0)
  await expect(ink).toHaveCSS("scale", "1")
  await expect(tick).toHaveCSS("stroke-dashoffset", "0px")
  await expect(box).not.toHaveAttribute("data-swell")

  // Unticking: the tick goes first, the ink drains after it.
  await page.keyboard.press("Space")
  await expect(box).toHaveAttribute("aria-checked", "false")
  const inkDelay = await ink.evaluate((el) => parseFloat(el.ownerDocument.defaultView!.getComputedStyle(el).transitionDelay))
  expect(inkDelay).toBeGreaterThan(0)
  await expect(tick).toHaveCSS("stroke-dashoffset", "1px")
  await expect(ink).toHaveCSS("scale", "0")
})

test("checkbox: the mixed state draws a dash, which turns into the tick", async ({ page }) => {
  await open(page)
  const box = page.getByRole("checkbox", { name: "Select all" })
  const [tick, dash] = [box.locator("svg path").nth(0), box.locator("svg path").nth(1)]
  await expect(box).toHaveAttribute("aria-checked", "mixed")
  await expect(dash).toHaveCSS("stroke-dashoffset", "0px")
  await expect(box.locator(".lp-check__ink")).toHaveCSS("scale", "1")
  await box.click()
  await expect(box).toHaveAttribute("aria-checked", "true")
  await expect(dash).toHaveCSS("stroke-dashoffset", "1px")
  await expect(tick).toHaveCSS("stroke-dashoffset", "0px")
})

test("checkbox under reduced motion: each state is simply there", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await open(page)
  const box = page.getByRole("checkbox", { name: "Remember me" })
  await box.click()
  const state = await box.evaluate((el) => {
    const win = el.ownerDocument.defaultView!
    return {
      // Reduced motion leaves a colour change of 0.01ms (the global reset); that is the state being there, not a motion.
      running: el.getAnimations({ subtree: true }).filter((a) => Number(a.effect?.getTiming().duration) > 1).length,
      scale: win.getComputedStyle(el.querySelector(".lp-check__ink")!).scale,
      offset: win.getComputedStyle(el.querySelector("svg path")!).strokeDashoffset,
    }
  })
  expect(state).toEqual({ running: 0, scale: "1", offset: "0px" })
})

test("copy: the pages merge and the tick draws, a sheen crosses the field", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"])
  await open(page)
  const field = page.getByTestId("field")
  const button = field.getByRole("button")
  const glyph = button.locator(".lp-copy-glyph")
  await expect(glyph).toHaveAttribute("data-state", "idle")
  await button.click()
  await expect(glyph).toHaveAttribute("data-state", "copied")
  // The sheen is a one-pass background animation on the field itself.
  const sheen = await field.evaluate((el) => el.getAnimations().length)
  expect(sheen).toBe(1)
  await expect(glyph.locator("[data-page=front]")).toHaveCSS("translate", "-3px -3px")
  await expect(glyph.locator("[data-page=back]")).toHaveCSS("opacity", "0")
  await expect(glyph.locator(".lp-drawn-mark path").first()).toHaveCSS("stroke-dashoffset", "0px")
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("play.leavepulse.net")
  await expect(page.getByRole("status").filter({ hasText: "Copied" })).toHaveCount(1)
  // It leaves nothing behind on the field.
  await expect.poll(() => field.evaluate((el) => el.getAnimations().length)).toBe(0)
  expect(await field.getAttribute("style")).toBeNull()
  // And comes back apart.
  await expect(glyph).toHaveAttribute("data-state", "idle", { timeout: 4000 })
  await expect(glyph.locator("[data-page=front]")).toHaveCSS("opacity", "1")
  await expect(glyph.locator(".lp-drawn-mark path").first()).toHaveCSS("stroke-dashoffset", "1px")
})

test("copy under reduced motion: no sheen, the tick is just there", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"])
  await page.emulateMedia({ reducedMotion: "reduce" })
  await open(page)
  const field = page.getByTestId("field")
  await field.getByRole("button").click()
  await expect(field.locator(".lp-copy-glyph")).toHaveAttribute("data-state", "copied")
  // The hover colour of the button still runs, for a hundredth of a millisecond.
  expect(await field.evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => Number(a.effect?.getTiming().duration) > 1).length)).toBe(0)
  await expect(field.locator(".lp-drawn-mark path").first()).toHaveCSS("stroke-dashoffset", "0px")
})

test("dropzone: a file over the limit is refused out loud, a good one flies into the list and sends", async ({ page }) => {
  // Its flight is noted as it starts: a slow round trip can miss it.
  await page.addInitScript(() => {
    const { animate } = Element.prototype
    Element.prototype.animate = function (frames, options) {
      if ((this as HTMLElement).dataset?.part === "chip" && typeof options === "object") Object.assign(window, { chipEasing: options?.easing })
      return animate.call(this, frames, options)
    }
  })
  await open(page)
  await page.locator(".lp-dropzone input[type=file]").setInputFiles([
    { name: "huge.zip", mimeType: "application/zip", buffer: Buffer.alloc(4000) },
    { name: "small.txt", mimeType: "text/plain", buffer: Buffer.alloc(800) },
  ])
  await expect(page.getByTestId("rejected")).toHaveText("1")
  const chip = page.locator(".lp-dropzone [data-part=refused]")
  await expect(chip).toHaveCount(1)
  await expect(chip).toContainText("huge.zip is too big")
  // Said, not only shown.
  await expect(page.getByRole("status").filter({ hasText: "huge.zip is too big" })).toHaveCount(1)
  // It shakes: its animation is running, and its end removes it.
  expect(await chip.evaluate((el) => el.getAnimations().length)).toBe(1)

  const row = page.locator("[data-lp-upload-list] [data-part=row]").filter({ hasText: "small.txt" })
  await expect(row).toHaveCount(1)
  // The chip flies in on the spring: a linear() curve that overshoots.
  const easing = await page.evaluate(() => (window as unknown as { chipEasing?: string }).chipEasing ?? "")
  expect(easing).toMatch(/^linear\(/)
  expect(Math.max(...easing.slice(7, -1).split(",").map((point) => parseFloat(point)))).toBeGreaterThan(1)
  // The fill runs while it sends and goes once through.
  await expect(row).toHaveAttribute("data-status", "done")
  await expect(row.locator("[data-part=fill]")).toHaveCSS("opacity", "0")
  await expect(chip).toHaveCount(0, { timeout: 5000 })
})

test("dropzone under reduced motion: the refusal still shows and goes, without the shake", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await open(page)
  await page.locator(".lp-dropzone input[type=file]").setInputFiles([{ name: "huge.zip", mimeType: "application/zip", buffer: Buffer.alloc(4000) }])
  const chip = page.locator(".lp-dropzone [data-part=refused]")
  await expect(chip).toContainText("huge.zip is too big")
  expect(await chip.evaluate((el) => el.getAnimations().length)).toBe(0)
  await expect(chip).toHaveCSS("opacity", "1")
  await page.waitForTimeout(1500)
  await expect(chip).toBeVisible()
  await expect(chip).toHaveCount(0, { timeout: 5000 })
})

import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => page.goto("/tests/browser/?scenario=scrub-bits"))

const ruler = (page: import("@playwright/test").Page) => page.locator("[data-lp-time-scrubber] [data-part=ruler]")

test("a slider to the keyboard: arrows step, PageUp an hour, Home/End the ends; valuetext is the time", async ({ page }) => {
  const r = ruler(page)
  await page.getByTestId("before").focus()
  await page.keyboard.press("Tab")
  await expect(r).toBeFocused()
  await expect(r).toHaveAttribute("role", "slider")
  await expect(r).toHaveAttribute("aria-valuetext", "09:00")
  await page.keyboard.press("ArrowRight")
  await expect(page.getByTestId("at")).toHaveText("09:15")
  await page.keyboard.press("PageUp")
  await expect(page.getByTestId("at")).toHaveText("10:15")
  await page.keyboard.press("ArrowDown")
  await expect(page.getByTestId("at")).toHaveText("10:00")
  await page.keyboard.press("End")
  await expect(page.getByTestId("at")).toHaveText("23:45")
  await page.keyboard.press("Home")
  await expect(page.getByTestId("at")).toHaveText("00:00")
  await expect(r).toHaveAttribute("aria-valuetext", "00:00", { timeout: 3000 })
})

test("ticks are tallest and darkest at the mark and fall off toward the edges", async ({ page }) => {
  const ticks = await ruler(page).locator("[data-part=tick]").evaluateAll((els) =>
    els.map((e) => {
      const b = e.getBoundingClientRect()
      return { x: b.left + b.width / 2, h: b.height, o: Number(getComputedStyle(e).opacity), hour: e.hasAttribute("data-hour") }
    }),
  )
  const box = (await ruler(page).boundingBox())!
  const mid = box.x + box.width / 2
  const centre = ticks.reduce((a, b) => (Math.abs(a.x - mid) < Math.abs(b.x - mid) ? a : b))
  expect(centre.hour).toBe(true) // 09:00 sits under the mark
  const edge = ticks.filter((t) => t.hour && t !== centre).sort((a, b) => Math.abs(b.x - mid) - Math.abs(a.x - mid))[0]!
  expect(centre.h).toBeGreaterThan(edge.h * 1.4)
  expect(centre.o).toBeGreaterThan(edge.o + 0.3)
  // 2px per minute: an hour apart is 120px apart.
  const next = ticks.find((t) => t.hour && t.x > centre.x)!
  expect(Math.round(next.x - centre.x)).toBe(120)
})

test("a slow drag lands on the nearest step; a flick coasts further, capped, and lands on the step at once", async ({ page }) => {
  const box = (await ruler(page).boundingBox())!
  const y = box.y + box.height / 2
  const x = box.x + box.width / 2
  // Slow: 61px left = +30.5 minutes, snapped to 09:30.
  await page.mouse.move(x, y)
  await page.mouse.down()
  for (let i = 1; i <= 10; i++) {
    await page.mouse.move(x - (61 * i) / 10, y)
    await page.waitForTimeout(40)
  }
  await page.waitForTimeout(150)
  await page.mouse.up()
  await expect(page.getByTestId("at")).toHaveText("09:30")

  // Flick left: 120px in 60ms (2px/ms, synthetic events so a busy runner cannot stretch the timing).
  // Lands later than the hand went, decided on release, on the 15-min grid, the coast capped at 3h.
  await page.waitForTimeout(400)
  await ruler(page).evaluate(
    (el) =>
      new Promise<void>((done) => {
        const b = el.getBoundingClientRect()
        const cy = b.top + b.height / 2
        const cx = b.left + b.width / 2
        const fire = (type: string, at: number) =>
          el.dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: "mouse", isPrimary: true, clientX: at, clientY: cy, button: 0, buttons: type === "pointerup" ? 0 : 1, bubbles: true, cancelable: true, composed: true }))
        fire("pointerdown", cx)
        let i = 0
        const step = () => {
          fire("pointermove", cx - 20 * ++i)
          if (i < 6) setTimeout(step, 10)
          else {
            fire("pointerup", cx - 20 * i)
            done()
          }
        }
        setTimeout(step, 10)
      }),
  )
  const landed = await page.getByTestId("at").textContent()
  const [h, m] = landed!.split(":").map(Number)
  const minutes = h! * 60 + m!
  expect(minutes % 15).toBe(0)
  expect(minutes).toBeGreaterThan(9 * 60 + 30 + 60 + 30) // well past the 60 minutes the hand moved
  expect(minutes).toBeLessThanOrEqual(13 * 60 + 30) // 09:30 + 60 by hand + the 180 min cap
  // The ruler then settles exactly there.
  await expect(ruler(page)).toHaveAttribute("aria-valuetext", landed!, { timeout: 3000 })
})

test("a tap brings the time under it to the mark", async ({ page }) => {
  const box = (await ruler(page).boundingBox())!
  await page.mouse.click(box.x + box.width / 2 + 120, box.y + box.height / 2)
  await expect(page.getByTestId("at")).toHaveText("10:00")
})

test("its menu opens from the keyboard and rounds to the hour", async ({ page }) => {
  await ruler(page).focus()
  await page.keyboard.press("ArrowRight")
  await page.keyboard.press("Shift+F10")
  await page.getByRole("menuitem", { name: "Round to the hour" }).click()
  await expect(page.getByTestId("at")).toHaveText("09:00")
  await expect(ruler(page)).toBeFocused()
})

test("reduced motion: a key lands the ruler at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await ruler(page).focus()
  await page.keyboard.press("PageUp")
  await expect(ruler(page)).toHaveAttribute("aria-valuetext", "10:00", { timeout: 100 })
})

test("the wheel: a notch is a step, notches add up, a sideways swipe drags and settles on the step", async ({ page }) => {
  const r = ruler(page)
  const box = (await r.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  for (let i = 0; i < 3; i++) await page.mouse.wheel(0, 100)
  await expect(page.getByTestId("at")).toHaveText("09:45")
  await page.mouse.wheel(0, -100)
  await expect(page.getByTestId("at")).toHaveText("09:30")
  // 2px a minute: 60px sideways is half an hour, landing on the step once the fingers rest.
  for (let i = 0; i < 6; i++) await page.mouse.wheel(10, 0)
  await expect(page.getByTestId("at")).toHaveText("10:00")
})

test("the wheel is the page's when the scrubber can't use it", async ({ page }) => {
  const r = ruler(page)
  const fire = (deltaX: number, deltaY: number) =>
    r.evaluate((el, [dx, dy]) => {
      const e = new WheelEvent("wheel", { deltaX: dx, deltaY: dy, bubbles: true, cancelable: true })
      el.dispatchEvent(e)
      return e.defaultPrevented
    }, [deltaX, deltaY] as const)
  // An up/down touchpad swipe over an unfocused scrubber scrolls the page.
  expect(await fire(0, 8)).toBe(false)
  // Focused, the same swipe moves the ruler.
  await r.focus()
  expect(await fire(0, 8)).toBe(true)
  // At the last step a notch further is the page's again.
  await page.keyboard.press("End")
  await expect(page.getByTestId("at")).toHaveText("23:45")
  expect(await fire(0, 100)).toBe(false)
  expect(await fire(0, -100)).toBe(true)
})

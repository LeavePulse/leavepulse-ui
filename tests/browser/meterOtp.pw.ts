import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => page.goto("/tests/browser/?scenario=meter-otp"))

const meter = (page: import("@playwright/test").Page) => page.locator("[data-lp-context-meter]").first()

/** The figure as drawn: each digit's strip is a window onto the digit it is moved to. */
const drawn = (page: import("@playwright/test").Page, id: string) =>
  page
    .getByTestId(id)
    .locator("[data-part=digit]")
    .evaluateAll((cells) =>
      cells
        .map((cell) => {
          const strip = cell.querySelector<HTMLElement>(".lp-nf__strip")
          if (!strip) return cell.textContent ?? ""
          const shift = Number(/translateY\((-?[\d.]+)%\)/.exec(strip.style.transform)?.[1] ?? 0)
          return String(Math.round(-shift / 5) % 10)
        })
        .join(""),
    )

test("context meter: a dot per 1k tokens, each kind its own band, read as a meter", async ({ page }) => {
  const m = meter(page)
  await expect(m.locator("[data-part=dot]")).toHaveCount(200)
  const kinds = await m.locator("[data-part=dot]").evaluateAll((els) => els.map((e) => e.getAttribute("data-kind")))
  expect(kinds.filter((k) => k === "0")).toHaveLength(4)
  expect(kinds.filter((k) => k === "2")).toHaveLength(30)
  expect(kinds.filter((k) => k === null)).toHaveLength(146)
  // Bands are laid end to end in order.
  expect(kinds.slice(0, 5)).toEqual(["0", "0", "0", "0", "1"])
  const box = await m.locator("[data-part=dot]").first().boundingBox()
  expect(Math.round(box!.width)).toBe(11)
  await expect(m.getByRole("meter", { name: "Context" })).toHaveAttribute("aria-valuetext", "54,000 of 200,000 tokens (27%)")
  await expect(m.getByRole("listitem")).toHaveCount(4)
})

test("context meter: pointing at a chip or a dot lights that kind, the rest fall back", async ({ page }) => {
  const m = meter(page)
  await m.locator("[data-part=chip]").nth(1).hover()
  await page.waitForTimeout(400)
  const op = await m.locator("[data-part=dot]").evaluateAll((els) => els.map((e) => Number(getComputedStyle(e).opacity)))
  expect(op[5]).toBe(1) // a Tools dot
  expect(op[0]).toBeLessThan(0.5) // a System dot
  await m.locator("[data-part=dot]").nth(0).hover()
  await page.waitForTimeout(400)
  await expect(m.locator("[data-part=chip]").nth(1)).toHaveClass(/opacity-35/)
  await expect(m.locator("[data-part=chip]").nth(0)).not.toHaveClass(/opacity-35/)
})

test("context meter: the legend is one Tab stop, arrows walk and light it; Shift+F10 opens its menu", async ({ page }) => {
  await page.getByTestId("before").focus()
  await page.keyboard.press("Tab")
  const chips = meter(page).locator("[data-part=chip]")
  await expect(chips.nth(0)).toBeFocused()
  await page.keyboard.press("ArrowRight")
  await expect(chips.nth(1)).toBeFocused()
  await expect(chips.nth(0)).toHaveClass(/opacity-35/)
  await page.keyboard.press("Shift+F10")
  await expect(page.getByRole("menuitem", { name: "Copy breakdown" })).toBeVisible()
})

test("context meter: a compaction ripples along the field and later bands close up", async ({ page }) => {
  const m = meter(page)
  await page.getByTestId("compact").click()
  const after = await m.locator("[data-part=dot]").evaluateAll((els) => els.map((e) => [e.getAttribute("data-kind"), (e as HTMLElement).style.transitionDelay]))
  expect(after.filter(([k]) => k === "2")).toHaveLength(9)
  expect(after[24]![0]).toBe("2")
  expect(after[25]![0]).toBe("3") // Files closed up right after Messages
  // Delays grow along the changed dots: the first at once, later ones after.
  expect(after[25]![1]).toMatch(/\* 0\.000/)
  expect(after[40]![1]).not.toMatch(/\* 0\.000/)
  await expect(m.getByRole("meter")).toHaveAttribute("aria-valuetext", "33,000 of 200,000 tokens (17%)")
})

test("context meter: the bar variant lights with its legend", async ({ page }) => {
  const bar = page.getByTestId("bar")
  await expect(bar.locator("[data-part=segment]")).toHaveCount(4)
  await bar.locator("[data-part=chip]").nth(2).hover()
  await expect(bar.locator("[data-part=segment]").nth(0)).toHaveClass(/opacity-35/)
})

test("number flow pop: only the changed digits are replaced, popping in from below", async ({ page }) => {
  const flow = page.getByTestId("pop")
  const before = await flow.locator(".lp-nf__cell").evaluateAll((els) => els)
  expect(before).toHaveLength(4)
  await flow.locator(".lp-nf__cell").nth(0).evaluate((e) => ((e as HTMLElement).dataset.mark = "kept"))
  await page.getByTestId("bump").click()
  await expect(flow).toHaveClass(/lp-nf--pop-up/)
  await expect(flow.locator(".sr-only")).toHaveText("1284")
  await expect(flow.locator(".lp-nf__cell[data-mark=kept]")).toHaveCount(1) // the unchanged "1" never moved
  await page.waitForTimeout(700)
  await expect(flow.locator(".lp-nf__cell")).toHaveText(["1", "2", "8", "4"])
})

test("number flow under reduced motion lands on its value at mount and on every change", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.reload()
  const flow = page.getByTestId("roll")
  await expect(flow.locator(".sr-only")).toHaveText("4,213")
  await expect.poll(() => drawn(page, "roll")).toBe("4,213")
  await page.getByTestId("roll-bump").click()
  await expect.poll(() => drawn(page, "roll")).toBe("98,765")
  await expect(flow.locator(".lp-nf__cell--pad")).toHaveCount(0)
})

test("otp: typing still advances and pastes; characters are drawn over the cells", async ({ page }) => {
  const first = page.getByRole("textbox").first()
  await first.click()
  await expect(page.locator("[data-part=caret]")).toHaveCount(1)
  await page.keyboard.type("12")
  await expect(page.locator("[data-lp-otp-input] input").nth(2)).toBeFocused()
  await expect(page.locator("[data-part=glyph]").nth(0)).toHaveText("1")
  await expect(page.locator("[data-part=cell]").nth(1)).toHaveAttribute("data-swell", /a|b/)
  await page.keyboard.press("Backspace")
  await expect(page.getByTestId("code")).toHaveText("1")
})

test("otp: a correct code fuses into one Verified capsule under the goo layer", async ({ page }) => {
  await page.locator("[data-lp-otp-input] input").first().click()
  await page.keyboard.type("123456")
  await expect(page.getByTestId("status")).toHaveText("success")
  const verified = page.locator("[data-part=verified]")
  await expect(verified).toHaveText("Verified")
  await expect(verified).toHaveClass(/opacity-100/)
  // The goo filter is on the shapes only, never on the words.
  const goo = page.locator("[data-part=goo]")
  await expect(goo).toHaveCSS("filter", /url/)
  expect(await verified.evaluate((e) => e.closest("[data-part=goo]"))).toBeNull()
  await expect(verified).toHaveCSS("filter", "none")
  await page.waitForTimeout(700)
  const box = await verified.boundingBox()
  expect(Math.round(box!.width)).toBe(128)
  await page.getByTestId("reset").click()
  await expect(verified).toHaveCount(0)
})

test("otp: a wrong code shivers down the row, drains out and clears; typing again is idle", async ({ page }) => {
  await page.locator("[data-lp-otp-input] input").first().click()
  await page.keyboard.type("999999")
  await expect(page.getByTestId("status")).toHaveText("error")
  await expect(page.locator("[data-lp-otp-input]")).toHaveClass(/lp-otp--shiver/)
  await expect(page.getByTestId("code")).toHaveText("", { timeout: 2000 })
  await expect(page.locator("[data-lp-otp-input] input").first()).toBeFocused()
  await page.keyboard.type("4")
  await expect(page.getByTestId("status")).toHaveText("idle")
  await expect(page.getByTestId("code")).toHaveText("4")
})

test("otp under reduced motion: plain states", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.locator("[data-lp-otp-input] input").first().click()
  await page.keyboard.type("999999")
  await expect(page.getByTestId("code")).toHaveText("")
  await expect(page.locator("[data-part=caret]")).toHaveCSS("animation-name", "none")
})

test("otp: autofocus takes the cursor to the first empty cell when the field appears", async ({ page }) => {
  await page.getByTestId("second").click()
  await expect(page.getByTestId("second-code").locator("input:not([type=hidden])").nth(2)).toBeFocused()
})

for (const motion of ["no-preference", "reduce"] as const) {
  test(`number flow: a fraction shown without a journey keeps its places (${motion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: motion })
    await page.goto("/tests/browser/?scenario=meter-otp")
    await expect.poll(() => drawn(page, "still")).toBe("99.72")
    // One that counts up on arrival waits until it is in view.
    await page.getByTestId("arrives").scrollIntoViewIfNeeded()
    await expect.poll(() => drawn(page, "arrives")).toBe("99.72")
    await expect.poll(() => drawn(page, "share")).toBe("90.5%")
    await expect.poll(() => drawn(page, "share-pop")).toBe("90.5%")
    await page.getByTestId("share-bump").click()
    await expect.poll(() => drawn(page, "share")).toBe("7.1%")
    await expect.poll(() => drawn(page, "share-pop")).toBe("7.1%")
  })
}

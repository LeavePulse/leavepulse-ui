import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => {
  await page.goto("/tests/browser/?scenario=people-bits")
})

test("an avatar group shows max faces and folds the rest into +N", async ({ page }) => {
  const group = page.getByRole("list", { name: "People" })
  await expect(group.getByRole("img", { name: "Ada Lovelace" })).toBeVisible()
  await expect(group.locator("[data-lp-avatar-more]")).toHaveText("+3")
  await expect(group.getByRole("img", { name: "3 more" })).toBeVisible()
})

test("password strength fills as rules are met and ticks the checklist", async ({ page }) => {
  const meter = page.locator("[data-lp-password-strength]")
  await expect(meter).toHaveAttribute("data-score", "0")
  await page.getByLabel("Password", { exact: true }).fill("abc")
  await expect(meter).toHaveAttribute("data-score", "1")
  await expect(meter).toContainText("Weak")
  await page.getByLabel("Password", { exact: true }).fill("abcdEF1!")
  await expect(meter).toHaveAttribute("data-score", "4")
  await expect(meter).toContainText("Strong")
  await expect(page.getByRole("status").filter({ hasText: "Password strength: Strong" })).toHaveCount(1)
})

test("image compare: a press moves the divider, arrows step it", async ({ page }) => {
  const box = (await page.locator("[data-lp-image-compare]").boundingBox())!
  await page.mouse.click(box.x + box.width * 0.25, box.y + box.height / 2)
  await expect(page.getByTestId("split")).toHaveText("0.25")
  await page.mouse.move(box.x + box.width * 0.25, box.y + 20)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.75, box.y + 20, { steps: 6 })
  // Held still before letting go, as a hand placing it does; a release in motion is a flick (below).
  await page.waitForTimeout(150)
  await page.mouse.up()
  await expect(page.getByTestId("split")).toHaveText("0.75")
  await page.getByRole("slider", { name: /Divider/ }).focus()
  await page.keyboard.press("ArrowLeft")
  await expect(page.getByTestId("split")).toHaveText("0.70")
  await page.keyboard.press("Home")
  await expect(page.getByTestId("split")).toHaveText("0.00")
})

test("image compare: a flick carries the divider on to the edge it was thrown at", { tag: "@timing" }, async ({ page }) => {
  // The throw is played inside the page and keeps its speed whatever the frame
  // rate: a step a frame is a gentle drag at 30 frames a second, and one of
  // those rightly stops where it is let go.
  await page.locator("[data-lp-image-compare]").evaluate(async (el) => {
    const box = el.getBoundingClientRect()
    const y = box.top + 20
    const at = (f: number) => box.left + box.width * f
    const fire = (type: string, x: number, target: Element) =>
      target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 7, pointerType: "mouse", isPrimary: true, button: 0, buttons: type === "pointerup" ? 0 : 1, clientX: x, clientY: y }))
    const frame = () => new Promise((r) => requestAnimationFrame(r))
    const target = el.ownerDocument.elementFromPoint(at(0.4), y) ?? el
    fire("pointerdown", at(0.4), target)
    const start = performance.now()
    let share = 0.4
    while (share < 0.6) {
      await frame()
      share = Math.min(0.9, 0.4 + (performance.now() - start) * 0.004)
      fire("pointermove", at(share), target)
    }
    fire("pointerup", at(share), target)
  })
  await expect(page.getByTestId("split")).toHaveText("1.00")
})

test("image compare: a fast drag bows the line, which straightens once it stops", async ({ page }) => {
  const box = (await page.locator("[data-lp-image-compare]").boundingBox())!
  const line = page.locator("[data-lp-image-compare] [data-part=line] path")
  await page.mouse.move(box.x + box.width * 0.2, box.y + 20)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.7, box.y + 20, { steps: 2 })
  const bowed = await line.getAttribute("d")
  const [, x0, cx] = bowed!.match(/M ([\d.-]+) 0 Q ([\d.-]+)/)!.map(Number) as number[]
  expect(Math.abs((cx ?? 0) - (x0 ?? 0))).toBeGreaterThan(4)
  await page.waitForTimeout(600)
  const rested = await line.getAttribute("d")
  const m = rested!.match(/M ([\d.-]+) 0 Q ([\d.-]+)/)!
  expect(Math.abs(Number(m[2]) - Number(m[1]))).toBeLessThan(0.5)
  await page.mouse.up()
})

test("reactions toggle, and the add button picks a new one", async ({ page }) => {
  await page.getByRole("button", { name: "👍 2", exact: true }).click()
  await expect(page.getByTestId("reactions")).toHaveText("👍3*")
  await expect(page.getByRole("button", { name: "👍 3, including you" })).toHaveAttribute("aria-pressed", "true")
  await page.getByRole("button", { name: "Add reaction" }).click()
  await page.getByRole("button", { name: "party popper" }).click()
  await expect(page.getByTestId("reactions")).toHaveText("👍3* 🎉1*")
  await page.getByRole("button", { name: "🎉 1, including you" }).click()
  await expect(page.getByTestId("reactions")).toHaveText("👍3*")
})

test("wheel picker: keys step past a disabled row, a press turns to a row, scrolling settles on one", async ({ page, browserName }) => {
  const wheel = page.getByRole("listbox", { name: "Hour" })
  await wheel.focus()
  await page.keyboard.press("ArrowDown")
  await expect(page.getByTestId("hour")).toHaveText("11")
  await expect(wheel.getByRole("option", { name: "11" })).toHaveAttribute("aria-selected", "true")
  await wheel.getByRole("option", { name: "12" }).click()
  await expect(page.getByTestId("hour")).toHaveText("12")
  await wheel.hover()
  await page.mouse.wheel(0, 36 * 3)
  // Firefox under test turns less for the same wheel; wherever it stops, the row in the middle is the one picked.
  if (browserName === "chromium") await expect(page.getByTestId("hour")).toHaveText("15", { timeout: 3000 })
  else await expect(page.getByTestId("hour")).not.toHaveText("12", { timeout: 3000 })
  await expect.poll(() => wheel.evaluate((el) => {
    const row = el.querySelector("[aria-selected=true]")!.getBoundingClientRect()
    const box = el.getBoundingClientRect()
    return Math.abs(row.top + row.height / 2 - box.top - box.height / 2) < 2
  })).toBe(true)
})

test("image compare: the right-click menu shows one side or splits in the middle", async ({ page }) => {
  const compare = page.locator("[data-lp-image-compare]")
  await compare.click({ button: "right" })
  await page.getByRole("menuitemradio", { name: "Show after" }).click()
  await expect(page.getByTestId("split")).toHaveText("0.00")
  await compare.click({ button: "right" })
  await page.getByRole("menuitemradio", { name: "Show before" }).click()
  await expect(page.getByTestId("split")).toHaveText("1.00")
  await compare.click({ button: "right" })
  await page.getByRole("menuitem", { name: "Split in the middle" }).click()
  await expect(page.getByTestId("split")).toHaveText("0.50")
})

test("avatar group: a face with a menu opens it on right-click", async ({ page }) => {
  await page.getByRole("img", { name: "Ada Lovelace" }).click({ button: "right" })
  await expect(page.getByRole("menuitem", { name: "Message" })).toBeVisible()
})

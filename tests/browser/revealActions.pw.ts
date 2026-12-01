import type { Page } from "@playwright/test"
import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => page.goto("/tests/browser/?scenario=reveal-bits"))

const frame = (page: Page, id: string) => page.getByTestId(id)
const content = (page: Page, id: string) => frame(page, id).locator("[data-part=content]")
const strip = (page: Page, id: string) => frame(page, id).locator("[data-part=strip]")

/* Moves the pointer in across one edge of the frame. */
async function enter(page: Page, id: string, from: "left" | "right" | "top" | "bottom") {
  const b = (await frame(page, id).boundingBox())!
  const cx = b.x + b.width / 2
  const cy = b.y + b.height / 2
  const [ox, oy, ix, iy] = {
    left: [b.x - 10, cy, b.x + 12, cy],
    right: [b.x + b.width + 10, cy, b.x + b.width - 12, cy],
    top: [cx, b.y - 10, cx, b.y + 12],
    bottom: [cx, b.y + b.height + 10, cx, b.y + b.height - 12],
  }[from]
  await page.mouse.move(ox!, oy!)
  await page.mouse.move(ix!, iy!, { steps: 3 })
}

test("the actions come out on the edge the pointer came in by; the content slides over, cut off by the frame", async ({ page }) => {
  for (const side of ["left", "top", "right", "bottom"] as const) {
    await enter(page, "hover", side)
    await expect(frame(page, "hover")).toHaveAttribute("data-state", "open")
    await expect(frame(page, "hover")).toHaveAttribute("data-side", side)
    // Landed: the content moved the strip's depth away from that edge, and the strip lines it.
    await expect.poll(async () => {
      const f = (await frame(page, "hover").boundingBox())!
      const c = (await content(page, "hover").boundingBox())!
      const s = (await strip(page, "hover").boundingBox())!
      const moved = { left: c.x - f.x, right: f.x - c.x, top: c.y - f.y, bottom: f.y - c.y }[side]
      const depth = side === "left" || side === "right" ? s.width : s.height
      return Math.round(moved - depth)
    }).toBe(0)
    await page.mouse.move(5, 5)
    await expect(frame(page, "hover")).toHaveAttribute("data-state", "closed")
    // Back in place before the next edge: a strip only turns to another edge once the content is home.
    await expect.poll(async () => {
      const f = (await frame(page, "hover").boundingBox())!
      const c = (await content(page, "hover").boundingBox())!
      return Math.abs(c.x - f.x) + Math.abs(c.y - f.y) < 1
    }).toBe(true)
  }
})

test("tiles fill the strip, a margin all round, and run the action", async ({ page }) => {
  await enter(page, "hover", "right")
  const tiles = strip(page, "hover").locator("[data-part=action]")
  await expect(tiles).toHaveCount(3)
  await page.waitForTimeout(500)
  const s = (await strip(page, "hover").boundingBox())!
  const boxes = await tiles.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect))
  const used = boxes.reduce((sum, b) => sum + b.height, 0)
  expect(used).toBeGreaterThan(s.height - 6 * 4 - 1)
  for (const b of boxes) expect(Math.round(b.width)).toBe(Math.round(s.width - 12))
  await tiles.filter({ hasText: "Download" }).click()
  await expect(page.getByTestId("ran")).toHaveText("save")
})

test("squeeze keeps all of the content in view, shrunk away from the actions", async ({ page }) => {
  await enter(page, "squeeze", "left")
  // A fixed side: `end` wins over the edge the pointer came in by.
  await expect(frame(page, "squeeze")).toHaveAttribute("data-side", "right")
  await expect.poll(async () => {
    const f = (await frame(page, "squeeze").boundingBox())!
    const c = (await content(page, "squeeze").boundingBox())!
    const s = (await strip(page, "squeeze").boundingBox())!
    return { start: Math.round(c.x - f.x), end: Math.round(s.x - (c.x + c.width)), inside: c.y >= f.y && c.y + c.height <= f.y + f.height }
  }).toEqual({ start: 6, end: 0, inside: true })
})

test("press: a click opens it from the nearest edge, a click outside closes it", async ({ page }) => {
  const b = (await frame(page, "press").boundingBox())!
  await enter(page, "press", "left")
  await page.waitForTimeout(200)
  await expect(frame(page, "press")).toHaveAttribute("data-state", "closed")
  await page.mouse.click(b.x + b.width / 2, b.y + 15)
  await expect(frame(page, "press")).toHaveAttribute("data-state", "open")
  await expect(frame(page, "press")).toHaveAttribute("data-side", "top")
  await page.mouse.click(5, 5)
  await expect(frame(page, "press")).toHaveAttribute("data-state", "closed")
})

test("keyboard: focus opens, Enter steps in, arrows walk, Escape closes and gives the focus back", async ({ page }) => {
  await page.getByTestId("before").focus()
  await page.keyboard.press("Tab")
  await expect(frame(page, "hover")).toBeFocused()
  await expect(frame(page, "hover")).toHaveAttribute("data-state", "open")
  await page.keyboard.press("Enter")
  const tiles = strip(page, "hover").locator("[data-part=action]")
  await expect(tiles.nth(0)).toBeFocused()
  await page.keyboard.press("ArrowDown")
  await expect(tiles.nth(1)).toBeFocused()
  await page.keyboard.press("End")
  await expect(tiles.nth(2)).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(page.getByTestId("ran")).toHaveText("drop")
  await page.keyboard.press("Escape")
  await expect(frame(page, "hover")).toBeFocused()
  await expect(frame(page, "hover")).toHaveAttribute("data-state", "closed")
  // Shut, the tiles are out of reach: Tab leaves the frame.
  await page.keyboard.press("Tab")
  await expect(frame(page, "squeeze")).toBeFocused()
})

test("right-click lists the same actions under the title", async ({ page }) => {
  await frame(page, "hover").click({ button: "right", position: { x: 100, y: 80 } })
  const menu = page.locator("[data-lp-context-menu-panel]")
  await expect(menu).toContainText("Valley")
  await menu.getByRole("menuitem", { name: "Download" }).click()
  await expect(page.getByTestId("ran")).toHaveText("save")
})

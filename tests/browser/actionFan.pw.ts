import type { Page } from "@playwright/test"
import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => page.goto("/tests/browser/?scenario=action-fan"))

const fan = (page: Page, testid = "host") => page.getByTestId(testid).locator("[data-lp-action-fan]")
/* Each button's box: size and centre, relative to the host's top-right corner. */
const boxes = (page: Page, testid = "host") =>
  page.getByTestId(testid).evaluate((host) => {
    const h = host.getBoundingClientRect()
    return [...host.querySelectorAll("[data-lp-action-fan] [data-part=action]")].map((b) => {
      const r = b.getBoundingClientRect()
      return { w: r.width, x: r.left + r.width / 2 - h.right, y: r.top + r.height / 2 - h.top }
    })
  })

test("hover fans the buttons out of the corner, each on its own delay; leaving folds them back", async ({ page }) => {
  const rest = await boxes(page)
  expect(rest.every((b) => b.w < 1)).toBe(true)
  await page.getByTestId("host").hover({ position: { x: 20, y: 60 } })
  await expect(fan(page)).toHaveAttribute("data-state", "open")
  // A delay on the target: early on, the first is further out than the last.
  await page.waitForTimeout(60)
  const early = await boxes(page)
  expect(early[0]!.w).toBeGreaterThan(early[2]!.w)
  await page.waitForTimeout(600)
  const open = await boxes(page)
  for (const b of open) {
    expect(Math.round(b.w)).toBe(36)
    // Out past the corner: above the top edge or right of the right edge.
    expect(b.y < 0 || b.x > 0).toBe(true)
  }
  // Each travelled about 55px from where it sat.
  for (let i = 0; i < 3; i++) expect(Math.hypot(open[i]!.x - rest[i]!.x, open[i]!.y - rest[i]!.y)).toBeGreaterThan(48)
  await page.mouse.move(600, 600)
  await expect(fan(page)).toHaveAttribute("data-state", "closed")
  await page.waitForTimeout(700)
  expect((await boxes(page)).every((b) => b.w < 1)).toBe(true)
})

test("a click runs the action", async ({ page }) => {
  await page.getByTestId("host").hover({ position: { x: 20, y: 60 } })
  await page.waitForTimeout(600)
  await page.getByTestId("host").getByRole("button", { name: "Console" }).click()
  await expect(page.getByTestId("picked")).toHaveText("console")
})

test("focus opens it; one Tab stop, arrows walk, Enter runs, Escape closes and hands focus to the host", async ({ page }) => {
  await page.getByTestId("before").focus()
  await page.keyboard.press("Tab")
  await expect(page.getByTestId("host").getByRole("button", { name: "Start" })).toBeFocused()
  await expect(fan(page)).toHaveAttribute("data-state", "open")
  await page.keyboard.press("ArrowRight")
  await expect(page.getByTestId("host").getByRole("button", { name: "Console" })).toBeFocused()
  await page.keyboard.press("End")
  await expect(page.getByTestId("host").getByRole("button", { name: "Stop" })).toBeFocused()
  await page.keyboard.press("ArrowRight")
  await expect(page.getByTestId("host").getByRole("button", { name: "Start" })).toBeFocused()
  await page.keyboard.press("ArrowLeft")
  await page.keyboard.press("Enter")
  await expect(page.getByTestId("picked")).toHaveText("stop")
  await page.keyboard.press("Escape")
  await expect(fan(page)).toHaveAttribute("data-state", "closed")
  await expect(page.getByTestId("host")).toBeFocused()
  // Tab goes on into the fan again, which opens it, and then out of it in one more press (to the card's fan).
  await page.keyboard.press("Tab")
  await expect(fan(page)).toHaveAttribute("data-state", "open")
  await page.keyboard.press("Tab")
  await expect(fan(page).locator("[data-part=action]:focus")).toHaveCount(0)
  await expect(fan(page)).toHaveAttribute("data-state", "closed")
  await expect(fan(page, "card")).toHaveAttribute("data-state", "open")
})

test("reduced motion: the buttons appear in place, without travel", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.getByTestId("host").hover({ position: { x: 20, y: 60 } })
  await page.waitForTimeout(40)
  const first = await boxes(page)
  await page.waitForTimeout(300)
  const later = await boxes(page)
  for (let i = 0; i < 3; i++) {
    expect(Math.round(first[i]!.w)).toBe(36)
    expect(Math.abs(first[i]!.x - later[i]!.x) + Math.abs(first[i]!.y - later[i]!.y)).toBeLessThan(0.5)
  }
})

test("a card's actions fan from its corner and fill its right-click menu", async ({ page }) => {
  const card = page.getByTestId("card")
  await card.hover({ position: { x: 20, y: 20 } })
  await expect(fan(page, "card")).toHaveAttribute("data-state", "open")
  await card.click({ button: "right", position: { x: 20, y: 20 } })
  await page.getByRole("menuitem", { name: "Console" }).click()
  await expect(page.getByTestId("picked")).toHaveText("console")
})

test("a canvas node's data.actions fan out of its corner, unclipped, and run", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=topology&mode=actions")
  const node = page.locator('.vue-flow__node[data-id="ok"]')
  await expect(node).toBeVisible()
  await expect(page.locator('.vue-flow__node[data-id="plain"] [data-lp-action-fan]')).toHaveCount(0)
  await node.hover()
  await expect(node.locator("[data-lp-action-fan]")).toHaveAttribute("data-state", "open")
  await page.waitForTimeout(600)
  const stop = node.getByRole("button", { name: "Stop" })
  const box = (await stop.boundingBox())!
  const card = (await node.boundingBox())!
  expect(box.x + box.width).toBeGreaterThan(card.x + card.width) // out past the card's edge, not clipped away
  await stop.click()
  await expect(page.locator("[data-test-log]")).toContainText('"ran":"stop"')
})

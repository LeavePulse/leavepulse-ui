import type { Locator, Page } from "@playwright/test"
import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => page.goto("/tests/browser/?scenario=panel-scroll"))

/* The panel's own bar is hidden and the kit draws one inside it. */
async function kitBar(panel: Locator) {
  await expect(panel.locator(":scope > [data-lp-panel-scrollbar]")).toHaveCount(1)
  expect(await panel.evaluate((el) => getComputedStyle(el).scrollbarWidth)).toBe("none")
  expect(await panel.evaluate((el) => (el as HTMLElement).offsetWidth - el.clientWidth - parseFloat(getComputedStyle(el).borderLeftWidth) - parseFloat(getComputedStyle(el).borderRightWidth))).toBe(0)
}

async function scrollShowsThumb(page: Page, scroller: Locator) {
  await scroller.evaluate((el) => el.scrollBy(0, 160))
  const bar = scroller.locator("[data-lp-panel-scrollbar] > div").first()
  await expect(bar).toHaveAttribute("data-state", "visible")
  const thumb = bar.locator("[data-lp-thumb]")
  const top = await thumb.evaluate((el) => parseFloat((el as HTMLElement).style.top))
  expect(top).toBeGreaterThan(0)
}

test("a long menu scrolls with the kit's bar, and arrows still bring the highlighted row into view", async ({ page }) => {
  await page.getByTestId("tall-trigger").click()
  const panel = page.locator("[data-lp-dropdown-menu]")
  await expect(panel).toBeVisible()
  await kitBar(panel)
  for (let i = 0; i < 30; i++) await page.keyboard.press("ArrowDown")
  const row = panel.getByRole("menuitem", { name: "Row 30", exact: true })
  await expect(row).toHaveAttribute("data-highlighted", "")
  await expect(row).toBeInViewport()
  await scrollShowsThumb(page, panel)
})

test("a submenu with many rows scrolls with the kit's bar", async ({ page }) => {
  await page.getByTestId("menu-trigger").click()
  await page.getByRole("menuitem", { name: "Section" }).hover()
  await page.keyboard.press("ArrowRight")
  const sub = page.locator("[role=menu]").filter({ has: page.getByRole("menuitem", { name: "Section 40" }) })
  await expect(sub).toBeVisible()
  await kitBar(sub)
  await scrollShowsThumb(page, sub)
})

test("a context menu scrolls with the kit's bar", async ({ page }) => {
  await page.getByTestId("context-area").click({ button: "right" })
  const panel = page.locator("[data-lp-context-menu-panel]")
  await expect(panel).toBeVisible()
  await kitBar(panel)
})

test("a tall popover scrolls inside the kit's scroll area", async ({ page }) => {
  await page.getByTestId("popover-trigger").click()
  const panel = page.locator("[data-lp-popover]")
  await expect(panel).toBeVisible()
  const viewport = panel.locator("[data-reka-scroll-area-viewport]")
  await expect(viewport).toHaveCount(1)
  expect(await viewport.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)
  expect(await panel.evaluate((el) => getComputedStyle(el).overflowY)).toBe("hidden")
})

test("a searchable select's list scrolls with the kit's bar", async ({ page }) => {
  await page.getByRole("button", { name: /^Kind,/ }).click()
  const list = page.locator("[data-part=list]")
  await expect(list).toBeVisible()
  await expect(list.locator(":scope > [data-lp-panel-scrollbar]")).toHaveCount(1)
  await scrollShowsThumb(page, list)
})

test("a select opened while the page is busy still plays its whole entrance", async ({ page }) => {
  const opacities = await page.evaluate(async () => {
    const trigger = [...document.querySelectorAll("button")].find((b) => b.getAttribute("aria-label")?.startsWith("Kind,"))!
    const r = trigger.getBoundingClientRect()
    const init = { bubbles: true, cancelable: true, clientX: r.x + 5, clientY: r.y + 5, pointerType: "mouse", isPrimary: true, button: 0, buttons: 1 }
    trigger.dispatchEvent(new PointerEvent("pointerdown", init))
    trigger.dispatchEvent(new MouseEvent("mousedown", init))
    trigger.dispatchEvent(new PointerEvent("pointerup", { ...init, buttons: 0 }))
    trigger.dispatchEvent(new MouseEvent("mouseup", { ...init, buttons: 0 }))
    trigger.dispatchEvent(new MouseEvent("click", { ...init, buttons: 0 }))
    const busy = performance.now()
    while (performance.now() - busy < 250) { /* a page still building when the panel opens */ }
    const seen: number[] = []
    for (let i = 0; i < 14; i++) {
      await new Promise((done) => requestAnimationFrame(done))
      const panel = document.querySelector("[data-part=panel][data-state=open]")
      if (panel) seen.push(Number(getComputedStyle(panel).opacity))
    }
    return seen
  })
  expect(opacities.some((o) => o > 0.05 && o < 0.95)).toBe(true)
  expect(opacities.at(-1)).toBeGreaterThan(0.95)
})

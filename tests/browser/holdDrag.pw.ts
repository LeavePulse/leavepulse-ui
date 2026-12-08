import type { CDPSession, Page } from "@playwright/test"
import { expect, test } from "./fixtures"

test.use({ hasTouch: true, isMobile: true })

async function touch(cdp: CDPSession, type: "touchStart" | "touchMove" | "touchEnd", x: number, y: number) {
  await cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] })
}

async function center(page: Page, id: string) {
  const box = (await page.getByTestId(id).boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

test("a finger held still on a draggable item opens its menu and does not start a drag", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=hold-drag")
  const cdp = await page.context().newCDPSession(page)
  const at = await center(page, "item-u1")
  await touch(cdp, "touchStart", at.x, at.y)
  await page.waitForTimeout(900)
  await expect(page.getByTestId("menu")).toHaveText("menu")
  await expect(page.getByTestId("state")).toHaveText("idle")
  await touch(cdp, "touchEnd", at.x, at.y)
  await expect(page.getByTestId("log")).toHaveText("none")
})

test("a finger held and then moved drags the item and no menu opens", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=hold-drag")
  const cdp = await page.context().newCDPSession(page)
  const from = await center(page, "item-u1")
  const to = await center(page, "zone-b")
  await touch(cdp, "touchStart", from.x, from.y)
  await page.waitForTimeout(400)
  for (let step = 1; step <= 10; step++) {
    await touch(cdp, "touchMove", from.x + ((to.x - from.x) * step) / 10, from.y + ((to.y - from.y) * step) / 10)
    await page.waitForTimeout(30)
  }
  await page.waitForTimeout(500)
  await touch(cdp, "touchEnd", to.x, to.y)
  await expect(page.getByTestId("log")).toHaveText("u1:a>b")
  await expect(page.getByTestId("menu")).toHaveText("no-menu")
})

import type { Page } from "@playwright/test"
import { expect, test } from "./fixtures"
import { fingers } from "./touch"

test.use({ hasTouch: true })

async function center(page: Page, id: string) {
  const box = (await page.getByTestId(id).boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

test("a finger held still on a draggable item opens its menu and does not start a drag", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=hold-drag")
  const finger = await fingers(page)
  const at = await center(page, "item-u1")
  await finger.start([at])
  await page.waitForTimeout(900)
  await expect(page.getByTestId("menu")).toHaveText("menu")
  await expect(page.getByTestId("state")).toHaveText("idle")
  await finger.end()
  await expect(page.getByTestId("log")).toHaveText("none")
})

test("a finger held and then moved drags the item and no menu opens", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=hold-drag")
  const finger = await fingers(page)
  const from = await center(page, "item-u1")
  const to = await center(page, "zone-b")
  await finger.start([from])
  await page.waitForTimeout(400)
  for (let step = 1; step <= 10; step++) {
    await finger.move([{ x: from.x + ((to.x - from.x) * step) / 10, y: from.y + ((to.y - from.y) * step) / 10 }])
    await page.waitForTimeout(30)
  }
  await page.waitForTimeout(500)
  await finger.end()
  await expect(page.getByTestId("log")).toHaveText("u1:a>b")
  await expect(page.getByTestId("menu")).toHaveText("no-menu")
})

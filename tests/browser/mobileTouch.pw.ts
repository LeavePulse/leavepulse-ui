import { expect, test } from "./fixtures"

test.use({ hasTouch: true, isMobile: true, viewport: { width: 400, height: 800 } })

test("pull to refresh: a finger pulling down from the top past the threshold refreshes; a short pull does not", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=mobile-bits")
  const scroller = page.getByTestId("ptr").locator("> .contents > div").last()
  const box = (await scroller.boundingBox())!
  const touch = (type: string, y: number) =>
    scroller.dispatchEvent(type, { touches: type === "touchend" ? [] : [{ identifier: 1, clientX: box.x + 50, clientY: y }], changedTouches: [{ identifier: 1, clientX: box.x + 50, clientY: y }] })
  // Short pull.
  await touch("touchstart", box.y + 10)
  await touch("touchmove", box.y + 40)
  await touch("touchend", box.y + 40)
  await page.waitForTimeout(400)
  await expect(page.getByTestId("refreshed")).toHaveText("0")
  // Long pull.
  await touch("touchstart", box.y + 10)
  for (let y = 30; y <= 260; y += 30) await touch("touchmove", box.y + y)
  await expect(page.getByTestId("ptr")).toHaveAttribute("data-state", "armed")
  await touch("touchend", box.y + 260)
  await expect(page.getByTestId("refreshed")).toHaveText("1")
  await expect(page.getByTestId("ptr")).toHaveAttribute("data-state", "idle")
})

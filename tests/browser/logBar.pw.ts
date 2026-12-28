import type { Page } from "@playwright/test"
import { expect, test } from "./fixtures"

const visit = (page: Page, extra: string) => page.goto(`/tests/browser/?scenario=log-bar&${extra}`)

/* Where the search and each icon of the bar are, relative to the bar. */
const lines = (page: Page) =>
  page.locator("[data-part=toolbar]").evaluate((bar) => {
    const box = bar.getBoundingClientRect()
    const middle = (el: Element) => {
      const at = el.getBoundingClientRect()
      return Math.round(at.top - box.top + at.height / 2)
    }
    const search = bar.querySelector("[data-lp-input]")!
    const icons = [...bar.querySelectorAll("[data-lp-log-tools] button")]
    return {
      search: middle(search),
      searchFills: search.getBoundingClientRect().width / (box.width - 16),
      icons: [...new Set(icons.map(middle))],
      count: icons.length,
      spill: bar.scrollWidth - bar.clientWidth,
    }
  })
const settled = (page: Page) => page.waitForTimeout(500)

for (const [width, own] of [[320, false], [320, true], [360, true]] as const) {
  test(`a bar ${width}px wide${own ? " with a button of the app's" : ""} gives the search its own line and keeps the icons together`, async ({ page }) => {
    // A wide window: the viewer's own width is what counts.
    await page.setViewportSize({ width: 1400, height: 700 })
    await visit(page, `w=${width}${own ? "&own" : ""}`)
    await settled(page)
    const bar = await lines(page)
    expect(bar.count).toBe(own ? 7 : 6)
    expect(bar.searchFills).toBeGreaterThan(0.98)
    expect(bar.icons).toHaveLength(1)
    expect(bar.icons[0]).toBeGreaterThan(bar.search + 15)
    expect(bar.spill).toBeLessThanOrEqual(0)
  })
}

test("a bar with room for everything is one line, and the change between the two is eased", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 700 })
  await visit(page, "w=700&own&plain")
  await settled(page)
  const wide = await lines(page)
  expect(wide.icons).toHaveLength(1)
  expect(Math.abs(wide.icons[0]! - wide.search)).toBeLessThanOrEqual(1)

  const heights = await page.evaluate(async () => {
    const log = document.querySelector<HTMLElement>("[data-part=toolbar]")!.parentElement!.parentElement!
    const seen = new Set<number>()
    ;(window as unknown as { setWidth: (w: number) => void }).setWidth(330)
    const start = performance.now()
    while (performance.now() - start < 700) {
      await new Promise(requestAnimationFrame)
      seen.add(Math.round(log.getBoundingClientRect().height))
    }
    return [...seen]
  })
  expect(heights.length, "heights on the way").toBeGreaterThan(2)
  const narrow = await lines(page)
  expect(narrow.icons[0]).toBeGreaterThan(narrow.search + 15)
})

test.describe("under a finger", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 700 } })

  for (const width of [320, 390]) {
    test(`the icons are 40px and still one line at ${width}`, async ({ page, browserName }) => {
      test.skip(browserName !== "chromium", "only Chromium turns the pointer coarse with hasTouch")
      await page.setViewportSize({ width, height: 700 })
      await visit(page, `w=${width}&own`)
      await settled(page)
      const bar = await lines(page)
      expect(bar.icons).toHaveLength(1)
      const small = await page.locator("[data-lp-log-tools] button").evaluateAll((all) =>
        all.filter((el) => {
          const box = el.getBoundingClientRect()
          const after = getComputedStyle(el, "::after")
          return Math.max(box.width, Number.parseFloat(after.width) || 0) < 40 || Math.max(box.height, Number.parseFloat(after.height) || 0) < 40
        }).map((el) => el.getAttribute("aria-label")),
      )
      expect(small).toEqual([])
    })
  }
})

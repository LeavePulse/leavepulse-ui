import type { Locator, Page } from "@playwright/test"
import { expect, test } from "./fixtures"

const open = async (page: Page, current: string, width = 390) => {
  await page.setViewportSize({ width, height: 800 })
  await page.goto(`/tests/browser/?scenario=shell-crumbs&current=${encodeURIComponent(current)}`)
  await expect(page.locator("[data-test=page]")).toBeVisible()
  await page.waitForTimeout(400)
}
const crumbs = (page: Page) => page.locator("header [data-part=breadcrumbs] [data-part=item]")
const cut = (loc: Locator) => loc.evaluate((node) => node.scrollWidth > node.clientWidth + 1)
const label = (item: Locator) => item.locator("[data-part=current], [data-part=link]").first()

for (const name of ["Segmented", "QrScanner Inputs"]) {
  test(`at 390px beside the preview's actions, "${name}" shows whole`, async ({ page }) => {
    await open(page, name)
    const last = label(crumbs(page).last())
    await expect(last).toHaveText(name)
    for (const node of await last.locator("*").all()) expect(await cut(node)).toBe(false)
  })
}

test("actions that do not fit scroll under a faded edge rather than a hard cut", async ({ page }) => {
  await open(page, "QrScanner Inputs")
  const strip = page.locator("header [data-part=actions]")
  expect(await strip.evaluate((node) => node.scrollWidth > node.clientWidth + 1)).toBe(true)
  await expect(strip).toHaveAttribute("data-lp-more-end", "")
  const mask = await strip.evaluate((node) => getComputedStyle(node).maskImage || getComputedStyle(node).webkitMaskImage)
  expect(mask).toContain("gradient")
})

for (const path of ["segmented", "qr-scanner"]) {
  test(`the preview at 390px: /component/${path} shows the page's crumb whole and no action cut at the edge`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`/component/${path}`)
    const header = page.locator("header[data-part=header]").first()
    const last = header.locator("[data-part=breadcrumbs] [data-part=item]").last()
    await expect(last).toBeVisible()
    await page.waitForTimeout(600)
    for (const node of await last.locator("*").all()) expect(await cut(node)).toBe(false)
    const strip = header.locator(":scope > div > [data-part=actions]")
    expect(await strip.evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBe(true)
    const edge = (await strip.boundingBox())!
    for (const child of await strip.locator(":scope > *").all()) {
      const b = await child.boundingBox()
      if (b) expect(b.x + b.width).toBeLessThanOrEqual(Math.min(edge.x + edge.width, 390) + 0.5)
    }
  })
}

test("at 390px the page's own crumb is whole; the parents give way first", async ({ page }) => {
  await open(page, "Segmented")
  const last = label(crumbs(page).last())
  await expect(last).toHaveText("Segmented")
  expect(await cut(last)).toBe(false)
  expect(await cut(last.locator("*").last())).toBe(false)
  // The heading names the page.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Segmented")
})

test("a page name too long for the bar alone is cut with an ellipsis after the parents have folded", async ({ page }) => {
  await open(page, "Segmented controls with a remarkably long page name")
  const items = crumbs(page)
  const last = items.last()
  const rest = await last.boundingBox()
  // The parents are down to an ellipsis each: narrower than their words.
  for (let i = 0; i < 2; i++) {
    const parent = items.nth(i)
    expect((await parent.boundingBox())!.width).toBeLessThan(48)
    await expect(parent).toHaveAttribute("title", /Components|Forms/)
  }
  // The page name takes most of the trail and ends in an ellipsis.
  const trail = (await page.locator("header [data-part=breadcrumbs]").boundingBox())!
  expect(rest!.width).toBeGreaterThan(trail.width * 0.6)
  const text = last.locator("[data-part=current] *").last()
  expect(await text.evaluate((node) => getComputedStyle(node).textOverflow)).toBe("ellipsis")
  // At least a dozen letters of it stay readable.
  expect(rest!.width).toBeGreaterThan(100)
})

test("on a desktop the whole trail shows", async ({ page }) => {
  await open(page, "Segmented", 1280)
  const items = crumbs(page)
  for (let i = 0; i < 3; i++) expect(await cut(label(items.nth(i)))).toBe(false)
})

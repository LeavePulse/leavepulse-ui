import type { Locator, Page } from "@playwright/test"
import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 900 })
  await page.goto("/tests/browser/?scenario=consumer-asks-127")
})

const el = (page: Page, name: string) => page.locator(`[data-test=${name}]`)
const box = async (loc: Locator) => (await loc.boundingBox())!

test.describe("badge icon", () => {
  for (const size of ["sm", "md", "lg"]) {
    for (const tone of ["neutral", "brand", "success", "warning", "danger", "outline"]) {
      test(`${size} ${tone}: the icon is drawn, sized to the words and centred on them`, async ({ page }) => {
        const badge = el(page, `badge-${size}-${tone}`)
        const icon = badge.locator("[data-part=icon] svg")
        await expect(icon).toBeVisible({ timeout: 15_000 })
        const text = badge.locator("[data-part=content]")
        const fontSize = await text.evaluate((node) => parseFloat(getComputedStyle(node).fontSize))
        const i = await box(icon)
        const b = await box(badge)
        expect(Math.abs(i.height - fontSize)).toBeLessThanOrEqual(1.5)
        // Vertically centred in the chip, within a pixel.
        expect(Math.abs(i.y + i.height / 2 - (b.y + b.height / 2))).toBeLessThanOrEqual(1)
        // Before the words, inside the chip.
        expect(i.x).toBeGreaterThan(b.x)
        expect(i.x + i.width).toBeLessThan(b.x + b.width)
        // In the tone's colour: the svg draws with currentColor.
        const colour = (node: Element) => getComputedStyle(node).color
        expect(await icon.evaluate(colour)).toBe(await badge.evaluate(colour))
      })
    }
  }

  test("an icon does not change the chip's height", async ({ page }) => {
    for (const size of ["sm", "md", "lg"]) {
      const plain = await page.evaluate((s) => {
        const host = document.querySelector(`[data-test=badge-${s}-neutral]`) as HTMLElement
        return host.getBoundingClientRect().height
      }, size)
      expect(plain).toBeGreaterThan(0)
    }
    const withIcon = await box(el(page, "badge-md-neutral"))
    const plain = await box(el(page, "badge-plain"))
    expect(Math.abs(withIcon.height - plain.height)).toBeLessThanOrEqual(0.5)
  })

  test("the leading slot takes the icon's place", async ({ page }) => {
    const badge = el(page, "badge-leading")
    await expect(badge.locator("[data-part=icon] [data-test=own-mark]")).toBeVisible()
    await expect(badge.locator("[data-part=icon] svg")).toHaveCount(0)
  })
})

test.describe("segmented overflow", () => {
  const items = (seg: Locator) => seg.locator("[data-part=item]")
  const cut = (loc: Locator) => loc.evaluate((node) => node.scrollWidth > node.clientWidth + 1)

  test("a bar that fits keeps its size and whole labels", async ({ page }) => {
    const seg = el(page, "seg-fit")
    const labels = seg.locator("[data-part=label]")
    for (let i = 0; i < 3; i++) expect(await cut(labels.nth(i))).toBe(false)
    const b = await box(seg)
    expect(b.width).toBeLessThan(300)
    const row = seg.locator("[data-part=row]")
    expect(await row.evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBe(true)
  })

  test("a bar too wide for its container stays inside it, its labels cut with an ellipsis", async ({ page }) => {
    const name = "seg-shrink"
    const seg = el(page, name)
    const parent = await box(el(page, name.replace("seg-", "box-")))
    const b = await box(seg)
    expect(b.x + b.width).toBeLessThanOrEqual(parent.x + parent.width + 0.5)
    const labels = seg.locator("[data-part=label]")
    let anyCut = false
    for (let i = 0; i < 5; i++) anyCut ||= await cut(labels.nth(i))
    expect(anyCut).toBe(true)
    expect(await labels.first().evaluate((node) => getComputedStyle(node).textOverflow)).toBe("ellipsis")
    // At this width the floors are not reached, so nothing scrolls.
    const row = seg.locator("[data-part=row]")
    expect(await row.evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBe(true)
  })

  for (const name of ["seg-scroll", "seg-jelly", "seg-block"]) {
    test(`${name}: below the floor the row scrolls inside the bar, with a faded edge`, async ({ page }) => {
      const seg = el(page, name)
      const parent = await box(el(page, name.replace("seg-", "box-")))
      const b = await box(seg)
      expect(b.x + b.width).toBeLessThanOrEqual(parent.x + parent.width + 0.5)
      const row = seg.locator("[data-part=row]")
      expect(await row.evaluate((node) => node.scrollWidth > node.clientWidth + 1)).toBe(true)
      await expect(row).toHaveAttribute("data-lp-more-end", "")
      // Each segment keeps at least its floor: a few letters, not a sliver.
      for (let i = 0; i < 5; i++) expect((await box(items(seg).nth(i))).width).toBeGreaterThan(50)
      // Cutting would not have spared the scroll, so nothing is cut.
      for (let i = 0; i < 5; i++) expect(await cut(seg.locator("[data-part=label]").nth(i))).toBe(false)
    })
  }

  test("the row's room for thumb-sized hit areas does not swallow a click on what sits just above", async ({ page }) => {
    const above = el(page, "above")
    const b = await box(above)
    const seg = await box(el(page, "seg-shrink"))
    // The button's lower edge sits within the row's 12px of reach above the bar.
    expect(seg.y - (b.y + b.height)).toBeLessThan(12)
    await page.mouse.click(b.x + b.width / 2, b.y + b.height - 2)
    await expect(above).toHaveText("above 1")
  })

  test("picking a segment off to the side brings it and its pill into view", async ({ page }) => {
    const seg = el(page, "seg-scroll")
    const row = seg.locator("[data-part=row]")
    await row.evaluate((node) => node.scrollTo({ left: node.scrollWidth }))
    await items(seg).last().click()
    await expect(items(seg).last()).toHaveAttribute("data-state", "on")
    await page.mouse.move(0, 0)
    await page.waitForTimeout(400)
    const r = await box(row)
    const pill = await box(items(seg).last().locator("[data-part=pill]"))
    expect(pill.x).toBeGreaterThanOrEqual(r.x - 1)
    expect(pill.x + pill.width).toBeLessThanOrEqual(r.x + r.width + 1)
    // The keyboard brings the first one back in view.
    await items(seg).last().focus()
    await page.keyboard.press("Home")
    await page.keyboard.press("Space")
    await expect(items(seg).first()).toHaveAttribute("data-state", "on")
    await page.waitForTimeout(500)
    const first = await box(items(seg).first())
    expect(first.x).toBeGreaterThanOrEqual(r.x - 1)
  })

  test("the jelly pill moves with the scrolled row", async ({ page }) => {
    const seg = el(page, "seg-jelly")
    const pill = seg.locator("[data-lp-jelly-pill]")
    await expect(pill).toBeVisible()
    await page.mouse.move(0, 0)
    const row = seg.locator("[data-part=row]")
    const before = await box(pill)
    const firstItem = await box(items(seg).first())
    expect(Math.abs(before.x - firstItem.x)).toBeLessThanOrEqual(2)
    await row.evaluate((node) => { node.scrollLeft = 40 })
    await page.waitForTimeout(50)
    const after = await box(pill)
    const movedItem = await box(items(seg).first())
    expect(Math.abs(after.x - movedItem.x)).toBeLessThanOrEqual(2)
  })
})

test.describe("segmented in a narrow box at 390 px", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 1400 })
  })
  const items = (seg: Locator) => seg.locator("[data-part=item]")
  /* A label is whole, or its cut keeps at least three letters and the ellipsis. */
  const readable = (label: Locator) =>
    label.evaluate((node) => {
      if (node.scrollWidth <= node.clientWidth + 1) return true
      const probe = document.createElement("span")
      probe.style.cssText = "position:absolute;visibility:hidden;white-space:nowrap"
      probe.textContent = `${[...(node.textContent ?? "")].slice(0, 3).join("")}\u2026`
      node.appendChild(probe)
      const stub = probe.getBoundingClientRect().width
      probe.remove()
      return node.clientWidth >= stub - 0.5
    })

  for (const name of ["seg-icons", "seg-icons-wide", "seg-density", "seg-scroll", "seg-shrink"]) {
    test(`${name}: no label is cut to a stub of one or two letters`, async ({ page }) => {
      await expect(el(page, name).locator("[data-part=item]").first()).toBeVisible()
      await page.waitForTimeout(200)
      const labels = el(page, name).locator("[data-part=label]:not(.sr-only)")
      for (let i = 0; i < (await labels.count()); i++) expect(await readable(labels.nth(i))).toBe(true)
    })
  }

  test("with room for the labels, icon segments keep them whole", async ({ page }) => {
    const seg = el(page, "seg-icons-wide")
    const labels = seg.locator("[data-part=label]")
    await expect(labels).toHaveText(["List", "Grid", "Board"])
    for (let i = 0; i < 3; i++) await expect(labels.nth(i)).not.toHaveClass(/sr-only/)
    const row = seg.locator("[data-part=row]")
    expect(await row.evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBe(true)
  })

  test("icon segments that cannot fit their labels go icon-only before the row scrolls", async ({ page }) => {
    const seg = el(page, "seg-icons")
    const parent = await box(el(page, "box-icons"))
    const b = await box(seg)
    expect(b.x + b.width).toBeLessThanOrEqual(parent.x + parent.width + 0.5)
    const row = seg.locator("[data-part=row]")
    expect(await row.evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBe(true)
    for (const [i, name] of ["List", "Grid", "Board"].entries()) {
      const item = items(seg).nth(i)
      await expect(item).toHaveAttribute("aria-label", name)
      await expect(item).toHaveAccessibleName(name)
      expect((await box(item.locator("[data-part=label]"))).width).toBeLessThanOrEqual(1)
    }
    await items(seg).nth(1).hover()
    await expect(page.locator("[data-lp-tooltip] [data-part=body]")).toHaveText("Grid")
  })

  test("icon-only and still too wide: the row scrolls with a faded edge", async ({ page }) => {
    const seg = el(page, "seg-icons-tight")
    await expect(items(seg).first()).toHaveAttribute("aria-label", "List")
    const row = seg.locator("[data-part=row]")
    expect(await row.evaluate((node) => node.scrollWidth > node.clientWidth + 1)).toBe(true)
    await expect(row).toHaveAttribute("data-lp-more-end", "")
  })

  test("a row cut at its edge fades over more than a letter or two", async ({ page }) => {
    const row = el(page, "seg-density").locator("[data-part=row]")
    await expect(row).toHaveAttribute("data-lp-more-end", "")
    await page.waitForTimeout(400)
    const [fade, font, mask] = await row.evaluate((node) => {
      const s = getComputedStyle(node)
      const item = node.querySelector("[data-part=item]")!
      return [parseFloat(s.getPropertyValue("--lp-strip-fade-end")), parseFloat(getComputedStyle(item).fontSize), s.maskImage || s.webkitMaskImage]
    })
    expect(mask).toContain("gradient")
    expect(fade).toBeGreaterThanOrEqual(font * 2.5 - 0.5)
  })
})

test.describe("catalog item at 390 px", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 })
  })
  const title = (page: Page, name: string) => el(page, name).locator("[data-part=title]")
  const cut = (loc: Locator) => loc.evaluate((node) => node.scrollWidth > node.clientWidth + 1)

  test("a title that fits is whole; the byline gives way first", async ({ page }) => {
    const t = title(page, "cat-via")
    await expect(t).toHaveText("ViaVersion")
    expect(await cut(t)).toBe(false)
    const byline = t.locator("xpath=following-sibling::span")
    const room = (await box(t.locator(".."))).width
    expect((await box(t)).width + (await box(byline)).width).toBeLessThanOrEqual(room + 1)
  })

  test("a title longer than its line ellipsizes at the line's end, not before", async ({ page }) => {
    const t = title(page, "cat-long")
    expect(await cut(t)).toBe(true)
    const line = await box(t.locator(".."))
    expect((await box(t)).width).toBeGreaterThan(line.width - 2)
  })

  test("lines=2 lets the title wrap once and puts the byline under it", async ({ page }) => {
    const t = title(page, "cat-two")
    const lh = await t.evaluate((node) => parseFloat(getComputedStyle(node).lineHeight))
    const h = (await box(t)).height
    expect(h).toBeGreaterThan(lh * 1.5)
    expect(h).toBeLessThan(lh * 2.5)
    const byline = t.locator("xpath=following-sibling::span")
    expect((await box(byline)).y).toBeGreaterThanOrEqual((await box(t)).y + h - 1)
  })
})

import type { Locator, Page } from "@playwright/test"
import { expect, settledBox, test } from "./fixtures"

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 430, height: 900 })
  await page.goto("/tests/browser/?scenario=consumer-asks-126")
})

const row = (page: Page, name: string) => page.locator(`[data-test=${name}]`)
const lineHeight = (el: Locator) => el.evaluate((node) => parseFloat(getComputedStyle(node).lineHeight))
const clipped = (el: Locator) => el.evaluate((node) => node.scrollWidth > node.clientWidth + 1)

test("object row: a badge in #sub is drawn whole, not cut by the sub line's ellipsis", async ({ page }) => {
  const sub = row(page, "badge-row").locator("[data-part=sub]")
  const badge = page.locator("[data-test=badge]")
  await expect(badge).toHaveText("перегружен")
  // Slot content lays out on its own: the line does not clip it or force it onto one ellipsized line.
  expect(await sub.evaluate((node) => getComputedStyle(node).overflow)).toBe("visible")
  expect(await sub.evaluate((node) => getComputedStyle(node).textOverflow)).not.toBe("ellipsis")
  expect(await clipped(badge)).toBe(false)
  // A block of the slot's own is valid there: the line is not a <p>.
  expect(await sub.evaluate((node) => node.tagName)).not.toBe("P")
})

test("object row: a flex line with a progress bar in #sub keeps the bar's width", async ({ page }) => {
  const line = page.locator("[data-test=bar-line]")
  const body = row(page, "bar-row").locator("[data-part=body]")
  const bar = await settledBox(page.locator("[data-test=bar]"))
  // The line takes the body's width, and the bar the room its label leaves.
  expect((await line.boundingBox())!.width).toBeGreaterThan((await body.boundingBox())!.width - 2)
  expect(bar.width).toBeGreaterThan(120)
})

test("object row: plain title and sub stay one ellipsized line by default", async ({ page }) => {
  const sub = row(page, "plain-row").locator("[data-part=sub]")
  const title = row(page, "plain-row").locator("[data-part=title] > span").first()
  expect(await clipped(sub)).toBe(true)
  expect(await clipped(title)).toBe(true)
  expect((await sub.boundingBox())!.height).toBeLessThan((await lineHeight(sub)) * 1.5)
  expect((await title.boundingBox())!.height).toBeLessThan((await lineHeight(title)) * 1.5)
})

for (const name of ["two-row", "two-person"]) {
  test(`${name === "two-row" ? "object" : "person"} row: lines=2 wraps a long title and sub onto two lines, then clamps`, async ({ page }) => {
    const sub = row(page, name).locator("[data-part=sub]")
    const title = row(page, name).locator("[data-part=title] > span").first()
    for (const part of [sub, title]) {
      const lh = await lineHeight(part)
      const height = (await part.boundingBox())!.height
      expect(height).toBeGreaterThan(lh * 1.5)
      expect(height).toBeLessThan(lh * 2.5)
      // Clamped, not spilling: the rest of the text is hidden below the second line.
      expect(await part.evaluate((node) => node.scrollHeight > node.clientHeight + 1)).toBe(true)
    }
  })
}

for (const mode of ["slide", "jelly"]) {
  test(`bottom nav (${mode}): five Russian labels fit at 390 px with the same inset at both ends`, async ({ page }) => {
    const nav = page.locator(`[data-test=${mode}-nav]`)
    const items = nav.locator("[data-part=item]")
    await expect(items).toHaveCount(5)
    const bar = await settledBox(nav)
    const first = (await items.first().boundingBox())!
    const last = (await settledBox(items.last()))!
    // The bar has room at its sides: the end items do not touch its edges, and both ends sit in by the same.
    const left = first.x - bar.x
    const right = bar.x + bar.width - (last.x + last.width)
    expect(left).toBeGreaterThanOrEqual(4)
    expect(Math.abs(left - right)).toBeLessThanOrEqual(1)
    // The current label (the last, «Настройки») is drawn whole and clear of the edge.
    const label = items.last().locator("[data-part=label]")
    await expect(label).toHaveText("Настройки")
    expect(await clipped(label)).toBe(false)
    const labelBox = (await label.boundingBox())!
    expect(bar.x + bar.width - (labelBox.x + labelBox.width)).toBeGreaterThanOrEqual(12)
    // Whichever page is current, its label is whole («Приложения» included).
    for (const [index, name] of ["Главная", "Серверы", "Приложения", "Статистика", "Настройки"].entries()) {
      await items.nth(index).click()
      const current = items.nth(index).locator("[data-part=label]")
      await expect(current).toHaveText(name)
      await expect.poll(() => clipped(current)).toBe(false)
    }
    await items.last().click()
    if (mode === "slide") {
      // Equal columns, every label whole, and the bar over the current one centred on it.
      const widths = await items.evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().width))
      expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(1)
      for (const each of await items.locator("[data-part=label]").all()) expect(await clipped(each)).toBe(false)
      // Neighbouring labels keep a gap between them.
      const boxes = await items.locator("[data-part=label]").evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect()))
      for (let i = 1; i < boxes.length; i++) expect(boxes[i].left - boxes[i - 1].right).toBeGreaterThanOrEqual(4)
      const firstLabel = (await items.first().locator("[data-part=label]").boundingBox())!
      expect(firstLabel.x - bar.x).toBeGreaterThanOrEqual(12)
      const marker = items.last().locator("[data-part=marker]")
      await expect.poll(async () => {
        const box = (await marker.boundingBox())!
        return Math.abs(box.x + box.width / 2 - (last.x + last.width / 2))
      }).toBeLessThanOrEqual(0.5)
    }
  })
}

for (const width of [300, 220]) {
  test(`insight: in a ${width} px column the icon stays on the title's line and the action drops under`, async ({ page }) => {
    const insight = page.locator(`[data-test=insight-${width}]`)
    const icon = await settledBox(insight.locator("[data-part=icon]"))
    const title = (await insight.locator("[data-part=body]").boundingBox())!
    const actions = (await insight.locator("[data-part=actions]").boundingBox())!
    // Beside the title, not on a line of its own above it.
    expect(icon.x + icon.width).toBeLessThanOrEqual(title.x)
    expect(icon.y).toBeLessThan(title.y + title.height)
    expect(title.y).toBeLessThan(icon.y + icon.height)
    // The text is not squeezed to nothing: it has the room the icon leaves.
    expect(title.width).toBeGreaterThan(width - 120)
    expect(actions.y).toBeGreaterThanOrEqual(title.y + title.height)
  })
}

test("insight: a wide one keeps icon, text and action on one line", async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 900 })
  const insight = page.locator("[data-test=insight-wide]")
  const icon = await settledBox(insight.locator("[data-part=icon]"))
  const actions = (await insight.locator("[data-part=actions]").boundingBox())!
  expect(Math.abs(icon.y + icon.height / 2 - (actions.y + actions.height / 2))).toBeLessThanOrEqual(2)
})

import type { Page } from "@playwright/test"
import { expect, test } from "./fixtures"

const open = (page: Page, part: string, extra = "") => page.goto(`/tests/browser/?scenario=consumer-asks-135&part=${part}${extra}`)
const PHONE = { width: 390, height: 844 }
const alphaOf = (color: string) => {
  const m = /[\d.]+\)$/.exec(color)
  return color.startsWith("rgba") || color.includes("/") ? Number.parseFloat(m?.[0] ?? "1") : 1
}

for (const mode of ["light", "dark"])
  test(`fill look, ${mode}: the track of segments and tabs has an edge of its own`, async ({ page }) => {
    await open(page, "segmented", `&look=graphite&mode=${mode}`)
    for (const track of [page.locator("[data-test=segmented]"), page.getByRole("tablist").locator("xpath=ancestor::*[contains(@class, 'bg-surface-inset')]")]) {
      const border = await track.evaluate((el) => getComputedStyle(el).borderTopColor)
      expect(alphaOf(border), border).toBeGreaterThan(0.1)
    }
  })

test("object row: a hint without a value is shown, a value keeps its place over the hint", async ({ page }) => {
  await open(page, "rows")
  const hint = page.locator("[data-test=hint-only]")
  await expect(hint.locator("[data-part=valueHint]")).toHaveText("measured an hour ago")
  await expect(hint.locator("[data-part=value]")).toHaveCount(0)
  await expect(page.locator("[data-test=both] [data-part=value]")).toHaveText("42 ms")
})

test("object row: the chevron is drawn on rows that open, and a press on it opens the row", async ({ page }) => {
  await open(page, "rows")
  const chevron = page.locator("[data-test=opens] [data-part=chevron]")
  await expect(chevron).toBeVisible()
  await expect(page.locator("[data-test=both] [data-part=chevron]")).toHaveCount(0)
  await expect(page.locator("[data-lp-person-row] [data-part=chevron]")).toHaveCount(1)
  const box = (await chevron.boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect(page.locator("[data-test=presses]")).toHaveText("1")
  await expect(page.locator("[data-test=opens]").getByRole("button")).toHaveAccessibleName("Opens a page")
})

test("app shell: headerHeight sizes the header, the rail's header, and what sticks under them", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, "shell", "&header=40px")
  const header = page.locator("[data-part=header]").first()
  await expect.poll(async () => (await header.boundingBox())!.height).toBe(40)
  const brand = page.locator("[data-lp-sidebar] [data-part=header]").first()
  await expect.poll(async () => (await brand.boundingBox())!.height).toBe(40)
  await page.mouse.move(700, 500)
  await page.mouse.wheel(0, 600)
  await expect.poll(async () => (await page.locator("[data-test-sticky]").boundingBox())!.y).toBe(40)
  await page.evaluate(() => ((window as unknown as { asks: { headerHeight: { value: number } } }).asks.headerHeight.value = 56))
  await expect.poll(async () => (await header.boundingBox())!.height).toBe(56)
  await expect.poll(async () => (await page.locator("[data-test-sticky]").boundingBox())!.y).toBe(56)
})

test("app shell: 4rem without headerHeight", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, "shell")
  await expect.poll(async () => (await page.locator("[data-part=header]").first().boundingBox())!.height).toBe(64)
})

test("section: content in the default slot stands under the heading, full width", async ({ page }) => {
  await open(page, "section")
  const body = (await page.locator("[data-test=body]").boundingBox())!
  const title = (await page.locator("[data-lp-section] [data-part=title]").boundingBox())!
  const root = (await page.locator("[data-lp-section]").boundingBox())!
  expect(body.y).toBeGreaterThan(title.y + title.height)
  expect(Math.round(body.width)).toBe(Math.round(root.width))
})

test("modal as a sheet: as tall as its content, and a new step starts from its top", async ({ page }) => {
  await page.setViewportSize(PHONE)
  await open(page, "modal", "&open")
  const sheet = page.locator("[data-lp-drawer]")
  await expect(sheet).toBeVisible()
  await expect.poll(async () => (await sheet.boundingBox())!.height).toBeGreaterThan(700)
  expect((await sheet.boundingBox())!.height).toBeLessThanOrEqual(PHONE.height * 0.94 + 1)
  const view = sheet.locator("[data-reka-scroll-area-viewport]")
  await view.evaluate((el) => el.scrollTo({ top: 200, behavior: "instant" }))
  await page.locator("[data-test=next]").click()
  await expect(sheet.getByText("Step 2, line 1", { exact: true })).toBeVisible()
  await expect.poll(() => view.evaluate((el) => el.scrollTop)).toBe(0)
  await page.locator("[data-test=next]").click()
  await expect.poll(async () => (await sheet.boundingBox())!.height).toBeLessThan(260)
  // Still at the bottom edge once it has shrunk.
  const box = (await sheet.boundingBox())!
  expect(Math.round(box.y + box.height)).toBe(PHONE.height)
})

test("modal: a new step starts from its top in the dialog too", async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 600 })
  await open(page, "modal", "&open")
  const view = page.locator("[role=dialog] [data-reka-scroll-area-viewport]")
  await view.evaluate((el) => el.scrollTo({ top: 200, behavior: "instant" }))
  await page.locator("[data-test=next]").click()
  await expect(page.getByText("Step 2, line 1", { exact: true })).toBeVisible()
  await expect.poll(() => view.evaluate((el) => el.scrollTop)).toBe(0)
})

test("chart: a mark's words are readable without a colour of their own", async ({ page }) => {
  await open(page, "chart")
  const chart = page.locator("[data-test=marks]")
  await chart.scrollIntoViewIfNeeded()
  const labels = chart.locator("[data-part=markLabel]")
  await expect(labels).toHaveCount(3)
  for (const label of await labels.all()) {
    const [fill, line, halo] = await label.evaluate((el) => {
      const probe = document.createElement("i")
      probe.style.color = "var(--color-line-strong)"
      el.closest("[data-lp-chart]")!.append(probe)
      const faint = getComputedStyle(probe).color
      probe.remove()
      const s = getComputedStyle(el)
      return [s.fill, faint, s.paintOrder]
    })
    expect(fill).not.toBe(line)
    expect(halo).toContain("stroke")
  }
})

test("chart: its marks are whole in the document once it was seen, and on paper even if it was not", async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 600 })
  await open(page, "chart", "&low")
  const clip = (name: string) => page.locator(`[data-test=${name}] clipPath[id$=reveal] rect`)
  await expect.poll(async () => Number(await clip("chart").getAttribute("width"))).toBeGreaterThan(300)
  // Far below the fold: still waiting.
  expect(await clip("low").getAttribute("width")).toBe("0")
  const bars = () => page.locator("[data-test=low-bars] [data-lp-chart-bar]").evaluateAll((all) => Math.max(...all.map((el) => (el as SVGPathElement).getBBox().height)))
  expect(await bars()).toBeLessThan(3)
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")))
  await expect.poll(async () => Number(await clip("low").getAttribute("width"))).toBeGreaterThan(300)
  expect(await bars()).toBeGreaterThan(60)
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")))
})

test("table as a list: a two-line cell reads as one fact, on the line with the rest", async ({ page }) => {
  await page.setViewportSize(PHONE)
  await open(page, "table")
  const row = page.locator("[data-test=table] .lp-line-row").first()
  const tops = await row.locator(".lp-line-field").evaluateAll((all) =>
    all.map((el) => {
      const range = document.createRange()
      range.selectNodeContents(el)
      const first = range.getClientRects()
      return Math.min(...[...first].filter((r) => r.height > 0).map((r) => r.bottom))
    }),
  )
  for (const bottom of tops) expect(Math.abs(bottom - tops[0]!)).toBeLessThan(4)
  const owner = row.locator(".lp-line-field", { hasText: "Anya" })
  expect((await owner.innerText()).split(/\s+/)).toEqual(["Anya", "Infrastructure"])
  expect((await owner.boundingBox())!.height).toBeLessThan(22)
  expect(await owner.getByText("Anya", { exact: true }).evaluate((el) => getComputedStyle(el, "::after").content)).toBe('","')
})

test("filter bar on a phone: the search has a row, the filters share the next", async ({ page }) => {
  await page.setViewportSize(PHONE)
  await open(page, "filters")
  const search = (await page.locator("[data-test=filters] [data-part=search]").first().boundingBox())!
  const [a, b] = await page.locator("[data-test=filters] [data-lp-filter]").evaluateAll((all) => all.map((el) => el.getBoundingClientRect().toJSON() as DOMRect))
  expect(search.width).toBeGreaterThan(320)
  expect(a!.top).toBeGreaterThan(search.y + search.height)
  expect(Math.round(b!.top)).toBe(Math.round(a!.top))
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect.poll(async () => (await page.locator("[data-test=filters] [data-part=search]").first().boundingBox())!.width).toBeLessThan(400)
})

test("pipeline across: a step's description stands under its state", async ({ page }) => {
  await open(page, "steps")
  const texts = page.locator("[data-test=pipeline] [data-part=description]")
  await expect(texts).toHaveText(["Image built and signed", "Three suites of five are green", "Waits for an approval"])
  const [meta, text] = await Promise.all([page.locator("[data-test=pipeline] [data-part=meta]").first().boundingBox(), texts.first().boundingBox()])
  expect(text!.y).toBeGreaterThanOrEqual(meta!.y + meta!.height - 1)
})

test("sticky scroll pinned on a phone: one picture, held at the top, changing with the step", async ({ page }) => {
  await page.setViewportSize(PHONE)
  await open(page, "sticky", "&phone")
  const root = page.locator("[data-test=sticky]")
  await expect(root.locator("[data-part=stepMedia]")).toHaveCount(0)
  const media = root.locator("[data-part=media]")
  await expect(media).toContainText("Create a server")
  await expect(root.locator("[aria-current=step]")).toContainText("Pick a game")
  const seen: string[] = []
  const max = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)
  expect(max).toBeGreaterThan(100)
  for (let top = 0; top <= max + 20; top += 20) {
    await page.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), top)
    await page.waitForTimeout(30)
    const text = (await root.locator("[aria-current=step] h3").textContent())!
    if (seen.at(-1) !== text) seen.push(text)
  }
  expect(seen).toEqual(["Create a server", "Add mods", "Invite your friends"])
  await page.evaluate(() => window.scrollTo({ top: 100, behavior: "instant" }))
  expect(Math.round((await media.boundingBox())!.y)).toBe(0)
  const boxes = await root.locator("[data-part=step]").evaluateAll((all) => all.map((el) => el.getBoundingClientRect().toJSON() as DOMRect))
  expect(boxes[1]!.top - boxes[0]!.bottom).toBeLessThanOrEqual(40)
})

test("stepper: what is read after a step's name is a label", async ({ page }) => {
  await open(page, "steps")
  const items = page.locator("[data-test=stepper] [data-part=label]")
  await expect(items.nth(0)).toContainText("(completed)")
  await expect(items.nth(1)).toContainText("(current step)")
  const own = page.locator("[data-test=stepper-own] [data-part=label]")
  await expect(own.nth(0)).toContainText("(ready)")
  await expect(own.nth(1)).toContainText("(you are here)")
})

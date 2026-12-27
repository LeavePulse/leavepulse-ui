import { expect, test } from "./fixtures"

test("a section holding a wide table or chart does not widen a phone page", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/tests/browser/?scenario=consumer-asks-136&part=section")
  await expect(page.getByRole("heading", { name: "Wide" })).toBeVisible()
  const sections = page.locator("[data-lp-section]")
  await expect(sections).toHaveCount(3)
  for (const section of await sections.all())
    await expect.poll(async () => (await section.boundingBox())!.width).toBeLessThanOrEqual(358)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

test("a fact's label stands level with the first line of its value", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=consumer-asks-136&part=facts")
  await expect(page.locator("[data-lp-data-row]")).toHaveCount(5)
  const rows = await page.locator("[data-lp-data-row]").evaluateAll((els) =>
    els.map((el) => {
      const line = (part: string) => {
        const range = document.createRange()
        range.selectNodeContents(el.querySelector(`[data-part=${part}]`)!)
        const rects = [...range.getClientRects()].filter((r) => r.width > 0)
        return { top: Math.min(...rects.map((r) => r.top)), height: range.getBoundingClientRect().height }
      }
      return { off: Math.abs(line("label").top - line("value").top), lines: line("value").height }
    }),
  )
  for (const row of rows) expect(row.off).toBeLessThanOrEqual(3)
  expect(rows.slice(1).every((row) => row.lines > 30)).toBe(true)
})

for (const theme of ["", "&light"])
  test(`the terminal's words read on its dark ground${theme && " in a light theme"}`, async ({ page }) => {
    await page.goto(`/tests/browser/?scenario=consumer-asks-136&part=terminal${theme}`)
    const output = page.locator("[data-lp-terminal] [data-part=output]")
    await expect(output).toHaveCount(7)
    await expect(output.last()).toBeVisible()
    const ratios = await page.locator("[data-lp-terminal]").evaluate((root) => {
      const ctx = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true })!
      const luminance = (color: string) => {
        ctx.clearRect(0, 0, 1, 1)
        ctx.fillStyle = color
        ctx.fillRect(0, 0, 1, 1)
        const [r, g, b] = [...ctx.getImageData(0, 0, 1, 1).data].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
        return 0.2126 * r + 0.7152 * g + 0.0722 * b
      }
      const ground = luminance(getComputedStyle(root).backgroundColor)
      return [...root.querySelectorAll("[data-part=output] > span, [data-part=prompt] > span")].map((el) => [el.textContent, (luminance(getComputedStyle(el).color) + 0.05) / (ground + 0.05)] as const)
    })
    expect(ratios).toHaveLength(8)
    for (const [word, ratio] of ratios) expect(ratio, String(word)).toBeGreaterThanOrEqual(4.5)
  })

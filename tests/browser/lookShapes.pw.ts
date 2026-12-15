import type { Page } from "@playwright/test"
import { expect, test } from "./fixtures"

test.use({ viewport: { width: 1920, height: 1080 } })

const PARTS = {
  input: "[data-testid=shapes] [data-lp-input]",
  select: "[data-testid=select] [data-part=trigger], [data-part=trigger][data-testid=select]",
  button: "[data-testid=button]",
  segment: "[data-testid=segmented] [data-part=item]",
  tab: "[data-testid=tabs] [data-part=trigger]",
}

async function radii(page: Page): Promise<Record<string, { radius: number; height: number }>> {
  return page.evaluate((parts: Record<string, string>) => {
    const out: Record<string, { radius: number; height: number }> = {}
    for (const [name, selector] of Object.entries(parts)) {
      const el = document.querySelector(selector)
      if (!el) throw new Error(`no ${name}`)
      out[name] = { radius: parseFloat(getComputedStyle(el).borderTopLeftRadius), height: el.getBoundingClientRect().height }
    }
    return out
  }, PARTS)
}

async function tileRadius(page: Page): Promise<{ icon: number; tile: number }> {
  return page.evaluate(() => {
    const icon = document.querySelector("[data-testid=insight] [data-part=icon]")!
    const probe = document.createElement("div")
    probe.style.borderRadius = "var(--radius-tile)"
    document.body.append(probe)
    const tile = parseFloat(getComputedStyle(probe).borderTopLeftRadius)
    probe.remove()
    return { icon: parseFloat(getComputedStyle(icon).borderTopLeftRadius), tile }
  })
}

for (const look of ["graphite", "soft"]) {
  test(`${look}: fields, buttons, segments and tabs share one pill at the theme's default corners`, async ({ page }) => {
    await page.goto(`/tests/browser/?scenario=look-shapes&look=${look}`)
    await expect(page.getByTestId("shapes")).toBeVisible()
    const r = await radii(page)
    const values = new Set(Object.values(r).map((p) => p.radius))
    expect(values.size, JSON.stringify(r)).toBe(1)
    for (const part of Object.values(r)) expect(part.radius).toBeGreaterThanOrEqual(part.height / 2)
    const t = await tileRadius(page)
    expect(t.icon).toBe(t.tile)
    expect(t.icon).toBeLessThan(r.button!.height / 2)
  })

  test(`${look}: lowering the corners squares every pill down to the input's radius`, async ({ page }) => {
    await page.goto(`/tests/browser/?scenario=look-shapes&look=${look}&corners=sharp`)
    await expect(page.getByTestId("shapes")).toBeVisible()
    const r = await radii(page)
    for (const part of Object.values(r)) expect(part.radius, JSON.stringify(r)).toBe(3)
    const t = await tileRadius(page)
    expect(t.icon).toBe(t.tile)
  })
}

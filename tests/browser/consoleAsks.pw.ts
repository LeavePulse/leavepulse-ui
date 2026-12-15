import { expect, test } from "./fixtures"

test.describe("console page asks", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/tests/browser/?scenario=console-asks")
  })

  test("rolling text keeps a space at the edge of the part that rolls", async ({ page }) => {
    const partial = page.getByTestId("partial")
    const narrow = (await partial.boundingBox())!.width
    await page.evaluate(() => ((window as any).consoleAsks.count.value = "3 / 20"))
    await expect(partial).toHaveText("3 / 20")
    await page.waitForTimeout(450)
    const wide = (await partial.boundingBox())!.width
    // Two spaces more, not collapsed into nothing.
    expect(wide - narrow).toBeGreaterThan(6)
    const columns = page.getByTestId("columns")
    const space = columns.locator('[data-part="column"]').nth(1)
    expect((await space.boundingBox())!.width).toBeGreaterThan(2)
    await page.evaluate(() => ((window as any).consoleAsks.stepped.value = "4"))
    await expect(columns).toHaveText("4 / 20")
    await page.waitForTimeout(450)
    expect((await space.boundingBox())!.width).toBeGreaterThan(2)
  })

  test("a log viewer with height fill takes the rest of its parent and scrolls inside", async ({ page }) => {
    const parent = (await page.getByTestId("fill-parent").boundingBox())!
    const viewer = page.getByTestId("fill")
    const box = (await viewer.boundingBox())!
    expect(Math.abs(box.y + box.height - (parent.y + parent.height))).toBeLessThan(2)
    expect(Math.abs(box.height - (parent.height - 40))).toBeLessThan(2)
    const viewport = viewer.locator('[data-part="viewport"]').first()
    const scroll = await viewport.evaluate((el) => ({ client: el.clientHeight, full: el.scrollHeight }))
    expect(scroll.full).toBeGreaterThan(scroll.client)
    // parse read the Log4j prefixes: time and level columns, the prefix gone from the text.
    await expect(viewer.locator('[data-part="message"]').first()).toHaveText(/^job \d+ done/)
  })

  test("the fold of repeats is a model and is remembered with persist", async ({ page }) => {
    await page.goto("/tests/browser/?scenario=console-asks&persist=console")
    await page.evaluate(() => localStorage.clear())
    await page.reload()
    await expect(page.getByTestId("group-value")).toHaveText("false")
    await page.evaluate(() => ((window as any).consoleAsks.group.value = true))
    await expect(page.getByTestId("fill").locator('[data-part="row"]')).toHaveCount(1)
    await expect.poll(() => page.evaluate(() => Object.entries(localStorage).find(([k]) => k.includes("console:group"))?.[1] ?? null)).toContain("true")
    await page.reload()
    await expect(page.getByTestId("group-value")).toHaveText("true")
  })

  test("a quiet selection leaves the row's background and marks it with a bar and the brand", async ({ page }) => {
    const look = (id: string) =>
      page.getByTestId(id).evaluate((el) => {
        const style = getComputedStyle(el)
        const bar = getComputedStyle(el, "::before")
        const title = el.querySelector('[data-part="title"]')!
        return { bg: style.backgroundColor, bar: bar.scale, barColour: bar.backgroundColor, title: getComputedStyle(title).color }
      })
    const fill = await look("row-fill")
    expect(fill.bg).not.toBe("rgba(0, 0, 0, 0)")
    await page.waitForTimeout(400)
    const on = await look("row-b")
    const off = await look("row-a")
    expect(on.bg).toBe("rgba(0, 0, 0, 0)")
    // Tailwind's scale-y: the selected row's bar at full height, the other's folded to nothing.
    expect(on.bar).toBe("1")
    expect(off.bar).toBe("1 0")
    expect(on.title).not.toBe(off.title)
    await page.getByTestId("row-a").locator('[data-part="link"]').click()
    await page.waitForTimeout(400)
    expect((await look("row-a")).bar).toBe("1")
    expect((await look("row-b")).bar).toBe("1 0")
  })

  test("tabs with trailing content draw the baseline across the whole row", async ({ page }) => {
    const bar = page.getByTestId("tabs-box").locator('[data-part="bar"]')
    const box = (await page.getByTestId("tabs-box").boundingBox())!
    const line = await bar.evaluate((el) => {
      const r = el.getBoundingClientRect()
      const before = getComputedStyle(el, "::before")
      return { width: r.width, lineHeight: before.height, left: before.left, right: before.right }
    })
    expect(Math.abs(line.width - box.width)).toBeLessThan(1)
    expect(line.lineHeight).toBe("1px")
    const trailing = (await page.getByTestId("trailing").boundingBox())!
    expect(trailing.x + trailing.width).toBeGreaterThan(box.x + box.width - 20)
    const tablist = page.getByTestId("tabs-box").locator('[role="tablist"]')
    expect(await tablist.evaluate((el) => getComputedStyle(el).borderBottomColor)).toBe("rgba(0, 0, 0, 0)")
    // The active marker sits on the line.
    const marker = (await page.getByTestId("tabs-box").locator('[data-part="indicator"]').boundingBox())!
    const barBox = (await bar.boundingBox())!
    expect(Math.abs(marker.y + marker.height - (barBox.y + barBox.height))).toBeLessThan(1.5)
  })
})

test.describe("page height variables", () => {
  for (const mode of ["document", "region"]) {
    test(`a page body filled with --lp-body-height ends at the window's bottom (${mode})`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 800 })
      await page.goto(`/tests/browser/?scenario=console-shell${mode === "region" ? "&region" : ""}`)
      const filler = page.getByTestId("filler")
      await expect(filler).toBeVisible()
      await expect.poll(async () => (await filler.boundingBox())!.height).toBeGreaterThan(300)
      const box = (await filler.boundingBox())!
      const pad = await page.locator('[data-part="page"]').first().evaluate((el) => {
        const content = el.querySelector('[data-part="content"]') ?? el
        return parseFloat(getComputedStyle(content).paddingBottom)
      })
      // The filler ends where the page's bottom padding begins: nothing scrolls.
      expect(Math.abs(box.y + box.height - (800 - pad))).toBeLessThan(2)
      const scrolls = await page.evaluate(() => document.documentElement.scrollHeight > innerHeight + 1)
      expect(scrolls).toBe(false)
    })
  }
})

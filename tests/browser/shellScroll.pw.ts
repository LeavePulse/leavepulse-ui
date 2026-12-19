import { expect, test } from "./fixtures"
import type { Page } from "@playwright/test"

/*
 * The shell places a page the same way whichever scrolls it: the window (the
 * default) or its own region. An anchor lands its scroll margin below the
 * header in both, which in the document is sticky over the page.
 */
for (const scroll of ["document", "region"] as const) {
  test.describe(`scrolling the ${scroll}`, () => {
    const open = (page: Page, rest: string) => page.goto(`/tests/browser/?scenario=shell-scroll&scroll=${scroll}&${rest}`)
    const scroller = (page: Page) =>
      scroll === "document" ? page.locator("html") : page.locator("main [data-reka-scroll-area-viewport]")
    const scrollTop = (page: Page) => scroller(page).evaluate((el) => Math.round(el.scrollTop))
    const anchorGap = (page: Page, id: string) =>
      page.evaluate((target) => {
        const el = document.getElementById(target)!
        const header = document.querySelector("header")!
        return Math.round(el.getBoundingClientRect().top - header.getBoundingClientRect().bottom)
      }, id)
    const go = (page: Page, to: string, hash = "") =>
      page.evaluate(([p, h]) => (window as unknown as { shellGo: (page: string, hash?: string) => void }).shellGo(p!, h), [to, hash])

    test("back returns a page to where it was left, a new page starts at the top", async ({ page }) => {
      await open(page, "page=a")
      await expect(page.getByText("Paragraph A1", { exact: true })).toBeVisible()
      await scroller(page).evaluate((el) => el.scrollTo({ top: 1500, behavior: "instant" }))
      await go(page, "b")
      await expect(page.getByText("Paragraph B1", { exact: true })).toBeVisible()
      await expect.poll(() => scrollTop(page)).toBe(0)
      await page.goBack()
      await expect(page.getByText("Paragraph A1", { exact: true })).toBeAttached()
      await expect.poll(() => scrollTop(page)).toBe(1500)
    })

    test("a reload lands where the page was before it", async ({ page }) => {
      await open(page, "page=a")
      await expect(page.getByText("Paragraph A1", { exact: true })).toBeVisible()
      await scroller(page).evaluate((el) => el.scrollTo({ top: 1200, behavior: "instant" }))
      // A real reload: the fixture's page.reload is a fresh navigation to the same address.
      await Promise.all([page.waitForEvent("load"), page.evaluate(() => location.reload())])
      await expect(page.getByText("Paragraph A1", { exact: true })).toBeAttached()
      await expect.poll(() => scrollTop(page)).toBe(1200)
    })

    test("a hash lands on its anchor even when the anchor renders late, keeping its scroll margin", async ({ page }) => {
      await open(page, "page=a")
      await expect(page.getByText("Paragraph A1", { exact: true })).toBeVisible()
      await go(page, "b", "#b-late")
      await expect(page.locator("#b-late")).toBeAttached()
      await expect.poll(() => anchorGap(page, "b-late")).toBe(24)
    })

    test("an address opened with a hash lands on it", async ({ page }) => {
      await open(page, "page=a#a-deep")
      await expect(page.locator("#a-deep")).toBeAttached()
      await expect.poll(() => anchorGap(page, "a-deep")).toBe(24)
    })

    test("a new hash on the same page glides there", async ({ page }) => {
      await open(page, "page=a")
      await expect(page.getByText("Paragraph A1", { exact: true })).toBeVisible()
      await scroller(page).evaluate((el) => {
        const seen: number[] = []
        const until = performance.now() + 1500
        const sample = () => {
          seen.push(el.scrollTop)
          if (performance.now() < until) requestAnimationFrame(sample)
        }
        requestAnimationFrame(sample)
        Object.assign(window, { glidePath: seen })
      })
      await go(page, "a", "#a-deep")
      await expect.poll(() => anchorGap(page, "a-deep")).toBe(24)
      const path = await page.evaluate(() => (window as unknown as { glidePath: number[] }).glidePath)
      const end = path.at(-1)!
      expect(path.some((top) => top > 0 && top < end - 10)).toBe(true)
    })
  })
}

/* LpBanner's place in the shell: right under the header, across the whole content region, in view however far the page scrolls. */
for (const scroll of ["document", "region"] as const) {
  test(`the banner slot spans the content region and stays under the header (${scroll} scrolls)`, async ({ page }) => {
    await page.goto(`/tests/browser/?scenario=shell-scroll&scroll=${scroll}&page=a&banner`)
    const banner = page.locator("[data-part=banner]")
    await expect(banner.getByText("No connection")).toBeVisible()
    const place = () =>
      page.evaluate(() => {
        const b = document.querySelector("[data-part=banner]")!.getBoundingClientRect()
        const h = document.querySelector("header")!.getBoundingClientRect()
        const m = document.querySelector("main")!.getBoundingClientRect()
        return { gap: Math.round(b.top - h.bottom), left: Math.round(b.left - m.left), right: Math.round(m.right - b.right) }
      })
    expect(await place()).toEqual({ gap: 0, left: 0, right: 0 })
    await page.mouse.move(800, 500)
    await page.mouse.wheel(0, 3000)
    await expect.poll(async () => (await place()).gap).toBe(0)
  })
}

/*
 * The banner strip the page scrolls under: the shell's surface lies beneath
 * the banner's translucent tint, so nothing of the page shows through it, and
 * once the page is under it a line and a shadow mark its edge.
 */
const TONES = ["brand", "neutral", "success", "warning", "danger"]
for (const theme of ["light", "dark", "paper", "paperDark"]) {
  test(`the sticky banner strip is opaque in every tone (${theme})`, async ({ page }) => {
    for (const [i, tone] of TONES.entries()) {
      const look = i % 2 ? "&look=soft" : ""
      await page.goto(`/tests/browser/?scenario=shell-scroll&scroll=document&page=a&banner&tone=${tone}&theme=${theme}${look}`)
      const strip = page.locator("[data-part=banner]")
      await expect(strip.getByText("No connection")).toBeVisible()
      const alpha = await strip.evaluate((el) => {
        const c = getComputedStyle(el).backgroundColor
        const m = /rgba?\(([^)]+)\)|color\(srgb ([^)]+)\)/.exec(c)
        const parts = (m?.[1] ?? m?.[2] ?? "").split(/[\s,/]+/).filter(Boolean)
        return parts.length > 3 ? Number(parts[3]) : 1
      })
      expect(alpha, `${tone} strip`).toBe(1)
      expect(await strip.evaluate((el) => getComputedStyle(el).boxShadow)).toBe("none")
      await page.mouse.move(800, 500)
      await page.mouse.wheel(0, 1500)
      await expect.poll(() => strip.evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe("none")
      // What is under the strip's middle is the banner, not the page scrolled beneath it.
      const top = await page.evaluate(() => {
        const r = document.querySelector("[data-part=banner]")!.getBoundingClientRect()
        return !!document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest("[data-part=banner]")
      })
      expect(top).toBe(true)
    }
  })
}

test.describe("overscroll", () => {
  const viewport = (page: Page) => page.locator("main [data-reka-scroll-area-viewport]")
  const overscroll = (page: Page) =>
    page.evaluate(() => [document.documentElement, document.body].map((el) => getComputedStyle(el).overscrollBehaviorY))

  test("a region page that fits is no scroller, and nothing overscrolls", async ({ page }) => {
    await page.goto("/tests/browser/?scenario=shell-scroll&scroll=region&page=short")
    await expect(page.getByText("Short 1", { exact: true })).toBeVisible()
    const box = await viewport(page).evaluate((el) => {
      const style = getComputedStyle(el)
      return { overflowY: style.overflowY, overscroll: style.overscrollBehaviorY, fits: el.scrollHeight <= el.clientHeight }
    })
    expect(box).toEqual({ overflowY: "auto", overscroll: "contain", fits: true })
    expect(await overscroll(page)).toEqual(["none", "none"])
  })

  test("a region page that overflows still scrolls, by wheel too", async ({ page }) => {
    await page.goto("/tests/browser/?scenario=shell-scroll&scroll=region&page=a")
    await expect(page.getByText("Paragraph A1", { exact: true })).toBeVisible()
    const view = viewport(page)
    expect(await view.evaluate((el) => [getComputedStyle(el).overflowY, el.scrollHeight > el.clientHeight])).toEqual(["auto", true])
    await view.hover()
    await page.mouse.wheel(0, 600)
    await expect.poll(() => view.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
  })

  test("the document frame leaves the window's overscroll alone", async ({ page }) => {
    await page.goto("/tests/browser/?scenario=shell-scroll&scroll=document&page=a")
    await expect(page.getByText("Paragraph A1", { exact: true })).toBeVisible()
    expect(await overscroll(page)).toEqual(["auto", "auto"])
  })
})

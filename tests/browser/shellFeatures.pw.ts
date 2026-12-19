import type { Page } from "@playwright/test"
import { expect, test } from "./fixtures"

const open = (page: Page, query: string) => page.goto(`/tests/browser/?scenario=shell-features&${query}`)
const headerBottom = (page: Page) => page.locator("header").first().evaluate((el) => el.getBoundingClientRect().bottom)
const opacityAnimations = (page: Page) =>
  page.evaluate(() => document.getAnimations().filter((a) => "opacity" in ((a.effect as KeyframeEffect).getKeyframes()[0] ?? {})).length)
const goTo = (page: Page, path: string) =>
  page.evaluate((next) => {
    ;(window as unknown as { shellFeatures: { path: { value: string } } }).shellFeatures.path.value = next
  }, path)

/* What scrolls the page: the window by default, the shell's own region with `region`. */
for (const scroll of ["document", "region"] as const) {
  test.describe(`scrolling the ${scroll}`, () => {
    const mode = scroll === "region" ? "&region" : ""
    const scroller = (page: Page) => (scroll === "document" ? page.locator("html") : page.locator("main [data-reka-scroll-area-viewport]"))
    const scrollMain = (page: Page, top: number) => scroller(page).evaluate((el, value) => el.scrollTo({ top: value, behavior: "instant" }), top)

    test("the header leaves on the way down and returns on the way up", async ({ page }) => {
      await open(page, `collapse${mode}`)
      await scrollMain(page, 800)
      await expect.poll(() => headerBottom(page)).toBeLessThanOrEqual(1)
      await scrollMain(page, 500)
      await expect.poll(() => headerBottom(page)).toBeGreaterThan(60)
    })

    test("tabbing into a hidden header brings it back", async ({ page }) => {
      await open(page, `collapse${mode}`)
      await scrollMain(page, 800)
      await expect.poll(() => headerBottom(page)).toBeLessThanOrEqual(1)
      await page.getByRole("button", { name: "Save" }).focus()
      await expect.poll(() => headerBottom(page)).toBeGreaterThan(60)
    })

    test("the button back to the top appears past its distance and keeps focus in the page", async ({ page }) => {
      await open(page, `top${mode}`)
      const button = page.getByRole("button", { name: "Back to top" })
      await expect(button).toHaveCount(0)
      await scrollMain(page, 400)
      await button.click()
      await expect(button).toHaveCount(0)
      await expect(page.getByRole("main")).toBeFocused()
      await expect.poll(() => scroller(page).evaluate((el) => el.scrollTop)).toBe(0)
    })

    test("density tightens the page and marks main", async ({ page }) => {
      await open(page, `density${mode}`)
      await expect(page.getByRole("main")).toHaveAttribute("data-lp-density", "compact")
      const padding = await page.locator("[data-test-page]").evaluate((el) => getComputedStyle(el.parentElement!).paddingTop)
      expect(padding).toBe("12px")
    })

    test("a new path fades the page and the header on one clock", async ({ page }) => {
      await open(page, `fade${mode}`)
      await goTo(page, "/b")
      await expect.poll(() => opacityAnimations(page)).toBeGreaterThanOrEqual(2)
    })

    test("the aside scrolls on its own and keeps the page in place", async ({ page }) => {
      await page.setViewportSize({ width: 1300, height: 700 })
      await open(page, `aside${mode}`)
      const side = page.locator("aside [data-reka-scroll-area-viewport]")
      await side.evaluate((el) => el.scrollTo({ top: 300, behavior: "instant" }))
      await expect.poll(() => scroller(page).evaluate((el) => el.scrollTop)).toBe(0)
      expect(await side.evaluate((el) => el.scrollTop)).toBe(300)
      const [main, aside] = await Promise.all([page.getByRole("main").boundingBox(), page.getByRole("complementary").boundingBox()])
      expect(main!.x + main!.width).toBeLessThanOrEqual(aside!.x + 1)
      expect(aside!.y).toBe(main!.y)
    })
  })
}

test.describe("scrolling the document", () => {
  test("the page is the document's, so a full-page capture gets all of it", async ({ page }) => {
    await page.setViewportSize({ width: 1300, height: 700 })
    await open(page, "")
    const sizes = await page.evaluate(() => ({ page: document.documentElement.scrollHeight, view: innerHeight }))
    expect(sizes.page).toBeGreaterThan(3000)
    expect(sizes.view).toBe(700)
  })

  test("the rail and the header stay in view while the page scrolls under them", async ({ page }) => {
    await page.setViewportSize({ width: 1300, height: 700 })
    await open(page, "")
    await page.locator("html").evaluate((el) => el.scrollTo({ top: 1500, behavior: "instant" }))
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(1500)
    const rail = await page.getByRole("navigation").first().boundingBox()
    expect(rail!.y).toBe(0)
    expect(rail!.height).toBe(700)
    expect(await page.locator("header").first().evaluate((el) => el.getBoundingClientRect().top)).toBe(0)
  })

  test("the aside stays beside the page, under the header", async ({ page }) => {
    await page.setViewportSize({ width: 1300, height: 700 })
    await open(page, "aside")
    await page.locator("html").evaluate((el) => el.scrollTo({ top: 1500, behavior: "instant" }))
    const aside = await page.getByRole("complementary").boundingBox()
    expect(aside!.y).toBe(64)
    expect(aside!.height).toBe(700 - 64)
  })

  test("the bottom bar stays at the foot of the screen", async ({ page }) => {
    await page.setViewportSize({ width: 400, height: 700 })
    await open(page, "bottom")
    await page.locator("html").evaluate((el) => el.scrollTo({ top: 1500, behavior: "instant" }))
    const bar = await page.locator("nav").filter({ has: page.getByRole("button", { name: "More" }) }).boundingBox()
    expect(Math.round(bar!.y + bar!.height)).toBe(700)
  })

  test("a dialog holds the page where it is and gives it back", async ({ page }) => {
    await page.setViewportSize({ width: 1300, height: 700 })
    await open(page, "")
    await page.locator("html").evaluate((el) => el.scrollTo({ top: 1200, behavior: "instant" }))
    const width = await page.locator("main").evaluate((el) => el.getBoundingClientRect().width)
    await page.getByRole("button", { name: "Open dialog" }).click()
    await expect(page.getByRole("dialog")).toBeVisible()
    await page.mouse.move(650, 600)
    await page.mouse.wheel(0, 800)
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(1200)
    // The scrollbar the lock takes away must not widen the page under the dialog.
    // Under the dialog main is aria-hidden, so it is found by its tag.
    expect(await page.locator("main").evaluate((el) => el.getBoundingClientRect().width)).toBe(width)
    await page.keyboard.press("Escape")
    // Gone from the DOM, not only hidden: the scroll lock lasts until the exit ends.
    await expect(page.locator("[role=dialog]")).toHaveCount(0)
    await page.mouse.wheel(0, 300)
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(1500)
  })

  test("a control in the sticky header takes focus without moving the page", async ({ page }) => {
    await open(page, "")
    await page.locator("html").evaluate((el) => el.scrollTo({ top: 1200, behavior: "instant" }))
    await page.getByRole("button", { name: "Save" }).focus()
    await page.keyboard.press("Tab")
    expect(await page.evaluate(() => scrollY)).toBe(1200)
  })
})

/* The lowest opacity each header part reached over the next half second, by part. */
const headerOpacityDuring = (page: Page, change: () => Promise<void>) =>
  page
    .evaluate(() => {
      const w = window as unknown as { __low: Record<string, number>; __watch: boolean }
      w.__low = {}
      w.__watch = true
      const tick = () => {
        if (!w.__watch) return
        const parts = document.querySelectorAll<HTMLElement>("header[data-part=header] > :not(button)")
        parts.forEach((el, i) => {
          const name = el.querySelector("[data-part=title]") ? "title" : el.querySelector(":scope > [data-part=actions]") ? "actions" : (el.getAttribute("data-part") ?? `part${i}`)
          w.__low[name] = Math.min(w.__low[name] ?? 1, Number(getComputedStyle(el).opacity))
        })
        requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    })
    .then(change)
    .then(() => page.waitForTimeout(500))
    .then(() =>
      page.evaluate(() => {
        const w = window as unknown as { __low: Record<string, number>; __watch: boolean }
        w.__watch = false
        return w.__low
      }),
    )

test("a new path with the same title leaves the header still", async ({ page }) => {
  await open(page, "fade")
  await goTo(page, "/b")
  await expect(page.getByText("Page /b")).toBeVisible()
  await page.waitForTimeout(500)
  const low = await headerOpacityDuring(page, () => goTo(page, "/b/sub"))
  await expect(page.getByText("Page /b/sub")).toBeVisible()
  expect(Object.keys(low).length).toBeGreaterThan(0)
  for (const [part, value] of Object.entries(low)) expect(value, part).toBe(1)
})

test("a new title fades the title only, the actions stay", async ({ page }) => {
  await open(page, "fade")
  await page.waitForTimeout(300)
  const low = await headerOpacityDuring(page, () => goTo(page, "/b"))
  expect(low.title).toBeLessThan(1)
  expect(low.actions).toBe(1)
})

test("under reduced motion a new path does not animate", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await open(page, "fade")
  await goTo(page, "/b")
  await expect(page.getByText("Page /b")).toBeVisible()
  expect(await opacityAnimations(page)).toBe(0)
})

test("the bottom bar offers More only when the drawer holds something the bar does not", async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 700 })
  const bar = page.getByRole("navigation", { name: "Main" })
  // Every page is in the bar: the drawer would repeat it.
  await open(page, "bottom&flat")
  await expect(bar.getByRole("link", { name: "Beta" }).or(bar.getByRole("button", { name: "Beta" }))).toBeVisible()
  await expect(bar.getByRole("button", { name: "More" })).toHaveCount(0)
  // A drawer-only footer (an account block) is worth the way in.
  await open(page, "bottom&flat&footer")
  await expect(bar.getByRole("button", { name: "More" })).toBeVisible()
  // So are sub-pages the bar has no room for.
  await open(page, "bottom")
  await expect(bar.getByRole("button", { name: "More" })).toBeVisible()
})

test.describe("a bare page", () => {
  const setBare = (page: Page, on: boolean) =>
    page.evaluate((value) => {
      ;(window as unknown as { shellFeatures: { bare: { value: boolean } } }).shellFeatures.bare.value = value
    }, on)
  const pageBox = (page: Page) => page.getByRole("main").evaluate((el) => {
    const r = el.getBoundingClientRect()
    return { left: Math.round(r.left), top: Math.round(r.top) }
  })
  const marginAnimations = (page: Page) =>
    page.evaluate(() => document.getAnimations().filter((a) => Object.keys((a.effect as KeyframeEffect).getKeyframes()[0] ?? {}).some((k) => k.startsWith("margin"))).length)

  test("the chrome slides away and back, and the page takes the window", async ({ page }) => {
    await page.setViewportSize({ width: 1300, height: 700 })
    await open(page, "aside")
    const rail = page.locator("[data-lp-app-shell] > [data-part=rail]")
    await expect(rail).toBeVisible()
    expect((await pageBox(page)).left).toBeGreaterThan(100)
    await setBare(page, true)
    await expect.poll(() => marginAnimations(page)).toBeGreaterThanOrEqual(3)
    await expect(rail).toBeHidden()
    await expect(page.locator("header")).toBeHidden()
    await expect(page.getByRole("complementary")).toBeHidden()
    await expect.poll(() => pageBox(page)).toEqual({ left: 0, top: 0 })
    await expect.poll(() => page.locator("[data-test-sticky]").evaluate((el) => getComputedStyle(el).top)).toBe("0px")
    await setBare(page, false)
    await expect(rail).toBeVisible()
    await expect.poll(() => marginAnimations(page)).toBeGreaterThanOrEqual(3)
    await expect(page.locator("header")).toBeVisible()
    await expect.poll(() => marginAnimations(page)).toBe(0)
    expect((await pageBox(page)).top).toBe(64)
  })

  test("on a phone the bottom bar leaves too", async ({ page }) => {
    await page.setViewportSize({ width: 400, height: 700 })
    await open(page, "bottom")
    const bar = page.getByRole("navigation", { name: "Main" })
    await expect(bar).toBeVisible()
    await setBare(page, true)
    await expect(bar).toBeHidden()
    await expect.poll(() => page.locator("[data-test-foot]").evaluate((el) => Math.round(el.getBoundingClientRect().top))).toBe(700)
  })

  test("a page that starts bare shows no chrome and plays nothing", async ({ page }) => {
    await page.setViewportSize({ width: 1300, height: 700 })
    await open(page, "bare&safe")
    await expect(page.locator("[data-lp-app-shell] > [data-part=rail]")).toBeHidden()
    await expect(page.locator("header")).toBeHidden()
    expect(await marginAnimations(page)).toBe(0)
    expect(await pageBox(page)).toEqual({ left: 0, top: 0 })
    await page.locator("html").evaluate((el) => el.style.setProperty("--lp-safe-top", "30px"))
    await expect.poll(() => page.getByRole("main").evaluate((el) => getComputedStyle(el).paddingTop)).toBe("30px")
  })

  test("the hidden chrome takes no focus", async ({ page }) => {
    await page.setViewportSize({ width: 1300, height: 700 })
    await open(page, "")
    await page.getByRole("button", { name: "Save" }).focus()
    await setBare(page, true)
    await expect(page.getByRole("main")).toBeFocused()
    await expect(page.locator("header")).toHaveAttribute("inert", "")
  })
})

test.describe("on an Android phone", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 400, height: 700 } })
  test.skip(({ browserName }) => browserName !== "chromium", "touches are sent through Chromium's DevTools protocol")

  test("pullFrom anywhere opens the drawer from the middle of the page", async ({ page }) => {
    await open(page, "pull")
    const cdp = await page.context().newCDPSession(page)
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", x: number) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y: 400 }] })
    await touch("touchStart", 150)
    for (let x = 160; x <= 380; x += 20) {
      await touch("touchMove", x)
      await page.waitForTimeout(16)
    }
    await touch("touchEnd", 380)
    await expect(page.getByRole("dialog")).toBeVisible()
  })

  test("pullFrom off: neither a pull from the edge nor one across the page opens the drawer", async ({ page }) => {
    await open(page, "pull=off")
    const cdp = await page.context().newCDPSession(page)
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", x: number) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y: 400 }] })
    for (const start of [6, 150]) {
      await touch("touchStart", start)
      for (let x = start + 20; x <= 380; x += 20) {
        await touch("touchMove", x)
        await page.waitForTimeout(16)
      }
      await touch("touchEnd", 380)
      await page.waitForTimeout(400)
      await expect(page.getByRole("dialog")).toHaveCount(0)
    }
    await page.getByRole("button", { name: "Open menu" }).click()
    await expect(page.getByRole("dialog")).toBeVisible()
  })
})

test("the aside is gone below its breakpoint", async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 700 })
  await open(page, "aside")
  await expect(page.getByRole("complementary")).toBeHidden()
})

test("the navigation follows the width through one model", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 700 })
  await open(page, "adaptive")
  const modes = page.getByRole("status", { name: "Modes" })
  await expect(page.getByRole("button", { name: "Open menu" })).toBeHidden()
  await page.setViewportSize({ width: 1100, height: 700 })
  await expect(modes).toHaveText("compact")
  await page.setViewportSize({ width: 600, height: 700 })
  await expect(modes).toHaveText("compact,drawer")
  await expect(page.getByRole("navigation", { name: "In this section" }).getByRole("button", { name: "Two" })).toBeVisible()
  await page.setViewportSize({ width: 1400, height: 700 })
  await expect(modes).toHaveText("compact,drawer,rail")
  await expect(page.getByRole("navigation", { name: "In this section" })).toHaveCount(0)
})

test("options unset leave the region shell's markup as it was", async ({ page }) => {
  await open(page, "plain&region")
  await expect(page.locator("main")).not.toHaveAttribute("data-lp-density", /.*/)
  // A grid area since the shell became a grid (shellLayout.ts): it fills its row, and min-w-0 keeps a wide page from stretching its column.
  await expect(page.locator("main")).toHaveClass("flex min-h-0 min-w-0 flex-col outline-none")
  await expect(page.locator("header").first()).toHaveClass("relative flex h-16 shrink-0 items-center gap-3 border-b border-line bg-surface px-4 md:px-6")
  await expect(page.locator("aside")).toHaveCount(0)
})

test("the document shell keeps main as it was and makes the header sticky", async ({ page }) => {
  await open(page, "plain")
  // A grid area since the shell became a grid (shellLayout.ts): it fills its row, and min-w-0 keeps a wide page from stretching its column.
  await expect(page.locator("main")).toHaveClass("flex min-h-0 min-w-0 flex-col outline-none")
  await expect(page.locator("header").first()).toHaveClass(/\bsticky\b/)
  await expect(page.locator("header").first()).toHaveClass(/\btop-0\b/)
})

test("with a mouse the shell draws its bar even where the browser's float over the page", async ({ page }) => {
  // Headless Chromium's bars float (it hides them), as GTK's overlay bars do on a Linux desktop.
  await open(page, "")
  await expect(page.locator("html")).toHaveClass(/\blp-scrollbar-none\b/)
  await expect(page.locator("[data-lp-page-scrollbar]")).toHaveCount(1)
})

test.describe("on a touch screen", () => {
  test.use({ hasTouch: true, isMobile: true })
  test("the shell draws no bar and keeps the browser's", async ({ page }) => {
    await open(page, "")
    expect(await page.evaluate(() => matchMedia("(pointer: fine)").matches)).toBe(false)
    await expect(page.locator("html")).not.toHaveClass(/\blp-scrollbar-none\b/)
    await expect(page.locator("[data-lp-page-scrollbar]")).toBeHidden()
  })
})

test.describe("the shell's variables for a page's own sticky parts", () => {
  const top = (page: Page, selector: string) => page.locator(selector).first().evaluate((el) => Math.round(el.getBoundingClientRect().top))
  const bottom = (page: Page, selector: string) => page.locator(selector).first().evaluate((el) => Math.round(el.getBoundingClientRect().bottom))
  const scrollDoc = (page: Page, y: number) => page.locator("html").evaluate((el, value) => el.scrollTo({ top: value, behavior: "instant" }), y)

  test("a sticky block stays under the header", async ({ page }) => {
    await page.setViewportSize({ width: 1300, height: 700 })
    await open(page, "")
    await scrollDoc(page, 1200)
    await expect.poll(() => top(page, "[data-test-sticky]")).toBe(await bottom(page, "header"))
  })

  test("it follows the header out when the header collapses", async ({ page }) => {
    await page.setViewportSize({ width: 1300, height: 700 })
    await open(page, "collapse")
    await scrollDoc(page, 1200)
    await expect.poll(() => top(page, "[data-test-sticky]")).toBe(0)
  })

  test("it stays under the row of sub-pages too", async ({ page }) => {
    await page.setViewportSize({ width: 600, height: 700 })
    await open(page, "adaptive")
    const row = page.getByRole("navigation", { name: "In this section" })
    await expect(row).toBeVisible()
    await scrollDoc(page, 1200)
    await expect.poll(() => top(page, "[data-test-sticky]")).toBe(await row.evaluate((el) => Math.round(el.closest("[data-lp-strip]")!.getBoundingClientRect().bottom)))
  })

  test("the foot of the window is kept clear of the bottom bar", async ({ page }) => {
    await page.setViewportSize({ width: 400, height: 700 })
    await open(page, "bottom")
    const bar = page.locator("nav").filter({ has: page.getByRole("button", { name: "More" }) })
    await expect.poll(() => top(page, "[data-test-foot]")).toBe(await bar.evaluate((el) => Math.round(el.getBoundingClientRect().top)))
  })

  test("header desktop: no bar on a phone and the page's top is the window's, the bar from the breakpoint up", async ({ page }) => {
    await page.setViewportSize({ width: 400, height: 700 })
    await open(page, "header=desktop&bottom")
    await expect(page.locator("header")).toBeHidden()
    await scrollDoc(page, 1200)
    await expect.poll(() => top(page, "[data-test-sticky]")).toBe(0)
    await page.setViewportSize({ width: 1300, height: 700 })
    await expect(page.locator("header")).toBeVisible()
    await expect.poll(() => top(page, "[data-test-sticky]")).toBe(64)
  })

  test("header off: no bar at any width, and with safeArea the page keeps clear of the notch", async ({ page }) => {
    await page.setViewportSize({ width: 1300, height: 700 })
    await open(page, "header=off&safe")
    await page.locator("html").evaluate((el) => el.style.setProperty("--lp-safe-top", "30px"))
    await expect(page.locator("header")).toBeHidden()
    await expect.poll(() => page.getByRole("main").evaluate((el) => getComputedStyle(el).paddingTop)).toBe("30px")
    await scrollDoc(page, 1200)
    await expect.poll(() => top(page, "[data-test-sticky]")).toBe(0)
  })

  test("in its own scroll region nothing of the shell lies over the page", async ({ page }) => {
    await open(page, "region")
    const value = await page.locator("[data-test-sticky]").evaluate((el) => getComputedStyle(el).top)
    expect(value).toBe("0px")
    expect(await page.locator("[data-test-foot]").evaluate((el) => getComputedStyle(el).bottom)).toBe("0px")
  })
})

test("on a phone, a count badge overhanging the header's last action neither fades the strip nor gets clipped", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/tests/browser/?scenario=shell-features&bell")
  const strip = page.locator("[data-part=actions]")
  await expect(strip.getByRole("button", { name: /notifications/i })).toBeVisible()
  await page.waitForTimeout(400)
  const m = await strip.evaluate((el) => {
    const box = el.getBoundingClientRect()
    const badges = [...el.querySelectorAll("span")].filter((s) => getComputedStyle(s).position === "absolute" && s.getBoundingClientRect().width > 0 && /\d/.test(s.textContent ?? ""))
    const b = badges[0]!.getBoundingClientRect()
    return { scroll: el.scrollWidth - el.clientWidth, more: el.hasAttribute("data-lp-more-end"), badge: { top: b.top, right: b.right }, box: { top: box.top, right: box.right } }
  })
  expect(m.scroll, "the strip has nothing to scroll").toBeLessThanOrEqual(1)
  expect(m.more, "no fade on the right").toBe(false)
  expect(m.badge.right).toBeLessThanOrEqual(m.box.right + 0.5)
  expect(m.badge.top).toBeGreaterThanOrEqual(m.box.top - 0.5)
})

test("on a desktop, the header's actions carry no fade mask, so a badge's top is not cut", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.goto("/tests/browser/?scenario=shell-features&bell")
  const strip = page.locator("[data-part=actions]")
  await expect(strip.getByRole("button", { name: /notifications/i })).toBeVisible()
  const mask = await strip.evaluate((el) => getComputedStyle(el).maskImage || getComputedStyle(el).webkitMaskImage)
  expect(mask).toBe("none")
})

test("on a narrow bar, header actions that overflow show edge buttons on hover that page along", async ({ page }) => {
  await page.setViewportSize({ width: 600, height: 800 })
  await page.goto("/tests/browser/?scenario=shell-features&many")
  const strip = page.locator("[data-part=actions]")
  await expect(strip.getByRole("button", { name: "Action 1" })).toBeVisible()
  await page.waitForTimeout(500)
  await expect(strip).toHaveAttribute("data-lp-more-end", "")
  const next = page.locator("[data-lp-strip-button=next]")
  await strip.hover()
  await expect(next).toHaveCSS("opacity", "1")
  await next.click()
  await expect.poll(() => strip.evaluate((el) => el.scrollLeft)).toBeGreaterThan(40)
  await expect(page.locator("[data-lp-strip-button=prev]")).toHaveCSS("opacity", "1")
})

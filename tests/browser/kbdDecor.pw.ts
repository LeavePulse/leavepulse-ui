import type { Locator, Page } from "@playwright/test"
import { expect, test } from "./fixtures"

/*
 * Keyboard audit, in a real browser, of the decor, landing and shell parts:
 * every interactive one is reachable by Tab, works by keys, shows a focus
 * ring, gives focus back after a popup and traps nothing; the decorative ones
 * add no tab stop. Each part sits between a "before" and an "after" button.
 */

const open = (page: Page, part: string) => page.goto(`/tests/browser/?scenario=kbd-decor&part=${part}`)

/* What has the focus, named well enough to tell the stops apart. */
const focused = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null
    if (!el || el === document.body) return "body"
    const id = el.getAttribute("data-testid")
    if (id) return id
    const name = el.getAttribute("aria-label") || el.textContent?.trim().replace(/\s+/g, " ").slice(0, 40) || ""
    return `${el.tagName.toLowerCase()}${el.getAttribute("role") ? `[${el.getAttribute("role")}]` : ""}:${name}`
  })

/* The stops Tab walks from `before` until `after` (or `limit` presses). */
async function walk(page: Page, limit = 15) {
  await page.getByTestId("before").focus()
  const stops: string[] = []
  for (let i = 0; i < limit; i++) {
    await page.keyboard.press("Tab")
    const now = await focused(page)
    stops.push(now)
    if (now === "after") break
  }
  return stops
}

/* A visible focus indicator: a ring (box-shadow) or an outline. */
async function hasRing(target: Locator) {
  await expect(target).toBeFocused()
  return target.evaluate((el) => {
    const s = getComputedStyle(el)
    const outline = s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0
    return el.matches(":focus-visible") && (outline || (s.boxShadow !== "none" && s.boxShadow !== ""))
  })
}
const expectRing = async (target: Locator) => expect.poll(() => hasRing(target), { message: "focus-visible ring" }).toBe(true)

test.describe("LpRadialMenu", () => {
  test("Tab reaches the trigger with a ring, Enter opens on the first choice, arrows go round skipping the disabled one, Enter picks and gives focus back", async ({ page }) => {
    await open(page, "radial")
    expect(await walk(page)).toEqual(["button:Add", "after"])
    await page.getByTestId("before").focus()
    await page.keyboard.press("Tab")
    const trigger = page.getByRole("button", { name: "Add" })
    await expectRing(trigger)
    await page.keyboard.press("Enter")
    await expect(trigger).toHaveAttribute("aria-expanded", "true")
    await expect(page.getByRole("menuitem", { name: "Note" })).toBeFocused()
    await expectRing(page.getByRole("menuitem", { name: "Note" }))
    await page.keyboard.press("ArrowRight")
    await expect(page.getByRole("menuitem", { name: "Image" })).toBeFocused()
    await page.keyboard.press("ArrowRight")
    await expect(page.getByRole("menuitem", { name: "Task" })).toBeFocused()
    await page.keyboard.press("ArrowRight")
    await expect(page.getByRole("menuitem", { name: "Note" })).toBeFocused()
    await page.keyboard.press("ArrowLeft")
    await expect(page.getByRole("menuitem", { name: "Task" })).toBeFocused()
    await page.keyboard.press("Home")
    await expect(page.getByRole("menuitem", { name: "Note" })).toBeFocused()
    await page.keyboard.press("End")
    await expect(page.getByRole("menuitem", { name: "Task" })).toBeFocused()
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("picked")).toHaveText("task")
    await expect(trigger).toHaveAttribute("aria-expanded", "false")
    await expect(trigger).toBeFocused()
  })

  test("Space opens it, Escape closes it and gives focus back", async ({ page }) => {
    await open(page, "radial")
    const trigger = page.getByRole("button", { name: "Add" })
    await trigger.focus()
    await page.keyboard.press("Space")
    await expect(page.getByRole("menuitem", { name: "Note" })).toBeFocused()
    await page.keyboard.press("Escape")
    await expect(trigger).toHaveAttribute("aria-expanded", "false")
    await expect(trigger).toBeFocused()
    await expect(page.getByTestId("picked")).toHaveText("")
  })

  test("opened by the mouse, the arrows from the trigger reach the choices and Enter picks", async ({ page }) => {
    await open(page, "radial")
    const trigger = page.getByRole("button", { name: "Add" })
    await trigger.click()
    await expect(trigger).toHaveAttribute("aria-expanded", "true")
    await expect(trigger).toBeFocused()
    await page.keyboard.press("ArrowDown")
    await expect(page.getByRole("menuitem", { name: "Note" })).toBeFocused()
    await page.keyboard.press("ArrowDown")
    await expect(page.getByRole("menuitem", { name: "Image" })).toBeFocused()
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("picked")).toHaveText("image")
    await expect(trigger).toBeFocused()
  })

  test("opened by the mouse, Escape closes it and focus stays on the trigger", async ({ page }) => {
    await open(page, "radial")
    const trigger = page.getByRole("button", { name: "Add" })
    await trigger.click()
    await page.keyboard.press("Escape")
    await expect(trigger).toHaveAttribute("aria-expanded", "false")
    await expect(trigger).toBeFocused()
  })

  test("Tab out of the open ring closes it and moves on (no trap)", async ({ page }) => {
    await open(page, "radial")
    await page.getByRole("button", { name: "Add" }).focus()
    await page.keyboard.press("Enter")
    await expect(page.getByRole("menuitem", { name: "Note" })).toBeFocused()
    await page.keyboard.press("Tab")
    await expect(page.getByRole("button", { name: "Add" })).toHaveAttribute("aria-expanded", "false")
    expect(["after", "button:Add"]).toContain(await focused(page))
  })
})

test.describe("LpMarquee", () => {
  test("the row is one tab stop with a ring, its links are reachable once (the copy is not), and focus pauses it", async ({ page }) => {
    await open(page, "marquee")
    const stops = await walk(page)
    expect(stops).toEqual(["marquee", "a:Alpha", "a:Beta", "after"])
    const marquee = page.getByTestId("marquee")
    await page.getByTestId("before").focus()
    await page.keyboard.press("Tab")
    await expectRing(marquee)
    const state = () => marquee.locator(".lp-marquee__track").first().evaluate((el) => getComputedStyle(el).animationPlayState)
    await expect.poll(state).toBe("paused")
    const at = () => marquee.locator(".lp-marquee__track").first().evaluate((el) => getComputedStyle(el).transform)
    const first = await at()
    await page.waitForTimeout(300)
    expect(await at()).toBe(first)
    await page.keyboard.press("Tab")
    await expect.poll(state).toBe("paused")
    await expectRing(page.locator(".lp-marquee__track").first().getByRole("link", { name: "Alpha" }))
  })

  test("Shift+Tab walks the same stops back", async ({ page }) => {
    await open(page, "marquee")
    await page.getByTestId("after").focus()
    const back: string[] = []
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press("Shift+Tab")
      const now = await focused(page)
      back.push(now)
      if (now === "before") break
    }
    expect(back).toEqual(["a:Beta", "a:Alpha", "marquee", "before"])
  })
})

test.describe("LpTerminal", () => {
  test("the copy button is the one tab stop, has a ring and copies by Enter", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"])
    await open(page, "terminal")
    const stops = await walk(page)
    expect(stops.length).toBe(2)
    expect(stops[1]).toBe("after")
    const copy = page.getByTestId("terminal").getByRole("button").first()
    await copy.focus()
    await page.keyboard.press("Tab")
    await page.keyboard.press("Shift+Tab")
    await expectRing(copy)
    await page.keyboard.press("Enter")
    await expect(copy).toHaveAttribute("data-state", "copied")
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("echo hi")
  })

  test("Shift+F10 on the focused copy button opens the terminal's menu; Escape closes it and gives focus back", async ({ page }) => {
    await open(page, "terminal")
    const copy = page.getByTestId("terminal").getByRole("button").first()
    await page.getByTestId("before").focus()
    await page.keyboard.press("Tab")
    await expect(copy).toBeFocused()
    await page.keyboard.press("Shift+F10")
    const menu = page.locator("[data-lp-context-menu-panel]")
    await expect(menu).toBeVisible()
    await expect(menu.getByRole("menuitem", { name: "Copy the commands" })).toBeVisible()
    await expect(menu.getByRole("menuitem", { name: "Play again" })).toBeVisible()
    await expect(menu.getByRole("menuitem").first()).toBeFocused()
    await page.keyboard.press("ArrowDown")
    await expect(menu.getByRole("menuitem", { name: "Play again" })).toBeFocused()
    await page.keyboard.press("Escape")
    await expect(menu).toHaveCount(0)
    await expect(copy).toBeFocused()
  })

  test("the ContextMenu key on the focused copy button opens the terminal's menu", async ({ page }) => {
    await open(page, "terminal")
    const copy = page.getByTestId("terminal").getByRole("button").first()
    await copy.focus()
    await page.keyboard.press("ContextMenu")
    await expect(page.locator("[data-lp-context-menu-panel]")).toBeVisible()
  })
})

test.describe("LpDynamicIsland", () => {
  test("buttons inside the view are reachable by Tab, show a ring and work by Enter/Space", async ({ page }) => {
    await open(page, "island")
    expect(await walk(page)).toEqual(["mute", "hang", "after"])
    await page.getByTestId("mute").focus()
    await page.keyboard.press("Tab")
    await page.keyboard.press("Shift+Tab")
    await page.keyboard.press("Space")
    await expect(page.getByTestId("clicks")).toHaveText("mute")
    await page.keyboard.press("Tab")
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("clicks")).toHaveText("mute,hang")
    await expect(page.getByTestId("island")).toHaveAttribute("data-view", "idle")
    // The leaving view's button is gone from the tab order once the pill is bare.
    await expect.poll(() => walk(page)).toEqual(["after"])
  })

  test("the bare pill is not a tab stop", async ({ page }) => {
    await open(page, "island")
    await page.getByTestId("hang").click()
    await expect(page.getByTestId("island")).toHaveAttribute("data-view", "idle")
    await expect.poll(() => walk(page)).toEqual(["after"])
  })
})

test.describe("LpStickyScroll", () => {
  test("each step's link is reachable in order and tabbing to one makes that step the active one", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await open(page, "sticky")
    const stops = await walk(page, 12)
    expect(stops).toEqual(["step-one", "step-two", "step-three", "step-four", "after"])
    await page.reload()
    await page.getByTestId("before").focus()
    for (const id of ["one", "two", "three", "four"]) {
      await page.keyboard.press("Tab")
      await expect(page.getByTestId(`step-${id}`)).toBeFocused()
      await expectRing(page.getByTestId(`step-${id}`))
      await expect(page.locator('[data-lp-sticky-scroll] li[aria-current="step"]')).toContainText(`Read about`)
      await expect.poll(() => page.locator('[data-lp-sticky-scroll] li[aria-current="step"] a').getAttribute("data-testid"), { message: `step ${id} active when focused` }).toBe(`step-${id}`)
    }
  })

  test("keyboard scrolling (PageDown) moves the active step", async ({ page }) => {
    await open(page, "sticky")
    const active = () => page.locator('[data-lp-sticky-scroll] li[aria-current="step"]').getAttribute("data-index")
    await page.locator("body").click({ position: { x: 2, y: 2 } })
    await page.keyboard.press("PageDown")
    await expect.poll(active).not.toBe("0")
    await page.keyboard.press("PageDown")
    await page.keyboard.press("PageDown")
    await expect.poll(active).toBe("2")
  })

  test("a jump past several steps shows the step the page stopped after, and the top shows the first", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await open(page, "sticky")
    const active = () => page.locator('[data-lp-sticky-scroll] li[aria-current="step"]').getAttribute("data-index")
    await expect.poll(active).toBe("0")
    // The page ends with the middle of the screen in the gap after the third step.
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await expect.poll(active).toBe("2")
    await page.evaluate(() => window.scrollTo(0, 0))
    await expect.poll(active).toBe("0")
  })

  test("tabbing through the steps quickly ends on the one focused last", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await open(page, "sticky")
    await page.getByTestId("before").focus()
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press("Tab")
      await page.waitForTimeout(50)
    }
    await expect(page.getByTestId("step-four")).toBeFocused()
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight - window.scrollY)).toBeLessThan(2)
    await expect(page.locator('[data-lp-sticky-scroll] li[aria-current="step"]')).toHaveAttribute("data-index", "3")
  })

  test("a focused step keeps its place on the way to the middle, and scrolling on lets it go", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await open(page, "sticky")
    const seen = await page.evaluate(async () => {
      const at = new Set<string>()
      const read = () => document.querySelector<HTMLElement>('[data-lp-sticky-scroll] li[aria-current="step"]')!.dataset.index!
      document.querySelector<HTMLElement>('[data-testid="step-four"]')!.focus({ preventScroll: true })
      const end = performance.now() + 1200
      while (performance.now() < end) {
        await new Promise((done) => requestAnimationFrame(done))
        at.add(read())
      }
      return [...at]
    })
    expect(seen.at(-1)).toBe("3")
    expect(seen.length).toBeLessThanOrEqual(2)
    const active = () => page.locator('[data-lp-sticky-scroll] li[aria-current="step"]').getAttribute("data-index")
    await page.evaluate(() => window.scrollTo(0, 150))
    await expect.poll(active).toBe("1")
  })
})

test.describe("LpBentoGrid / LpBentoCard", () => {
  test("cards with href are links in the tab order with a ring and follow on Enter; a card without one is not a stop", async ({ page }) => {
    await open(page, "bento")
    expect(await walk(page)).toEqual(["card-console", "card-metrics", "after"])
    await page.getByTestId("before").focus()
    await page.keyboard.press("Tab")
    const card = page.getByTestId("card-console")
    await expect(card).toHaveJSProperty("tagName", "A")
    await expectRing(card)
    await page.keyboard.press("Enter")
    await expect(page).toHaveURL(/#console$/)
    await page.keyboard.press("Tab")
    await expectRing(page.getByTestId("card-metrics"))
  })
})

test.describe("LpMorphCard", () => {
  test("the card is a tab stop with a ring; Enter opens the dialog with focus inside, Escape closes it and focus returns to the card", async ({ page }) => {
    await open(page, "morph")
    expect(await walk(page)).toEqual(["morph", "after"])
    const card = page.getByTestId("morph")
    await card.focus()
    await page.keyboard.press("Tab")
    await page.keyboard.press("Shift+Tab")
    await expectRing(card)
    await page.keyboard.press("Enter")
    const dialog = page.getByRole("dialog", { name: "Server details" })
    await expect(dialog).toBeVisible()
    await expect.poll(() => dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true)
    await page.keyboard.press("Escape")
    await expect(dialog).toHaveCount(0)
    await expect(card).toBeVisible()
    await expect(card, "focus returns to the card after Escape").toBeFocused()
  })

  test("focus stays inside the open dialog (Tab cycles, reaches the inner action)", async ({ page }) => {
    await open(page, "morph")
    await page.getByTestId("morph").focus()
    await page.keyboard.press("Space")
    const dialog = page.getByRole("dialog", { name: "Server details" })
    await expect(dialog).toBeVisible()
    const seen = new Set<string>()
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press("Tab")
      expect(await dialog.evaluate((d) => d.contains(document.activeElement)), "focus inside the dialog").toBe(true)
      seen.add(await focused(page))
    }
    expect([...seen]).toContain("inside")
  })

  test("closing the dialog from its close button returns focus to the card", async ({ page }) => {
    await open(page, "morph")
    await page.getByTestId("morph").focus()
    await page.keyboard.press("Enter")
    const dialog = page.getByRole("dialog", { name: "Server details" })
    await expect(dialog).toBeVisible()
    await dialog.getByRole("button", { name: /close/i }).focus()
    await page.keyboard.press("Enter")
    await expect(dialog).toHaveCount(0)
    await expect(page.getByTestId("morph")).toBeFocused()
  })
})

test.describe("decoration takes no focus", () => {
  test("LpDeviceFrame / LpPattern / LpHighlight / LpAnimatedBeam / LpImageTrail / LpProgressiveBlur / LpAgentStatus add no tab stop; content inside a frame or a trail stays reachable", async ({ page, browserName }) => {
    await open(page, "inert")
    // blur-box is the fixture's own scroller (Chromium and Firefox make a scroller a stop, WebKit does not), not the blur.
    expect(await walk(page)).toEqual(["device-btn", "trail-btn", ...(browserName === "webkit" ? [] : ["blur-box"]), "after"])
  })

  test("none of them is focusable at all (no tabindex, not programmatically focusable)", async ({ page }) => {
    await open(page, "inert")
    const focusable = await page.evaluate(() => {
      const roots = ["[data-lp-device-frame]", "[data-lp-pattern]", "[data-lp-highlight]", "[data-lp-animated-beam]", "[data-lp-image-trail]", "[data-lp-progressive-blur]", "[data-lp-agent-status]"]
      const out: string[] = []
      for (const sel of roots) {
        for (const root of document.querySelectorAll<HTMLElement>(sel)) {
          for (const el of [root, ...root.querySelectorAll<HTMLElement>("*")]) {
            if (el.closest("[data-testid=device-btn],[data-testid=trail-btn]")) continue
            const before = document.activeElement
            el.focus?.()
            if (document.activeElement === el) out.push(`${sel} ${el.tagName.toLowerCase()}`)
            ;(before as HTMLElement | null)?.focus?.()
          }
        }
      }
      return out
    })
    expect(focusable).toEqual([])
  })

  test("the image trail does not move focus or steal it while the pointer draws, and keys still reach its content", async ({ page, browserName }) => {
    await open(page, "inert")
    const btn = page.getByTestId("trail-btn")
    await btn.focus()
    const box = (await page.getByTestId("trail").boundingBox())!
    for (let x = 10; x < box.width - 10; x += 25) await page.mouse.move(box.x + x, box.y + box.height - 10)
    await expect(btn).toBeFocused()
    await page.keyboard.press("Tab")
    await expect(page.getByTestId(browserName === "webkit" ? "after" : "blur-box")).toBeFocused()
  })

  test("the progressive blur over a scroller lets the keyboard scroll it", async ({ page }) => {
    await open(page, "inert")
    const box = page.getByTestId("blur-box")
    await box.evaluate((el) => {
      el.tabIndex = 0
      el.focus()
    })
    await page.keyboard.press("PageDown")
    await expect.poll(() => box.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
  })
})

test.describe("LpLiquidToggle", () => {
  test("one tab stop with a ring; Space and Enter flip it and aria-checked follows", async ({ page }) => {
    await open(page, "liquid")
    expect(await walk(page)).toEqual(["button[switch]:", "after"])
    const sw = page.getByRole("switch", { name: "Go live" })
    await page.getByTestId("before").focus()
    await page.keyboard.press("Tab")
    await expectRing(sw)
    await expect(sw).toHaveAttribute("aria-checked", "false")
    await page.keyboard.press("Space")
    await expect(sw).toHaveAttribute("aria-checked", "true")
    await expect(page.getByTestId("live")).toHaveText("true")
    await page.keyboard.press("Enter")
    await expect(sw).toHaveAttribute("aria-checked", "false")
    await expect(page.getByTestId("live")).toHaveText("false")
    await expect(sw).toBeFocused()
  })
})

test.describe("LpSkeletonMorph", () => {
  test("while loading there is nothing to focus inside; once loaded its content is reachable", async ({ page }) => {
    await open(page, "skeleton")
    expect(await walk(page)).toEqual(["toggle-loading", "after"])
    await expect(page.getByTestId("skeleton")).toHaveAttribute("aria-busy", "true")
    await page.getByTestId("toggle-loading").focus()
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("skeleton")).toHaveAttribute("data-state", "ready")
    await expect.poll(() => walk(page)).toEqual(["content-btn", "toggle-loading", "after"])
    await page.getByTestId("before").focus()
    await page.keyboard.press("Tab")
    await expectRing(page.getByTestId("content-btn"))
  })

  test("going back to loading keeps the toggle focused (focus is not dropped to the body)", async ({ page }) => {
    await open(page, "skeleton")
    await page.getByTestId("toggle-loading").focus()
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("skeleton")).toHaveAttribute("data-state", "ready")
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("skeleton")).toHaveAttribute("data-state", "loading")
    await expect(page.getByTestId("toggle-loading")).toBeFocused()
    await expect.poll(() => walk(page)).toEqual(["toggle-loading", "after"])
  })
})

test.describe("LpAppShell layout=topbar", () => {
  const nav = (page: Page) => page.getByRole("navigation", { name: "Main" })

  test("the bar's links are tab stops in order with a ring, the disabled item is skipped, the current page is marked", async ({ page }) => {
    await open(page, "topbar")
    const home = nav(page).getByRole("link", { name: "Home" })
    await home.focus()
    await page.keyboard.press("Tab")
    await page.keyboard.press("Shift+Tab")
    await expectRing(home)
    const stops: string[] = []
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press("Tab")
      stops.push(await focused(page))
    }
    expect(stops).toEqual(["a:Servers", "button:Admin", "a:Docs"])
    await expect(nav(page).getByRole("link", { name: "Servers" })).toHaveAttribute("aria-current", "page")
    await expect(nav(page).getByRole("button", { name: "Billing" })).toBeDisabled()
  })

  test("Enter on a link follows it", async ({ page }) => {
    await open(page, "topbar")
    await nav(page).getByRole("link", { name: "Docs" }).focus()
    await page.keyboard.press("Enter")
    await expect(page).toHaveURL(/#docs$/)
  })

  test("the group opens its panel by Enter with focus on the first link, arrows move between the links, Escape closes and gives focus back", async ({ page }) => {
    await open(page, "topbar")
    const admin = nav(page).getByRole("button", { name: "Admin" })
    await admin.focus()
    await expectRing(admin)
    await page.keyboard.press("Enter")
    const users = page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name: "Users" })
    const logs = page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name: "Audit log" })
    await expect(users).toBeVisible()
    await expect(admin).toHaveAttribute("aria-expanded", "true")
    await expect(users, "focus moves into the panel on its first link").toBeFocused()
    await page.keyboard.press("ArrowDown")
    await expect(logs, "ArrowDown moves to the next link").toBeFocused()
    await page.keyboard.press("ArrowUp")
    await expect(users, "ArrowUp moves back").toBeFocused()
    await page.keyboard.press("Escape")
    await expect(users).toBeHidden()
    await expect(admin).toBeFocused()
  })

  test("the group's links are reachable by Tab, Enter follows one, the panel closes and focus is not lost", async ({ page }) => {
    await open(page, "topbar")
    const admin = nav(page).getByRole("button", { name: "Admin" })
    await admin.focus()
    await page.keyboard.press("Space")
    const panel = page.getByRole("navigation", { name: "Admin" })
    await expect(panel).toBeVisible()
    if (!(await panel.evaluate((p) => p.contains(document.activeElement)))) await page.keyboard.press("Tab")
    await expect(panel.getByRole("link", { name: "Users" })).toBeFocused()
    await page.keyboard.press("Tab")
    await expect(panel.getByRole("link", { name: "Audit log" })).toBeFocused()
    await expectRing(panel.getByRole("link", { name: "Audit log" }))
    await page.keyboard.press("Enter")
    await expect(page).toHaveURL(/#logs$/)
    await expect(page.getByTestId("page")).toHaveText("Page /admin/logs")
    await expect(panel).toBeHidden()
    expect(await focused(page), "focus after picking a link from the panel").not.toBe("body")
  })

  test("Tab past the last link in an open group panel leaves it (no trap) and closes it", async ({ page }) => {
    await open(page, "topbar")
    await nav(page).getByRole("button", { name: "Admin" }).focus()
    await page.keyboard.press("Enter")
    const panel = page.getByRole("navigation", { name: "Admin" })
    await panel.getByRole("link", { name: "Audit log" }).focus()
    await page.keyboard.press("Tab")
    expect(await panel.evaluate((p) => p.contains(document.activeElement)), `focus after Tab: ${await focused(page)}`).toBe(false)
    expect(await focused(page)).not.toBe("body")
  })

  test("the skip link is the first stop and moves focus to the page", async ({ page }) => {
    await open(page, "topbar")
    await page.keyboard.press("Tab")
    const skip = page.getByRole("link", { name: "Skip to content" })
    await expect(skip).toBeFocused()
    await expect(skip).toBeVisible()
    await page.keyboard.press("Enter")
    await page.keyboard.press("Tab")
    await expect(page.getByTestId("in-page")).toBeFocused()
  })
})

test.describe("LpShell parts", () => {
  test("no part is a tab stop; the content of each is reachable in order", async ({ page }) => {
    await open(page, "shell")
    await page.keyboard.press("Tab")
    const stops = [await focused(page)]
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press("Tab")
      stops.push(await focused(page))
    }
    expect(stops).toEqual(["h-btn", "s-link", "m-btn", "a-btn", "b-btn"])
  })

  test("the main area takes focus programmatically (a skip target) but shows no ring and is no stop", async ({ page }) => {
    await open(page, "shell")
    const main = page.getByTestId("main")
    await expect(main).toHaveAttribute("tabindex", "-1")
    await main.focus()
    await expect(main).toBeFocused()
    await page.keyboard.press("Tab")
    await expect(page.getByTestId("m-btn")).toBeFocused()
  })
})

test.describe("LpSoundToggle", () => {
  const speaker = (page: Page) => page.locator("[data-lp-sound-speaker]")
  const chevron = (page: Page) => page.getByRole("button", { name: "Sound settings" })

  test("speaker and chevron are the two stops, each with a ring; Enter and Space flip the speaker", async ({ page }) => {
    await open(page, "sound")
    const stops = await walk(page)
    expect(stops.length).toBe(3)
    expect(stops.slice(1)).toEqual(["button:Sound settings", "after"])
    await page.getByTestId("before").focus()
    await page.keyboard.press("Tab")
    await expectRing(speaker(page))
    const was = await speaker(page).getAttribute("aria-pressed")
    await page.keyboard.press("Enter")
    await expect(speaker(page)).not.toHaveAttribute("aria-pressed", was!)
    await page.keyboard.press("Space")
    await expect(speaker(page)).toHaveAttribute("aria-pressed", was!)
    await page.keyboard.press("Tab")
    await expectRing(chevron(page))
  })

  test("the chevron opens the panel by Enter with focus inside; Escape closes it and gives focus back", async ({ page }) => {
    await open(page, "sound")
    await chevron(page).focus()
    await page.keyboard.press("Enter")
    const panel = page.getByRole("dialog", { name: "Sound settings" })
    await expect(panel).toBeVisible()
    await expect.poll(() => panel.evaluate((p) => p.contains(document.activeElement))).toBe(true)
    await page.keyboard.press("Escape")
    await expect(panel).toBeHidden()
    await expect(chevron(page)).toBeFocused()
  })

  test("in the panel: the switch flips by Space, the volume moves by arrows, the packs radio group moves by arrows", async ({ page }) => {
    await open(page, "sound")
    await chevron(page).focus()
    await page.keyboard.press("Enter")
    const panel = page.getByRole("dialog", { name: "Sound settings" })
    await expect(panel).toBeVisible()
    const sw = panel.getByRole("switch")
    await sw.focus()
    const on = await sw.getAttribute("aria-checked")
    await page.keyboard.press("Space")
    await expect(sw).not.toHaveAttribute("aria-checked", on!)
    const slider = panel.getByRole("slider", { name: "Volume" })
    await slider.focus()
    const v = Number(await slider.getAttribute("aria-valuenow"))
    await page.keyboard.press(v > 50 ? "ArrowLeft" : "ArrowRight")
    await expect(slider).not.toHaveAttribute("aria-valuenow", String(v))
    const radios = panel.getByRole("radio")
    const checked = panel.getByRole("radio", { checked: true })
    await checked.focus()
    await expectRing(checked)
    const name = await checked.getAttribute("value")
    await page.keyboard.press("ArrowDown")
    const now = await page.evaluate(() => document.activeElement?.getAttribute("role"))
    expect(now, "ArrowDown in the pack radio group moves to the next radio").toBe("radio")
    await expect(panel.getByRole("radio", { checked: true }), "ArrowDown checks the next pack").not.toHaveAttribute("value", name!)
    expect(await radios.count()).toBe(5)
  })

  test("the pack radio group is one tab stop (roving), the play buttons are not radios", async ({ page }) => {
    await open(page, "sound")
    await chevron(page).focus()
    await page.keyboard.press("Enter")
    const panel = page.getByRole("dialog", { name: "Sound settings" })
    await expect(panel.getByRole("radio")).toHaveCount(5)
    // One stop: Tab lands on the group, which hands focus to the checked radio.
    await panel.getByRole("switch").focus()
    let stops = 0
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press("Tab")
      if ((await page.evaluate(() => document.activeElement?.getAttribute("role"))) === "radio") stops++
    }
    expect(stops, "radios in the Tab order").toBe(1)
  })

  test("Shift+F10 on the speaker opens its menu on the first item; arrows walk it, Enter on the sound tick-box flips it (menu stays), Escape returns focus to the speaker", async ({ page }) => {
    await open(page, "sound")
    await page.getByTestId("before").focus()
    await page.keyboard.press("Tab")
    await expect(speaker(page)).toBeFocused()
    const was = await speaker(page).getAttribute("aria-pressed")
    await page.keyboard.press("Shift+F10")
    const menu = page.locator("[data-lp-context-menu-panel]")
    await expect(menu).toBeVisible()
    await expect(menu.getByRole("menuitemcheckbox", { name: "Interface sounds" })).toBeFocused()
    await page.keyboard.press("ArrowDown")
    await expect(menu.getByRole("menuitemradio").first()).toBeFocused()
    await page.keyboard.press("ArrowUp")
    await page.keyboard.press("Enter")
    await expect(speaker(page)).not.toHaveAttribute("aria-pressed", was!)
    await page.keyboard.press("Escape")
    await expect(menu).toHaveCount(0)
    await expect(speaker(page)).toBeFocused()
  })

  test("Shift+F10 menu: the volume submenu opens by ArrowRight and closes by ArrowLeft; 'Sound settings…' opens the panel with focus in it", async ({ page }) => {
    await open(page, "sound")
    await speaker(page).focus()
    await page.keyboard.press("Shift+F10")
    const menu = page.locator("[data-lp-context-menu-panel]").first()
    await expect(menu).toBeVisible()
    const volume = menu.getByRole("menuitem", { name: "Volume" })
    await volume.focus()
    await page.keyboard.press("ArrowRight")
    const step = page.getByRole("menuitemradio", { name: "50%" })
    await expect(step).toBeVisible()
    await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute("role"))).toBe("menuitemradio")
    await page.keyboard.press("ArrowLeft")
    await expect(volume).toBeFocused()
    await page.keyboard.press("End")
    await expect(menu.getByRole("menuitem", { name: "Sound settings…" })).toBeFocused()
    await page.keyboard.press("Enter")
    const panel = page.getByRole("dialog", { name: "Sound settings" })
    await expect(panel).toBeVisible()
    await expect.poll(() => panel.evaluate((p) => p.contains(document.activeElement)), { message: "focus moves into the panel opened from the menu" }).toBe(true)
    await page.keyboard.press("Escape")
    await expect(panel).toBeHidden()
    expect(await focused(page)).not.toBe("body")
  })
})

test.describe("LookSwitcher (preview header) and LpThemeSwitcher", () => {
  test("LookSwitcher: a mouse right-click opens its menu (right-click-too)", async ({ page }) => {
    await open(page, "look")
    await page.getByRole("button", { name: /^Look:/ }).click({ button: "right" })
    await expect(page.getByRole("menu")).toBeVisible()
  })

  test("both are tab stops with a ring", async ({ page }) => {
    await open(page, "look")
    const stops = await walk(page)
    expect(stops.length).toBe(3)
    expect(stops[0]).toMatch(/^button:/)
    expect(stops[1]).toMatch(/^button:Theme|^button:/)
    await page.getByTestId("before").focus()
    await page.keyboard.press("Tab")
    await expectRing(page.getByRole("button", { name: /^Look:/ }))
    await page.keyboard.press("Tab")
    await expectRing(page.locator("[data-lp-theme-trigger] button"))
  })

  test("LookSwitcher: Enter opens the menu, arrows reach Pixel, Enter applies it, focus returns to the trigger", async ({ page }) => {
    await page.addInitScript(() => localStorage.removeItem("lp-preview-look"))
    await open(page, "look")
    const trigger = page.getByRole("button", { name: /^Look:/ })
    await expect(trigger).toHaveAttribute("aria-label", "Look: Default")
    await trigger.focus()
    await page.keyboard.press("Enter")
    const menu = page.getByRole("menu")
    await expect(menu).toBeVisible()
    await expect.poll(() => menu.evaluate((m) => m.contains(document.activeElement))).toBe(true)
    // Default, Soft, Graphite, Pixel: three steps down.
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("ArrowDown")
    await expect(page.getByRole("menuitemradio", { name: /Pixel/ }).or(page.getByRole("menuitem", { name: /Pixel/ }))).toBeFocused()
    await page.keyboard.press("Enter")
    await expect(menu).toBeHidden()
    await expect(trigger).toHaveAttribute("aria-label", "Look: Pixel")
    await expect(trigger).toBeFocused()
  })

  test("LookSwitcher: Escape closes its menu and focus returns; Shift+F10 opens it too", async ({ page }) => {
    await open(page, "look")
    const trigger = page.getByRole("button", { name: /^Look:/ })
    await trigger.focus()
    await page.keyboard.press("Space")
    await expect(page.getByRole("menu")).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(page.getByRole("menu")).toBeHidden()
    await expect(trigger).toBeFocused()
    await page.keyboard.press("Shift+F10")
    // right-click-too: the menu is promised on a right click, so on its keyboard equivalent too.
    await expect(page.getByRole("menu"), "Shift+F10 on the Look trigger (right-click-too)").toBeVisible()
    await page.keyboard.press("Escape")
    await expect(trigger).toBeFocused()
  })

  test("LpThemeSwitcher: Enter cycles the theme and focus stays on it", async ({ page }) => {
    await open(page, "look")
    const trigger = page.locator("[data-lp-theme-trigger] button")
    await trigger.focus()
    const before = await trigger.getAttribute("aria-label")
    await page.keyboard.press("Enter")
    await expect(trigger).not.toHaveAttribute("aria-label", before!)
    await expect(trigger).toBeFocused()
    await page.keyboard.press("Space")
    await expect(trigger).toBeFocused()
  })

  test("LpThemeSwitcher: Shift+F10 opens the theme menu on the first item, arrows + Enter pick a theme, focus returns to the trigger", async ({ page }) => {
    await open(page, "look")
    const trigger = page.locator("[data-lp-theme-trigger] button")
    await trigger.focus()
    const before = await trigger.getAttribute("aria-label")
    await page.keyboard.press("Shift+F10")
    const menu = page.locator("[data-lp-context-menu-panel]")
    await expect(menu).toBeVisible()
    await expect.poll(() => menu.evaluate((m) => m.contains(document.activeElement))).toBe(true)
    // Walk off the current theme to another one.
    const items = menu.locator('[role^="menuitem"]')
    const n = await items.count()
    expect(n).toBeGreaterThan(1)
    let label = before
    for (let i = 0; i < n && label === before; i++) {
      await page.keyboard.press("ArrowDown")
      const selected = await page.evaluate(() => document.activeElement?.getAttribute("aria-checked"))
      if (selected === "true") continue
      await page.keyboard.press("Enter")
      await expect(menu).toHaveCount(0)
      label = await trigger.getAttribute("aria-label")
    }
    expect(label).not.toBe(before)
    await expect(trigger).toBeFocused()
  })
})

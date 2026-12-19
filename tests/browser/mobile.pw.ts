import { expect, settledBox, test } from "./fixtures"

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

const ENTRY = "input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]):not([type=hidden]), textarea, [contenteditable=true]"

async function smallEntries(scope: import("@playwright/test").Locator) {
  return scope.evaluate((root, selector) => [...root.querySelectorAll<HTMLElement>(selector)]
    .filter((el) => el.getClientRects().length && parseFloat(getComputedStyle(el).fontSize) < 16)
    .map((el) => `${el.getAttribute("aria-label") ?? el.closest("[aria-label]")?.getAttribute("aria-label") ?? el.tagName} ${getComputedStyle(el).fontSize}`), ENTRY)
}

test("text entries are at least 16px on a phone so iOS does not zoom on focus", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=mobile")
  const entries = page.getByRole("region", { name: "Entries" })
  await page.getByRole("button", { name: /Edit Name/ }).click()
  expect(await smallEntries(entries)).toEqual([])
  await page.getByRole("button", { name: "Searchable, Alpha" }).click()
  const listbox = page.getByRole("listbox")
  await expect(listbox).toBeVisible()
  expect(await smallEntries(page.locator("[data-reka-popper-content-wrapper]"))).toEqual([])
})

test("an editable code block keeps its highlighted text under the caret at 16px", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=mobile")
  const editor = page.locator("textarea.lp-entry").last()
  const sizes = await editor.evaluate((el) => [getComputedStyle(el).fontSize, getComputedStyle(el.nextElementSibling!).fontSize])
  expect(sizes).toEqual(["16px", "16px"])
})

// Opening animations and transitions finished: a panel sliding or rising into
// place passes through the right spot on its way, or has not left yet.
// Only what moves the target counts (its own and its ancestors' animations), not
// a toast's countdown bar inside it.
async function settled(target: import("@playwright/test").Locator) {
  await target.evaluate((el) => new Promise<void>((done) => {
    const moving = () => document.getAnimations().some((a) => {
      const node = (a.effect as KeyframeEffect | null)?.target
      return a.playState === "running" && !!node && node.contains(el)
    })
    const check = () => (moving() ? requestAnimationFrame(check) : done())
    check()
  }))
}

async function insideWindow(page: import("@playwright/test").Page, panel: import("@playwright/test").Locator) {
  await expect(panel).toBeVisible()
  await settled(panel)
  const box = await settledBox(panel)
  const size = page.viewportSize()!
  expect([box.x >= 0, box.y >= 0, box.x + box.width <= size.width + 0.5, box.y + box.height <= size.height + 0.5]).toEqual([true, true, true, true])
}

test.describe("narrow phone", () => {
  test.use({ viewport: { width: 360, height: 740 } })
  test("a wide popover and a long menu label stay inside the screen", async ({ page }) => {
    await page.goto("/tests/browser/?scenario=mobile")
    await page.getByRole("button", { name: "Open popover" }).click()
    await insideWindow(page, page.getByRole("dialog", { name: "Wide popover" }))
    await page.mouse.click(5, 5)
    await page.getByRole("button", { name: "Open menu" }).click()
    await insideWindow(page, page.getByRole("menu"))
  })
})

test.describe("landscape phone", () => {
  test.use({ viewport: { width: 844, height: 390 } })
  test("a date picker and a colour picker that cannot fit scroll inside the screen instead of hanging off it", async ({ page }) => {
    await page.goto("/tests/browser/?scenario=mobile")
    await page.getByRole("button", { name: "Date" }).first().click()
    const panel = page.getByRole("dialog")
    await insideWindow(page, panel)
    const scroller = panel.locator("[data-reka-scroll-area-viewport]").first()
    expect(await scroller.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)
    await page.keyboard.press("Escape")
    await expect(panel).toHaveCount(0)
    await page.getByRole("button", { name: /Colour/ }).first().click()
    await insideWindow(page, page.getByRole("dialog"))
  })
})

test.describe("landscape phone list", () => {
  test.use({ viewport: { width: 844, height: 390 } })
  test("a long select list fits under its field and scrolls to the last option", async ({ page }) => {
    await page.goto("/tests/browser/?scenario=mobile")
    const trigger = page.getByRole("button", { name: "Many, Option 1" })
    await trigger.evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 120))
    await trigger.click()
    const panel = page.locator("[data-reka-popper-content-wrapper] > *")
    await insideWindow(page, panel)
    const last = page.getByRole("option", { name: "Option 30" })
    await last.scrollIntoViewIfNeeded()
    const box = (await last.boundingBox())!
    const panelBox = (await panel.boundingBox())!
    expect(box.y + box.height).toBeLessThanOrEqual(panelBox.y + panelBox.height + 0.5)
  })
})

type Insets = { top: number; right: number; bottom: number; left: number }

async function notchedPage(page: import("@playwright/test").Page, insets: Insets) {
  await page.goto("/tests/browser/?scenario=mobile")
  // A page drawing under the notch says so with viewport-fit=cover; only then
  // does env(safe-area-inset-*) report anything.
  await page.evaluate(() => document.querySelector("meta[name=viewport]")!.setAttribute("content", "width=device-width, initial-scale=1, viewport-fit=cover"))
  const cdp = await page.context().newCDPSession(page)
  await cdp.send("Emulation.setSafeAreaInsetsOverride" as never, { insets } as never)
}

async function clearOfInsets(page: import("@playwright/test").Page, target: import("@playwright/test").Locator, insets: Insets) {
  await expect(target).toBeVisible()
  const size = page.viewportSize()!
  await settled(target)
  const box = await settledBox(target)
  expect([box.y >= insets.top, box.x >= insets.left, box.x + box.width <= size.width - insets.right + 0.5, box.y + box.height <= size.height - insets.bottom + 0.5]).toEqual([true, true, true, true])
}

test.describe("notched phone", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "safe-area insets are emulated through Chromium's DevTools protocol")
  const portrait = { top: 47, right: 0, bottom: 34, left: 0 }
  const landscape = { top: 0, right: 47, bottom: 21, left: 47 }

  test("drawer, modal, lightbox and toasts keep their controls clear of the notch and home indicator", async ({ page }) => {
    await notchedPage(page, portrait)
    await page.getByRole("button", { name: "Open drawer" }).click()
    await clearOfInsets(page, page.getByRole("dialog").getByRole("button", { name: "Close" }), portrait)
    await page.keyboard.press("Escape")
    await expect(page.getByRole("dialog")).toHaveCount(0)

    await page.getByRole("button", { name: "Open modal" }).click()
    await clearOfInsets(page, page.getByRole("dialog"), portrait)
    await page.getByRole("button", { name: "Done" }).click()
    await expect(page.getByRole("dialog")).toHaveCount(0)

    await page.getByRole("button", { name: "Open lightbox" }).click()
    for (const button of await page.getByRole("dialog").getByRole("button").all()) await clearOfInsets(page, button, portrait)
    await page.keyboard.press("Escape")
    await expect(page.getByRole("dialog")).toHaveCount(0)

    await page.getByRole("button", { name: "Toast", exact: true }).click()
    await clearOfInsets(page, page.locator("[data-lp-toasts] li").first(), portrait)
  })

  test("an embedding host's insets (Discord's mobile Activity overlay) keep a drawer and toasts clear without env()", async ({ page }) => {
    await page.goto("/tests/browser/?scenario=mobile")
    const discord = { top: 96, right: 0, bottom: 30, left: 0 }
    await page.evaluate(({ top, bottom }) => {
      document.documentElement.style.setProperty("--discord-safe-area-inset-top", `${top}px`)
      document.documentElement.style.setProperty("--discord-safe-area-inset-bottom", `${bottom}px`)
    }, discord)
    await page.getByRole("button", { name: "Open drawer" }).click()
    await clearOfInsets(page, page.getByRole("dialog").getByRole("button", { name: "Close" }), discord)
    await page.keyboard.press("Escape")
    await expect(page.getByRole("dialog")).toHaveCount(0)
    await page.getByRole("button", { name: "Toast", exact: true }).click()
    await clearOfInsets(page, page.locator("[data-lp-toasts] li").first(), discord)
  })

  test.describe("landscape", () => {
    test.use({ viewport: { width: 844, height: 390 } })
    test("a bottom sheet and a lightbox stay clear of the side notch", async ({ page }) => {
      await notchedPage(page, landscape)
      await page.getByRole("button", { name: "Open sheet" }).click()
      await clearOfInsets(page, page.getByRole("dialog").getByRole("button", { name: "Close" }), landscape)
      await clearOfInsets(page, page.getByLabel("Sheet field"), landscape)
      await page.keyboard.press("Escape")
      await expect(page.getByRole("dialog")).toHaveCount(0)
      await page.getByRole("button", { name: "Open lightbox" }).click()
      for (const button of await page.getByRole("dialog").getByRole("button").all()) await clearOfInsets(page, button, landscape)
    })
  })
})

// A finger resting on the screen: Chromium turns these into touch pointer
// events, which Playwright's tap cannot hold.
async function hold(page: import("@playwright/test").Page, target: import("@playwright/test").Locator, ms = 700) {
  await target.scrollIntoViewIfNeeded()
  const box = (await target.boundingBox())!
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  const cdp = await page.context().newCDPSession(page)
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] })
  await page.waitForTimeout(ms)
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
  await cdp.detach()
}

test.describe("touch hold", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "touches are sent through Chromium's DevTools protocol")

  test("a press-and-hold shows a tooltip without pressing the button, and the next touch hides it", async ({ page }) => {
    await page.goto("/tests/browser/?scenario=mobile")
    const button = page.getByRole("button", { name: "Has tooltip" })
    // reka's visible tip carries no role (a hidden copy does), so it is found by its panel.
    const tip = page.locator("[data-reka-popper-content-wrapper]", { hasText: "Tooltip text" })
    await hold(page, button)
    await expect(tip).toBeVisible()
    // Still there after the finger has gone, and the press did not press the button.
    await page.waitForTimeout(400)
    await expect(tip).toBeVisible()
    await expect(page.getByLabel("Tip clicks")).toHaveText("0")
    await page.touchscreen.tap(5, 5)
    await expect(tip).toHaveCount(0)
    await button.tap()
    await expect(page.getByLabel("Tip clicks")).toHaveText("1")
  })

  test("a press-and-hold still opens a hover card", async ({ page }) => {
    await page.goto("/tests/browser/?scenario=mobile")
    await hold(page, page.getByRole("link", { name: "Hover card" }))
    await expect(page.getByText("Card body")).toBeVisible()
  })
})

test("a column filter shows its Only buttons on a touch screen, where there is no hover to reveal them", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=table&part=layouts")
  await page.getByRole("button", { name: "Filter Site" }).click()
  const only = page.getByRole("button", { name: "Only" }).first()
  await expect(only).toBeVisible()
  await expect.poll(() => only.evaluate((el) => getComputedStyle(el).opacity)).toBe("1")
})

test.describe("fingertip targets", () => {
  // What a thumb landing 19px from a control's centre (inside a 40px square)
  // actually presses.
  async function reach(control: import("@playwright/test").Locator) {
    return control.evaluate((el) => {
      el.scrollIntoView({ block: "center" })
      const box = el.getBoundingClientRect()
      const cx = box.left + box.width / 2
      const cy = box.top + box.height / 2
      return [[0, -19], [0, 19], [-19, 0], [19, 0]].map(([dx, dy]) => {
        const hit = document.elementFromPoint(cx + dx, cy + dy)
        return !!hit && (el === hit || el.contains(hit)) ? true : `${dx},${dy}:${hit?.tagName}.${hit?.className}`.slice(0, 120)
      })
    })
  }

  test("small controls answer a thumb within 40px of their centre without growing", async ({ page }) => {
    await page.goto("/tests/browser/?scenario=mobile")
    const targets = page.getByRole("region", { name: "Targets" })
    const controls = [
      targets.getByRole("checkbox", { name: "Tick" }),
      targets.getByRole("switch", { name: "Toggle" }),
      targets.getByRole("radio", { name: "Second" }),
      targets.getByRole("button", { name: "Tiny" }),
      page.getByRole("button", { name: "Remove alpha" }),
    ]
    for (const control of controls) {
      const size = async () => control.evaluate((el) => [(el as HTMLElement).offsetWidth, (el as HTMLElement).offsetHeight])
      const before = await size()
      expect(await reach(control), await control.evaluate((el) => el.outerHTML.slice(0, 80))).toEqual([true, true, true, true])
      expect(await size()).toEqual(before)
    }
    // A segment answers above and below; beside it is its neighbour.
    const segment = targets.getByRole("button", { name: "One" })
    expect((await reach(segment)).slice(0, 2)).toEqual([true, true])
  })

  test("a column's filter funnel answers a thumb around it and leaves the sort button beside it its own", async ({ page }) => {
    await page.goto("/tests/browser/?scenario=table&part=shrink")
    const funnel = page.locator("th [data-lp-filter=site]")
    await expect(funnel).toBeVisible()
    const hits = await funnel.evaluate((el) => {
      el.scrollIntoView({ block: "center" })
      const box = el.getBoundingClientRect()
      const cx = box.left + box.width / 2
      const cy = box.top + box.height / 2
      const sort = el.closest("th")!.querySelector("button")!
      const sortBox = sort.getBoundingClientRect()
      const at = (x: number, y: number) => {
        const hit = document.elementFromPoint(x, y)
        return hit === el || el.contains(hit) ? "funnel" : hit === sort || sort.contains(hit) ? "sort" : "other"
      }
      return {
        size: [box.width, box.height],
        around: [at(cx, cy - 18), at(cx, cy + 18), at(cx + 16, cy), at(cx - 14, cy)],
        sort: [at(sortBox.right - 2, sortBox.top + sortBox.height / 2), at(sortBox.left + sortBox.width / 2, sortBox.top + sortBox.height / 2)],
      }
    })
    expect(hits.size).toEqual([20, 20])
    expect(hits.around).toEqual(["funnel", "funnel", "funnel", "funnel"])
    expect(hits.sort).toEqual(["sort", "sort"])
  })

  test("a slider takes a tap that lands just above its thin track", async ({ page }) => {
    await page.goto("/tests/browser/?scenario=mobile")
    const root = page.locator("[data-test-slider] [data-orientation]").first()
    await root.evaluate((el) => el.scrollIntoView({ block: "center" }))
    const box = (await root.boundingBox())!
    await page.touchscreen.tap(box.x + box.width * 0.9, box.y + box.height / 2 - 17)
    await expect(page.getByLabel("Level value")).not.toHaveText("0")
  })

  test("menu rows are a thumb tall on a touch screen", async ({ page }) => {
    await page.goto("/tests/browser/?scenario=mobile")
    await page.getByRole("button", { name: "Open menu" }).click()
    const row = page.getByRole("menuitem", { name: "Rename" })
    await expect(row).toBeVisible()
    expect(await row.evaluate((el) => (el as HTMLElement).offsetHeight)).toBeGreaterThanOrEqual(40)
  })
})

// Fingers moved in steps, as the screen reports them.
async function gesture(page: import("@playwright/test").Page, from: { x: number; y: number }[], to: { x: number; y: number }[], steps = 8) {
  const cdp = await page.context().newCDPSession(page)
  const at = (t: number) => from.map((p, i) => ({ x: p.x + (to[i].x - p.x) * t, y: p.y + (to[i].y - p.y) * t, id: i }))
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(0) })
  for (let s = 1; s <= steps; s++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(s / steps) })
    await page.waitForTimeout(16)
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
  await cdp.detach()
}

test.describe("touch gestures", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "touches are sent through Chromium's DevTools protocol")

  test("the lightbox zooms with two fingers and pages with a swipe", async ({ page }) => {
    await page.goto("/tests/browser/?scenario=mobile")
    await page.getByRole("button", { name: "Open lightbox" }).click()
    const dialog = page.getByRole("dialog")
    await expect(dialog.getByText("1 / 2")).toBeVisible()
    await gesture(page, [{ x: 300, y: 420 }], [{ x: 80, y: 425 }])
    await expect(dialog.getByText("2 / 2")).toBeVisible()
    await gesture(page, [{ x: 80, y: 420 }], [{ x: 300, y: 425 }])
    await expect(dialog.getByText("1 / 2")).toBeVisible()
    await settled(dialog.getByRole("img").first())
    // Fingers parting sideways zoom in; they do not also turn the page.
    await gesture(page, [{ x: 175, y: 420 }, { x: 215, y: 420 }], [{ x: 95, y: 420 }, { x: 295, y: 420 }])
    await expect(dialog.getByText(/^\s*\d+%\s*$/)).toBeVisible()
    await expect(dialog.getByText("1 / 2")).toBeVisible()
  })
})

test.describe("bottom sheet swipes", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "touches are sent through Chromium's DevTools protocol")
  const state = (page: import("@playwright/test").Page) => page.getByTestId("plain-sheet")
  async function openSheet(page: import("@playwright/test").Page) {
    await page.goto("/tests/browser/?scenario=mobile")
    await page.getByRole("button", { name: "Open plain sheet" }).click()
    const sheet = page.getByRole("dialog", { name: "Plain sheet" })
    await expect(sheet).toBeVisible()
    await page.waitForTimeout(600)
    return (await sheet.boundingBox())!
  }

  test("the sheet shows its handle", async ({ page }) => {
    await openSheet(page)
    await expect(page.getByRole("dialog", { name: "Plain sheet" }).locator("[data-part=handle]")).toBeVisible()
  })

  test("a slow drag of about 30% from the header closes it, a short one springs back", async ({ page }) => {
    const box = await openSheet(page)
    const x = box.x + box.width / 2
    const y = box.y + 30
    await gesture(page, [{ x, y }], [{ x, y: y + box.height * 0.1 }], 30)
    await page.waitForTimeout(600)
    await expect(state(page)).toHaveText("open")
    await gesture(page, [{ x, y }], [{ x, y: y + box.height * 0.32 }], 40)
    await expect(state(page)).toHaveText("closed")
  })

  async function bodyDrag(page: import("@playwright/test").Page, share: number, end: "touchEnd" | "touchCancel" | "lost") {
    const box = await openSheet(page)
    if (end === "lost") {
      await page.getByText("Your device is paired.").evaluate((el) => el.addEventListener("pointerup", (e) => e.stopPropagation()))
    }
    const text = (await page.getByText("Your device is paired.").boundingBox())!
    const x = text.x + 20
    const y = text.y + text.height / 2
    const cdp = await page.context().newCDPSession(page)
    const touch = (type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel", at?: number) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: at === undefined ? [] : [{ x, y: at, id: 0 }] })
    await touch("touchStart", y)
    for (let s = 1; s <= 12; s++) {
      await touch("touchMove", y + (box.height * share * s) / 12)
      await page.waitForTimeout(50)
    }
    await page.waitForTimeout(150)
    await touch(end === "lost" ? "touchEnd" : end)
    await cdp.detach()
  }

  for (const end of ["touchEnd", "touchCancel", "lost"] as const) {
    test(`a slow drag on the body past the threshold closes it (${end === "lost" ? "vaul misses the release" : end})`, async ({ page }) => {
      await bodyDrag(page, 0.35, end)
      await expect(state(page)).toHaveText("closed")
    })

    test(`a slow drag on the body short of the threshold returns it fully open (${end === "lost" ? "vaul misses the release" : end})`, async ({ page }) => {
      await bodyDrag(page, 0.15, end)
      const sheet = page.getByRole("dialog", { name: "Plain sheet" })
      await expect.poll(() => sheet.evaluate((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).m42)).toBe(0)
      await expect(state(page)).toHaveText("open")
    })
  }

  test("a drag that rests and then flicks closes it short of the threshold", async ({ page }) => {
    const box = await openSheet(page)
    const x = box.x + box.width / 2
    const y = box.y + 30
    const rested = y + box.height * 0.04
    const cdp = await page.context().newCDPSession(page)
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", at?: number) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: at === undefined ? [] : [{ x, y: at, id: 0 }] })
    await touch("touchStart", y)
    for (let s = 1; s <= 4; s++) {
      await touch("touchMove", y + ((rested - y) * s) / 4)
      await page.waitForTimeout(40)
    }
    await page.waitForTimeout(400)
    for (const step of [0.09, 0.18]) await touch("touchMove", rested + box.height * step)
    await touch("touchEnd")
    await cdp.detach()
    await expect(state(page)).toHaveText("closed")
  })
})

test.describe("side drawer swipes", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "touches are sent through Chromium's DevTools protocol")
  const state = (page: import("@playwright/test").Page) => page.getByTestId("edge-state")
  const panel = (page: import("@playwright/test").Page) => page.getByRole("dialog", { name: "Edge drawer" })
  // A height where a finger near the left edge lands on the page, not on a field.
  const quiet = (page: import("@playwright/test").Page, xs = [40, 150]) =>
    page.evaluate((xs) => {
      for (let y = 120; y < innerHeight - 60; y += 10) {
        const hit = xs.flatMap((x) => [-24, 0, 24].map((dy) => document.elementFromPoint(x, y + dy)))
        if (hit.every((el) => el && !el.closest("input, textarea, select, button, a, [contenteditable], [role=slider], [role=application]"))) return y
      }
      return 400
    }, xs)

  test("a pull from near the edge follows the finger and opens past the threshold", async ({ page }) => {
    await page.goto("/tests/browser/?scenario=mobile")
    const y = await quiet(page)
    await gesture(page, [{ x: 40, y }], [{ x: 300, y: y + 5 }])
    await expect(state(page)).toHaveText("open")
    await expect(panel(page)).toBeVisible()
  })

  test("the edge zone starts past the system's gesture strip", async ({ page }) => {
    await page.goto("/tests/browser/?scenario=mobile")
    await page.locator("html").evaluate((el) => el.style.setProperty("--lp-gesture-inset-left", "40px"))
    const y = await quiet(page, [20, 60, 150])
    await gesture(page, [{ x: 20, y }], [{ x: 300, y: y + 5 }])
    await page.waitForTimeout(300)
    await expect(state(page)).toHaveText("closed")
    await gesture(page, [{ x: 60, y }], [{ x: 330, y: y + 5 }])
    await expect(state(page)).toHaveText("open")
  })

  test("from anywhere a sideways pan in the middle of the page opens it, a scroll and a scrolling row do not", async ({ page }) => {
    await page.goto("/tests/browser/?scenario=mobile&pull=anywhere")
    const y = await quiet(page)
    await gesture(page, [{ x: 150, y: y + 60 }], [{ x: 170, y: y - 200 }])
    await page.waitForTimeout(300)
    await expect(state(page)).toHaveText("closed")
    const strip = page.getByTestId("side-strip")
    await strip.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }))
    await page.waitForTimeout(300)
    const box = (await strip.boundingBox())!
    await gesture(page, [{ x: 120, y: box.y + box.height / 2 }], [{ x: 360, y: box.y + box.height / 2 }])
    await page.waitForTimeout(300)
    await expect(state(page)).toHaveText("closed")
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }))
    await page.waitForTimeout(300)
    const at = await quiet(page)
    await gesture(page, [{ x: 150, y: at }], [{ x: 380, y: at + 6 }])
    await expect(state(page)).toHaveText("open")
    await expect(panel(page)).toBeVisible()
  })

  test("a short slow pull springs back, and a vertical start stays a scroll", async ({ page }) => {
    await page.goto("/tests/browser/?scenario=mobile")
    const y = await quiet(page)
    await gesture(page, [{ x: 30, y }], [{ x: 70, y }], 20)
    await page.waitForTimeout(300)
    await expect(state(page)).toHaveText("closed")
    await gesture(page, [{ x: 30, y: y + 100 }], [{ x: 120, y: y - 200 }])
    await page.waitForTimeout(300)
    await expect(state(page)).toHaveText("closed")
  })

  test("a swipe on the panel or on the scrim closes it, a nudge does not", async ({ page }) => {
    await page.goto("/tests/browser/?scenario=mobile")
    const y = await quiet(page)
    await gesture(page, [{ x: 40, y }], [{ x: 300, y: y + 5 }])
    await expect(state(page)).toHaveText("open")
    await page.waitForTimeout(500)
    await gesture(page, [{ x: 200, y }], [{ x: 185, y }], 20)
    await page.waitForTimeout(600)
    await expect(state(page)).toHaveText("open")
    await gesture(page, [{ x: 250, y }], [{ x: 40, y: y + 5 }])
    await expect(state(page)).toHaveText("closed")
    // Gone from the DOM, not only hidden behind the copy that plays its exit.
    await expect(page.locator("[data-lp-drawer]")).toHaveCount(0)
    await gesture(page, [{ x: 40, y }], [{ x: 300, y: y + 5 }])
    await expect(state(page)).toHaveText("open")
    await page.waitForTimeout(500)
    await gesture(page, [{ x: 380, y }], [{ x: 150, y: y + 5 }])
    await expect(state(page)).toHaveText("closed")
  })
})

test.describe("touch gestures on the page", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "touches are sent through Chromium's DevTools protocol")

  test("the image editor zooms with two fingers instead of the page", async ({ page }) => {
    await page.goto("/tests/browser/?scenario=mobile")
    const canvas = page.getByRole("application")
    await canvas.evaluate((el) => el.scrollIntoView({ block: "center" }))
    await settled(canvas)
    const box = (await canvas.boundingBox())!
    const cx = box.x + box.width / 2
    const cy = box.y + box.height / 2
    await gesture(page, [{ x: cx - 20, y: cy }, { x: cx + 20, y: cy }], [{ x: cx - 90, y: cy }, { x: cx + 90, y: cy }])
    await expect(page.getByRole("region", { name: "Editor" }).getByRole("button", { name: "Reset" })).toBeVisible()
    // Zoomed, a finger dragging over the picture moves the picture, not the page.
    const picture = canvas.locator("img")
    const before = [await page.evaluate(() => scrollY), await picture.evaluate((el) => el.getAttribute("style"))]
    await gesture(page, [{ x: cx, y: cy + 40 }], [{ x: cx, y: cy - 40 }])
    const after = [await page.evaluate(() => scrollY), await picture.evaluate((el) => el.getAttribute("style"))]
    expect(after[0]).toBe(before[0])
    expect(after[1]).not.toBe(before[1])
  })
})

test.describe("unbroken text", () => {
  test.use({ viewport: { width: 360, height: 740 } })

  // A phone zooms a page out when its content is wider than the screen, so
  // the layout viewport growing past the screen is the failure.
  const pageWidth = (page: import("@playwright/test").Page) => page.evaluate(() => document.documentElement.scrollWidth)

  test("a hash or an address with no break in it wraps instead of widening a phone page", async ({ page }) => {
    await page.goto("/tests/browser/?scenario=mobile")
    await expect.poll(() => pageWidth(page)).toBe(360)
    for (const opener of ["Long toast", "Long modal", "Long confirm", "Long drawer"]) {
      await page.getByRole("button", { name: opener }).click()
      await page.waitForTimeout(400)
      expect([opener, await pageWidth(page)]).toEqual([opener, 360])
      const dialog = page.locator("[role=dialog], [role=alertdialog]")
      if (await dialog.count()) {
        await settled(dialog.last())
        const box = await settledBox(dialog.last())
        expect([opener, box.x >= 0 && box.x + box.width <= 360.5]).toEqual([opener, true])
        await page.keyboard.press("Escape")
        await expect(dialog).toHaveCount(0)
      }
    }
  })
})

test.describe("phone keyboards and thumbs", () => {
  test("search, tags and palette fields name their Enter key", async ({ page }) => {
    await page.goto("/tests/browser/?scenario=mobile")
    await expect(page.getByRole("searchbox", { name: "Find" })).toHaveAttribute("enterkeyhint", "search")
    await expect(page.locator("[aria-label=Tags] input")).toHaveAttribute("enterkeyhint", "done")
  })

  test("a bottom sheet is sized against the visible screen, not the one behind the address bar", async ({ page }) => {
    await page.goto("/tests/browser/?scenario=mobile")
    await page.getByRole("button", { name: "Open sheet" }).click()
    const sheet = page.getByRole("dialog", { name: "Bottom sheet" })
    await expect(sheet).toBeVisible()
    expect(await sheet.evaluate((el) => el.getAttribute("style") ?? "")).toContain("dvh")
  })

  test("the video seek bar is a thumb tall and shows its knob without a hover", async ({ page }) => {
    await page.goto("/tests/browser/?scenario=mobile")
    const bar = page.getByRole("slider", { name: "Seek" })
    await bar.evaluate((el) => el.scrollIntoView({ block: "center" }))
    expect(await bar.evaluate((el) => (el as HTMLElement).offsetHeight)).toBeGreaterThanOrEqual(32)
    const knob = bar.locator("span.rounded-full").last()
    expect(await knob.evaluate((el) => getComputedStyle(el).scale)).not.toBe("0")
  })

  test("a layout splitter keeps the page from scrolling under the finger and is a thumb wide", async ({ page }) => {
    await page.goto("/tests/browser/?scenario=mobile")
    const splitter = page.locator("[data-test-layout] .cursor-col-resize")
    await splitter.evaluate((el) => el.scrollIntoView({ block: "center" }))
    expect(await splitter.evaluate((el) => getComputedStyle(el).touchAction)).toBe("none")
    const box = (await splitter.boundingBox())!
    const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.className ?? "", [box.x + box.width / 2 + 14, box.y + box.height / 2])
    expect(String(hit)).toContain("cursor-col-resize")
  })
})

test.describe("touch tablet", () => {
  test.use({ viewport: { width: 820, height: 1180 } })
  test("a table's column edge answers a thumb on either side of the line, and the sort button keeps its label", async ({ page }) => {
    await page.goto("/tests/browser/?scenario=table&part=resize")
    const handle = page.getByRole("separator", { name: "Resize Name" })
    await expect(handle).toBeVisible()
    const box = (await handle.boundingBox())!
    expect(box.width).toBeLessThan(8)
    const edge = box.x + box.width
    const y = box.y + box.height / 2
    const hits = await page.evaluate(([x, y]) => [-11, 0, 11].map((dx) => document.elementFromPoint(x + dx, y)?.getAttribute("data-lp-resize") ?? null), [edge, y])
    expect(hits).toEqual(["name", "name", "name"])
    const sort = page.getByRole("button", { name: /^Name/ })
    const label = (await sort.boundingBox())!
    expect(await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest("button"), [label.x + 4, label.y + label.height / 2])).toBe(true)
  })
})

test("an alert's actions wrap under its message on a phone instead of folding the words", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=mobile")
  const alert = page.getByTestId("alert-actions")
  await alert.scrollIntoViewIfNeeded()
  const title = await alert.locator('[data-part="title"]').boundingBox()
  const actions = await alert.locator('[data-part="actions"]').boundingBox()
  expect(title!.width).toBeGreaterThan(200)
  expect(actions!.y).toBeGreaterThan(title!.y + title!.height - 1)
  // More buttons than one line holds wrap among themselves, inside the alert.
  const box = await alert.boundingBox()
  expect(actions!.x + actions!.width).toBeLessThanOrEqual(box!.x + box!.width)
  for (const b of await alert.locator('[data-part="actions"] button').all()) {
    const r = await b.boundingBox()
    expect(r!.x + r!.width).toBeLessThanOrEqual(box!.x + box!.width)
  }
})

test.describe("snap sheet", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "touches are sent through Chromium's DevTools protocol")
  async function drag(page: import("@playwright/test").Page, x: number, from: number, to: number) {
    const cdp = await page.context().newCDPSession(page)
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", at?: number) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: at === undefined ? [] : [{ x, y: at, id: 0 }] })
    await touch("touchStart", from)
    for (let s = 1; s <= 12; s++) {
      await touch("touchMove", from + ((to - from) * s) / 12)
      await page.waitForTimeout(40)
    }
    await page.waitForTimeout(150)
    await touch("touchEnd")
    await cdp.detach()
  }
  const height = (page: import("@playwright/test").Page) => page.getByRole("dialog", { name: "Snap sheet" }).evaluate((el) => Math.round(el.getBoundingClientRect().height))

  test("a snap sheet opens on its first point, a drag up rests on the next, a tap on the handle steps on, a drag below the first closes it", async ({ page }) => {
    await page.goto("/tests/browser/?scenario=mobile")
    await page.getByRole("button", { name: "Open snap sheet" }).click()
    const sheet = page.getByRole("dialog", { name: "Snap sheet" })
    await expect(sheet).toBeVisible()
    await page.waitForTimeout(700)
    const vh = page.viewportSize()!.height
    expect(Math.abs((await height(page)) - vh * 0.3)).toBeLessThan(4)
    const box = (await sheet.boundingBox())!
    const x = box.x + box.width / 2
    await drag(page, x, box.y + 40, box.y + 40 - vh * 0.28)
    await expect.poll(() => height(page)).toBeGreaterThan(vh * 0.58)
    await page.waitForTimeout(700)
    expect(Math.abs((await height(page)) - vh * 0.6)).toBeLessThan(4)
    await sheet.locator("[data-part=handle]").tap()
    await page.waitForTimeout(700)
    expect(Math.abs((await height(page)) - vh * 0.95)).toBeLessThan(4)
    await sheet.locator("[data-part=handle]").tap()
    await page.waitForTimeout(700)
    const top = (await sheet.boundingBox())!.y
    await drag(page, x, top + 40, top + 40 + vh * 0.25)
    await expect(page.getByTestId("snap-sheet")).toHaveText("closed")
  })
})

import { expect, test } from "./fixtures"
import type { Locator, Page } from "@playwright/test"

/*
 * Keyboard-only audit of the forms group, in a real browser. Every control is
 * reached with Tab from a plain button just before it ("before-…"), operated
 * with keys only, and left again with Tab to the button after it ("after-…").
 * A failing test here is a finding: the control cannot be fully used from the
 * keyboard. Fixture: KbdForms.vue (scenario "kbd-forms", `part` picks a section).
 */

async function go(page: Page, part: string) {
  await page.goto(`/tests/browser/?scenario=kbd-forms&part=${part}`)
  await page.getByTestId(`before-${part}`).focus()
}

async function tab(page: Page, target: Locator, shift = false) {
  await page.keyboard.press(shift ? "Shift+Tab" : "Tab")
  await expect(target).toBeFocused()
}

/** Presses Tab until `target` has focus: a keyboard trap never gets there. */
async function tabUntil(page: Page, target: Locator, max = 12, shift = false) {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press(shift ? "Shift+Tab" : "Tab")
    if (await target.evaluate((el) => el === document.activeElement)) return
  }
  const at = await focusedName(page)
  throw new Error(`${shift ? "Shift+Tab" : "Tab"} x${max} never reached the target; focus is on ${at}`)
}

function focusedName(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null
    if (!el || el === document.body) return "<body>"
    return `<${el.tagName.toLowerCase()}${el.getAttribute("role") ? ` role=${el.getAttribute("role")}` : ""}> "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40)}"`
  })
}

/**
 * The focused element shows it: it matches :focus-visible and it, or one of
 * its three nearest ancestors (a field's wrapper, a card), draws a ring
 * (a box-shadow with a spread and no offset) or an outline.
 */
async function expectFocusRing(page: Page) {
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const el = document.activeElement as HTMLElement | null
          if (!el || el === document.body) return "focus is on <body>"
          if (!el.matches(":focus-visible")) return "focused element is not :focus-visible"
          let n: Element | null = el
          for (let d = 0; n && d < 4; d++, n = n.parentElement) {
            const s = getComputedStyle(n)
            if (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) return "ok"
            const shadows = s.boxShadow.replace(/(rgba?|oklch|oklab|color|lab|lch|hsla?)\([^)]*\)/g, "").split(",")
            if (shadows.some((x) => /(^|\s)0px 0px 0px [1-9]/.test(x.trim()))) return "ok"
          }
          return `no ring or outline on ${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 30)}" or its 3 ancestors`
        }),
      { timeout: 2000 },
    )
    .toBe("ok")
}

async function contextMenuFromKeyboard(page: Page) {
  await page.keyboard.press("Shift+F10")
  const menu = page.getByRole("menu")
  await expect(menu).toBeVisible()
  return menu
}

/* ───────────────────────── LpAccordion ───────────────────────── */

test.describe("LpAccordion", () => {
  test("headers are reached with Tab, walked with arrows/Home/End (skipping disabled), and toggle with Enter/Space", async ({ page }) => {
    await go(page, "accordion")
    const alpha = page.getByRole("button", { name: "Alpha" })
    const beta = page.getByRole("button", { name: "Beta" })
    const delta = page.getByRole("button", { name: "Delta" })
    await tab(page, alpha)
    await expectFocusRing(page)
    await page.keyboard.press("ArrowDown")
    await expect(beta).toBeFocused()
    await page.keyboard.press("ArrowDown")
    await expect(delta).toBeFocused()
    await page.keyboard.press("ArrowDown")
    await expect(alpha).toBeFocused()
    await page.keyboard.press("End")
    await expect(delta).toBeFocused()
    await page.keyboard.press("Home")
    await expect(alpha).toBeFocused()
    await page.keyboard.press("ArrowUp")
    await expect(delta).toBeFocused()
    await page.keyboard.press("Home")
    await page.keyboard.press("Enter")
    await expect(alpha).toHaveAttribute("aria-expanded", "true")
    await expect(page.getByTestId("acc")).toHaveText('"a"')
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press(" ")
    await expect(page.getByTestId("acc")).toHaveText('"b"')
    await expect(beta).toBeFocused()
  })

  test("Tab goes through the open body's content and leaves the accordion", async ({ page }) => {
    await go(page, "accordion")
    await tab(page, page.getByRole("button", { name: "Alpha" }))
    await page.keyboard.press("Enter")
    await tab(page, page.getByRole("link", { name: "link in Alpha" }))
    await tabUntil(page, page.getByTestId("after-accordion"), 6)
    await tabUntil(page, page.getByTestId("before-accordion"), 8, true)
  })

  test("Shift+F10 on a header opens its menu; Collapse all works and focus returns to the header", async ({ page }) => {
    await go(page, "accordion")
    const alpha = page.getByRole("button", { name: "Alpha" })
    await tab(page, alpha)
    await page.keyboard.press("Enter")
    const menu = await contextMenuFromKeyboard(page)
    await expect(menu.getByRole("menuitem").first()).toBeFocused()
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("acc")).toHaveText("null")
    await expect(alpha).toBeFocused()
    await contextMenuFromKeyboard(page)
    await page.keyboard.press("Escape")
    await expect(page.getByRole("menu")).toHaveCount(0)
    await expect(alpha).toBeFocused()
  })
})

/* ───────────────────────── LpCheckboxGroup ───────────────────────── */

test.describe("LpCheckboxGroup", () => {
  test("list: each box is a tab stop, Space ticks it, disabled is skipped, focus is visible", async ({ page }) => {
    await go(page, "checkbox")
    await tab(page, page.getByRole("checkbox", { name: "Read" }))
    await expectFocusRing(page)
    await page.keyboard.press(" ")
    await expect(page.getByTestId("perms")).toHaveText("read")
    await tab(page, page.getByRole("checkbox", { name: "Write" }))
    await page.keyboard.press(" ")
    await tab(page, page.getByRole("checkbox", { name: "Owner" }))
    await page.keyboard.press(" ")
    await expect(page.getByTestId("perms")).toHaveText("read,write,owner")
    await page.keyboard.press(" ")
    await expect(page.getByTestId("perms")).toHaveText("read,write")
  })

  test("cards: Space ticks a card, the card shows the ring, and Tab leaves the group", async ({ page }) => {
    await go(page, "checkbox")
    await tabUntil(page, page.getByRole("checkbox", { name: "Discord" }), 5)
    await expectFocusRing(page)
    await page.keyboard.press(" ")
    await tab(page, page.getByRole("checkbox", { name: "Email" }))
    await page.keyboard.press(" ")
    await expect(page.getByTestId("cards")).toHaveText("discord,email")
    await tabUntil(page, page.getByTestId("after-checkbox"), 3)
  })

  test("Shift+F10 on a box opens Select all / Clear", async ({ page }) => {
    await go(page, "checkbox")
    const read = page.getByRole("checkbox", { name: "Read" })
    await tab(page, read)
    const menu = await contextMenuFromKeyboard(page)
    await expect(menu.getByRole("menuitem", { name: "Select all" })).toBeVisible()
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("perms")).toHaveText("read,write,owner")
    await expect(read).toBeFocused()
  })
})

/* ───────────────────────── LpRadioGroup cards ───────────────────────── */

test.describe("LpRadioGroup variant=cards", () => {
  test("arrow keys move focus AND select (as native radios and the APG radio group do)", async ({ page }) => {
    await go(page, "radio")
    const free = page.getByRole("radio", { name: "Free" })
    await tab(page, free)
    await expectFocusRing(page)
    await page.keyboard.press("ArrowDown")
    await expect(page.getByRole("radio", { name: "Pro" })).toBeFocused()
    await expect(page.getByTestId("plan")).toHaveText("pro")
    await page.keyboard.press("ArrowRight")
    await expect(page.getByTestId("plan")).toHaveText("team")
  })

  test("one tab stop; arrows wrap; Space selects; Tab leaves and Shift+Tab comes back to the checked card", async ({ page }) => {
    await go(page, "radio")
    const free = page.getByRole("radio", { name: "Free" })
    await tab(page, free)
    await page.keyboard.press("ArrowUp")
    const team = page.getByRole("radio", { name: "Team" })
    await expect(team).toBeFocused()
    await page.keyboard.press(" ")
    await expect(page.getByTestId("plan")).toHaveText("team")
    await page.keyboard.press("ArrowDown")
    await expect(free).toBeFocused()
    await page.keyboard.press("ArrowUp")
    await tab(page, page.getByTestId("after-radio"))
    await tab(page, team, true)
  })
})

/* ───────────────────────── LpSegmented ───────────────────────── */

test.describe("LpSegmented", () => {
  test("single: one tab stop, arrows/Home/End move, Space/Enter select", async ({ page }) => {
    await go(page, "segmented")
    const list = page.getByRole("radio", { name: "List" }).or(page.getByRole("button", { name: "List" }))
    await tab(page, list)
    await expectFocusRing(page)
    await page.keyboard.press("ArrowRight")
    const grid = page.getByRole("radio", { name: "Grid" }).or(page.getByRole("button", { name: "Grid" }))
    await expect(grid).toBeFocused()
    await page.keyboard.press(" ")
    await expect(page.getByTestId("view")).toHaveText("grid")
    await page.keyboard.press("End")
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("view")).toHaveText("board")
    await page.keyboard.press("Home")
    await expect(list).toBeFocused()
  })

  test("multiple: Space toggles each independently; Tab leaves the bar", async ({ page }) => {
    await go(page, "segmented")
    await page.keyboard.press("Tab")
    await page.keyboard.press("Tab")
    const error = page.getByRole("button", { name: "Error" }).or(page.getByRole("checkbox", { name: "Error" }))
    await page.keyboard.press("End")
    await expect(error).toBeFocused()
    await expectFocusRing(page)
    await page.keyboard.press(" ")
    await expect(page.getByTestId("levels")).toHaveText("warn,error")
    await page.keyboard.press("ArrowLeft")
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("levels")).toHaveText("error")
    await tab(page, page.getByTestId("after-segmented"))
  })
})

/* ───────────────────────── LpInput ───────────────────────── */

test.describe("LpInput prefix/suffix/counter", () => {
  test("Tab reaches the field (add-ons are not tab stops), typing stops at maxlength, counter follows", async ({ page }) => {
    await go(page, "input")
    const input = page.getByRole("textbox", { name: "MOTD" })
    await tab(page, input)
    await expectFocusRing(page)
    await page.keyboard.press("End")
    await page.keyboard.type("worldXYZ")
    await expect(page.getByTestId("motd")).toHaveText("helloworld")
    await expect(page.locator("[data-lp-counter]")).toHaveText("10/10")
    await tab(page, page.getByTestId("after-input"))
  })
})

/* ───────────────────────── LpButtonGroup + LpSplitButton ───────────────────────── */

test.describe("LpButtonGroup", () => {
  test("each button is reached with Tab, shows its ring, and Enter/Space press it", async ({ page }) => {
    await go(page, "buttons")
    await tab(page, page.getByRole("button", { name: "Start", exact: true }))
    await expectFocusRing(page)
    await tab(page, page.getByRole("button", { name: "Stop" }))
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("pressed")).toHaveText("stop")
    await tab(page, page.getByRole("button", { name: "Restart" }))
    await page.keyboard.press(" ")
    await expect(page.getByTestId("pressed")).toHaveText("restart")
  })
})

test.describe("LpSplitButton", () => {
  test("main action on Enter; caret opens the menu with focus inside; arrows + Enter pick; focus returns to the caret", async ({ page }) => {
    await go(page, "buttons")
    const run = page.getByRole("button", { name: "Run", exact: true })
    const caret = page.getByRole("button", { name: "More options" })
    await tabUntil(page, run, 5)
    await expectFocusRing(page)
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("split")).toHaveText("main")
    await tab(page, caret)
    await expectFocusRing(page)
    await page.keyboard.press("Enter")
    const menu = page.getByRole("menu")
    await expect(menu).toBeVisible()
    await expect(menu.getByRole("menuitem", { name: "Run safely" })).toBeFocused()
    await page.keyboard.press("ArrowDown")
    await expect(menu.getByRole("menuitem", { name: "Run with console" })).toBeFocused()
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("split")).toHaveText("console")
    await expect(menu).toHaveCount(0)
    await expect(caret).toBeFocused()
    await page.keyboard.press("ArrowDown")
    await expect(page.getByRole("menu")).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(page.getByRole("menu")).toHaveCount(0)
    await expect(caret).toBeFocused()
    await tab(page, page.getByTestId("after-buttons"))
  })

  test("Shift+F10 on the main part opens the same items", async ({ page }) => {
    await go(page, "buttons")
    const run = page.getByRole("button", { name: "Run", exact: true })
    await tabUntil(page, run, 5)
    const menu = await contextMenuFromKeyboard(page)
    await expect(menu.getByRole("menuitem", { name: "Run safely" })).toBeVisible()
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("split")).toHaveText("safe")
    await expect(run).toBeFocused()
  })
})

/* ───────────────────────── LpSelect ───────────────────────── */

const searchBox = (page: Page) => page.getByRole("combobox", { name: "Search options" }).or(page.getByRole("textbox", { name: "Search options" }))

test.describe("LpSelect", () => {
  test("groups: ArrowDown opens with focus in the list, arrows/Home/End move, Enter picks, focus returns to the trigger", async ({ page }) => {
    await go(page, "select")
    const trigger = page.getByRole("combobox", { name: /^Region/ }).or(page.getByRole("button", { name: /^Region/ }))
    await tab(page, trigger)
    await expectFocusRing(page)
    await page.keyboard.press("ArrowDown")
    await expect(page.getByRole("listbox")).toBeVisible()
    await expect(page.getByRole("option", { name: "Frankfurt" })).toBeFocused()
    await page.keyboard.press("ArrowDown")
    await expect(page.getByRole("option", { name: "Amsterdam" })).toBeFocused()
    await page.keyboard.press("End")
    await expect(page.getByRole("option", { name: "New York" })).toBeFocused()
    await page.keyboard.press("Home")
    await expect(page.getByRole("option", { name: "Frankfurt" })).toBeFocused()
    await page.keyboard.press("ArrowUp")
    await expect(page.getByRole("option", { name: "New York" })).toBeFocused()
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("region")).toHaveText("nyc")
    await expect(page.getByRole("listbox")).toHaveCount(0)
    await expect(trigger).toBeFocused()
  })

  test("Enter / Space on the closed trigger opens the list and arrows then move in it", async ({ page }) => {
    await go(page, "select")
    const trigger = page.getByRole("combobox", { name: /^Region/ }).or(page.getByRole("button", { name: /^Region/ }))
    await tab(page, trigger)
    await page.keyboard.press("Enter")
    await expect(page.getByRole("listbox")).toBeVisible()
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("region")).not.toHaveText("")
    await expect(trigger).toBeFocused()
    await page.keyboard.press(" ")
    await expect(page.getByRole("listbox")).toBeVisible()
  })

  test("Escape closes the list and focus returns to the trigger; Tab then moves to the next field", async ({ page }) => {
    await go(page, "select")
    const trigger = page.getByRole("combobox", { name: /^Region/ }).or(page.getByRole("button", { name: /^Region/ }))
    await tab(page, trigger)
    await page.keyboard.press("ArrowDown")
    await expect(page.getByRole("listbox")).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(page.getByRole("listbox")).toHaveCount(0)
    await expect(trigger).toBeFocused()
    await tab(page, page.getByRole("combobox", { name: /^Player/ }).or(page.getByRole("button", { name: /^Player/ })))
  })

  test("Tab while the list is open moves on to the next field (focus is not dropped on <body>)", async ({ page }) => {
    await go(page, "select")
    const trigger = page.getByRole("combobox", { name: /^Region/ }).or(page.getByRole("button", { name: /^Region/ }))
    await tab(page, trigger)
    await page.keyboard.press("ArrowDown")
    await expect(page.getByRole("option", { name: "Frankfurt" })).toBeFocused()
    await page.keyboard.press("Tab")
    await expect(page.getByRole("listbox")).toHaveCount(0)
    await expect.poll(() => focusedName(page)).toMatch(/Player/)
  })

  test("load: typing in the search box fetches, ArrowDown + Enter picks, focus returns to the trigger", async ({ page }) => {
    await go(page, "select")
    const trigger = page.getByRole("combobox", { name: /^Player/ }).or(page.getByRole("button", { name: /^Player/ }))
    await tabUntil(page, trigger, 3)
    await page.keyboard.press("ArrowDown")
    await expect(searchBox(page)).toBeFocused()
    await expect(page.getByRole("option")).toHaveCount(6)
    await page.keyboard.type("in")
    await expect(page.getByRole("option")).toHaveCount(1)
    await page.keyboard.press("ArrowDown")
    await expect(page.getByRole("option", { name: "Dinnerbone" })).toHaveAttribute("data-highlighted", "")
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("player")).toHaveText("dinnerbone")
    await expect(trigger).toBeFocused()
  })

  test("creatable: type a new value, Enter creates it, the list closes and focus returns to the trigger", async ({ page }) => {
    await go(page, "select")
    const trigger = page.getByRole("combobox", { name: /^Tag/ }).or(page.getByRole("button", { name: /^Tag/ }))
    await tabUntil(page, trigger, 4)
    await page.keyboard.press("ArrowDown")
    await expect(searchBox(page)).toBeFocused()
    await page.keyboard.type("Hardcore")
    await expect(page.getByRole("option", { name: "Create “Hardcore”" })).toBeVisible()
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("tag")).toHaveText("hardcore")
    await expect(trigger).toBeFocused()
  })

  test("virtual 5000: arrows walk past the rendered window (the highlight stays in view), Enter picks", async ({ page }) => {
    await go(page, "select")
    const trigger = page.getByRole("combobox", { name: /^Item/ }).or(page.getByRole("button", { name: /^Item/ }))
    await tabUntil(page, trigger, 5)
    await page.keyboard.press("ArrowDown")
    await expect(searchBox(page)).toBeFocused()
    for (let i = 0; i < 30; i++) await page.keyboard.press("ArrowDown")
    const lit = page.locator('[role="option"][data-highlighted]')
    await expect(lit).toHaveCount(1)
    const label = (await lit.textContent())!.trim()
    expect(Number(label.replace("Item ", ""))).toBeGreaterThanOrEqual(28)
    await expect(lit).toBeInViewport()
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("item")).toHaveText(label.replace("Item ", ""))
    await expect(trigger).toBeFocused()
  })

  test("virtual 5000: PageDown / PageUp move the highlight a page at a time", async ({ page }) => {
    await go(page, "select")
    const trigger = page.getByRole("combobox", { name: /^Item/ }).or(page.getByRole("button", { name: /^Item/ }))
    await tabUntil(page, trigger, 5)
    await page.keyboard.press("ArrowDown")
    await expect(searchBox(page)).toBeFocused()
    await page.keyboard.press("ArrowDown")
    const lit = page.locator('[role="option"][data-highlighted]')
    await expect(lit).toHaveCount(1)
    await page.keyboard.press("PageDown")
    await expect.poll(async () => Number((await lit.textContent())?.trim().replace("Item ", ""))).toBeGreaterThan(3)
    await page.keyboard.press("PageUp")
    await expect.poll(async () => Number((await lit.textContent())?.trim().replace("Item ", ""))).toBeLessThan(2)
  })

  test("virtual 5000: typing the far end and Enter picks it", async ({ page }) => {
    await go(page, "select")
    const trigger = page.getByRole("combobox", { name: /^Item/ }).or(page.getByRole("button", { name: /^Item/ }))
    await tabUntil(page, trigger, 5)
    await page.keyboard.press("ArrowDown")
    await page.keyboard.type("Item 4999")
    await expect(page.getByRole("option", { name: "Item 4999" })).toBeVisible()
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("item")).toHaveText("4999")
    await expect(trigger).toBeFocused()
    await tab(page, page.getByTestId("after-select"))
  })
})

/* ───────────────────────── LpTreeSelect ───────────────────────── */

test.describe("LpTreeSelect", () => {
  test("single: Enter opens, ↓ into the tree, → opens/goes in, Enter picks, focus returns to the trigger", async ({ page }) => {
    await go(page, "tree")
    const trigger = page.getByRole("button", { name: /Node/ }).first()
    await tab(page, trigger)
    await expectFocusRing(page)
    await page.keyboard.press("Enter")
    await expect(page.getByRole("tree")).toBeVisible()
    // Opening puts focus on the first row (the search box is a Shift+Tab away).
    const europe = page.getByRole("treeitem", { name: "Europe" })
    await expect(europe).toBeFocused()
    await expectFocusRing(page)
    await page.keyboard.press("ArrowRight")
    await expect(europe).toHaveAttribute("aria-expanded", "true")
    await page.keyboard.press("ArrowRight")
    await expect(page.getByRole("treeitem", { name: "Frankfurt" })).toBeFocused()
    await page.keyboard.press("ArrowLeft")
    await expect(europe).toBeFocused()
    await page.keyboard.press("End")
    await expect(page.getByRole("treeitem", { name: "Americas" })).toBeFocused()
    await page.keyboard.press("Home")
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("node")).toHaveText("fra")
    await expect(page.getByRole("tree")).toHaveCount(0)
    await expect(trigger).toBeFocused()
  })

  test("Space on the trigger opens it; Tab from the open tree leaves to the next control, not to <body>", async ({ page }) => {
    await go(page, "tree")
    await tab(page, page.getByRole("button", { name: /Node/ }).first())
    await page.keyboard.press(" ")
    await expect(page.getByRole("treeitem", { name: "Europe" })).toBeFocused()
    await page.keyboard.press("Tab")
    await expect.poll(() => focusedName(page)).not.toBe("<body>")
  })

  test("ArrowDown on the closed trigger opens the tree too (as LpSelect's trigger does)", async ({ page }) => {
    await go(page, "tree")
    await tab(page, page.getByRole("button", { name: /Node/ }).first())
    await page.keyboard.press("ArrowDown")
    await expect(page.getByRole("tree")).toBeVisible()
  })

  test("search: Shift+Tab from the tree reaches the search box, typing filters, ↓ goes to the matches, Enter picks", async ({ page }) => {
    await go(page, "tree")
    await tab(page, page.getByRole("button", { name: /Node/ }).first())
    await page.keyboard.press("Enter")
    await expect(page.getByRole("treeitem", { name: "Europe" })).toBeFocused()
    await tab(page, page.getByRole("searchbox", { name: "Search…" }), true)
    await page.keyboard.type("war")
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("End")
    await expect(page.getByRole("treeitem", { name: "Warsaw" })).toBeFocused()
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("node")).toHaveText("waw")
  })

  test("multiple: Space ticks several, Escape closes and returns focus, Tab moves on", async ({ page }) => {
    await go(page, "tree")
    const trigger = page.getByRole("button", { name: /Nodes/ })
    await tabUntil(page, trigger, 3)
    await page.keyboard.press("Enter")
    await expect(page.getByRole("treeitem", { name: "Europe" })).toBeFocused()
    await page.keyboard.press("ArrowRight")
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press(" ")
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press(" ")
    await expect(page.getByTestId("nodes")).toHaveText("fra,waw")
    await expect(page.getByRole("tree")).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(page.getByRole("tree")).toHaveCount(0)
    await expect(trigger).toBeFocused()
    await tab(page, page.getByTestId("after-tree"))
  })

  test("Shift+F10 on a branch row opens Expand all / Collapse all", async ({ page }) => {
    await go(page, "tree")
    await tab(page, page.getByRole("button", { name: /Node/ }).first())
    await page.keyboard.press("Enter")
    await expect(page.getByRole("treeitem", { name: "Europe" })).toBeFocused()
    const menu = await contextMenuFromKeyboard(page)
    await expect(menu.getByRole("menuitem", { name: "Expand all" })).toBeVisible()
    await page.keyboard.press("Enter")
    await expect(page.getByRole("treeitem", { name: "Europe" })).toHaveAttribute("aria-expanded", "true")
  })
})

/* ───────────────────────── LpLocaleSelect ───────────────────────── */

test.describe("LpLocaleSelect", () => {
  test("ArrowDown opens, arrows move, Enter switches the language, focus returns", async ({ page }) => {
    await go(page, "locale")
    const trigger = page.getByRole("combobox", { name: /^Language/ }).or(page.getByRole("button", { name: /^Language/ }))
    await tab(page, trigger)
    await expectFocusRing(page)
    await page.keyboard.press("ArrowDown")
    await expect(page.getByRole("listbox")).toBeVisible()
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("lang")).not.toHaveText("en")
    await expect(trigger).toBeFocused()
    await tab(page, page.getByTestId("after-locale"))
  })

  test("Shift+F10 on the trigger opens the language menu; arrows + Enter switch", async ({ page }) => {
    await go(page, "locale")
    const trigger = page.getByRole("combobox", { name: /^Language/ }).or(page.getByRole("button", { name: /^Language/ }))
    await tab(page, trigger)
    const menu = await contextMenuFromKeyboard(page)
    await expect(menu.getByRole("menuitemradio").first()).toBeVisible()
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("lang")).not.toHaveText("en")
    await expect(trigger).toBeFocused()
  })
})

/* ───────────────────────── LpConsoleInput ───────────────────────── */

test.describe("LpConsoleInput", () => {
  test("completions: typed from Tab-in, ↑ ↓ pick (wrapping), Tab takes the pick, Enter sends; focus stays on the line", async ({ page }) => {
    await go(page, "console")
    const input = page.getByRole("combobox", { name: "Command" })
    await tab(page, input)
    await expectFocusRing(page)
    await page.keyboard.type("t")
    const list = page.getByRole("listbox")
    await expect(list.getByRole("option")).toHaveCount(3)
    await expect(input).toHaveAttribute("aria-activedescendant", /opt-0$/)
    await expect(list.getByRole("option", { name: "time set day" })).toHaveAttribute("aria-selected", "true")
    await page.keyboard.press("ArrowUp")
    await expect(list.getByRole("option", { name: "time set night" })).toHaveAttribute("aria-selected", "true")
    await expect(input).toHaveAttribute("aria-activedescendant", /opt-1$/)
    await page.keyboard.press("ArrowUp")
    await page.keyboard.press("ArrowUp")
    await expect(list.getByRole("option", { name: "time set day" })).toHaveAttribute("aria-selected", "true")
    await page.keyboard.press("ArrowDown")
    await expect(list.getByRole("option", { name: "tps" })).toHaveAttribute("aria-selected", "true")
    await page.keyboard.press("ArrowUp")
    await page.keyboard.press("ArrowUp")
    await page.keyboard.press("Tab")
    await expect(input).toHaveValue("time set night")
    await expect(input).toBeFocused()
    await expect(page.getByRole("listbox")).toHaveCount(0)
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("sent")).toHaveText("time set night")
    await expect(input).toHaveValue("")
    await expect(input).toBeFocused()
  })

  test("→ takes the pick; Escape closes the list and keeps focus; Tab with nothing to take moves to Send, then out", async ({ page }) => {
    await go(page, "console")
    const input = page.getByRole("combobox", { name: "Command" })
    await tab(page, input)
    await page.keyboard.type("tp")
    await expect(page.getByRole("listbox")).toBeVisible()
    await page.keyboard.press("ArrowRight")
    await expect(input).toHaveValue("tps")
    await page.keyboard.press("Backspace")
    await expect(page.getByRole("listbox")).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(page.getByRole("listbox")).toHaveCount(0)
    await expect(input).toBeFocused()
    await expect(input).toHaveValue("tp")
    await tab(page, page.getByRole("button", { name: "Send" }))
    await expectFocusRing(page)
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("sent")).toHaveText("tp")
    await page.keyboard.press("Shift+Tab")
    await expect(input).toBeFocused()
    await tabUntil(page, page.getByTestId("after-console"), 3)
  })

  test("history: with no list, ↑ ↓ walk back through what was sent and back to the draft", async ({ page }) => {
    await go(page, "console")
    const input = page.getByRole("combobox", { name: "Command" })
    await tab(page, input)
    await page.keyboard.type("say hi")
    await page.keyboard.press("Enter")
    await page.keyboard.type("list")
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("sent")).toHaveText("say hi|list")
    await page.keyboard.press("ArrowUp")
    await expect(input).toHaveValue("list")
    await page.keyboard.press("ArrowUp")
    await expect(input).toHaveValue("say hi")
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("ArrowDown")
    await expect(input).toHaveValue("")
  })

  test("Shift+F10 on the line opens its menu; Recent commands opens with → and puts one back in the line", async ({ page }) => {
    await go(page, "console")
    const input = page.getByRole("combobox", { name: "Command" })
    await tab(page, input)
    await page.keyboard.type("say hi")
    await page.keyboard.press("Enter")
    const menu = await contextMenuFromKeyboard(page)
    await expect(menu.getByRole("menuitem", { name: "Paste" })).toBeVisible()
    const recent = menu.getByRole("menuitem", { name: "Recent commands" })
    for (let i = 0; i < 6 && !(await recent.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press("ArrowDown")
    await expect(recent).toBeFocused()
    await page.keyboard.press("ArrowRight")
    await expect(page.getByRole("menuitem", { name: "say hi" })).toBeFocused()
    await page.keyboard.press("Enter")
    await expect(input).toHaveValue("say hi")
    await expect(input).toBeFocused()
  })
})

/* ───────────────────────── LpDateRangePicker time ───────────────────────── */

test.describe("LpDateRangePicker time", () => {
  test("Enter opens; Tab reaches the day grid; arrows + Enter pick both ends; the time fields take typed minutes; Escape closes back to the trigger", async ({ page }) => {
    await go(page, "range")
    const trigger = page.getByRole("button", { name: /Window/ })
    await tab(page, trigger)
    await expectFocusRing(page)
    await page.keyboard.press("Enter")
    const dialog = page.locator("[data-reka-popper-content-wrapper]")
    await expect(dialog).toBeVisible()
    // Into the calendar's grid: the focused day cell carries data-value.
    for (let i = 0; i < 15; i++) {
      if (await page.evaluate(() => !!document.activeElement?.closest("[role=grid]") && document.activeElement?.hasAttribute("data-value"))) break
      await page.keyboard.press("Tab")
    }
    expect(await page.evaluate(() => document.activeElement?.hasAttribute("data-value"))).toBe(true)
    await expectFocusRing(page)
    const startDay = await page.evaluate(() => document.activeElement!.getAttribute("data-value"))
    await page.keyboard.press("Enter")
    await page.keyboard.press("ArrowRight")
    await page.keyboard.press("ArrowRight")
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("range")).toHaveText(new RegExp(`^${startDay}T00:00\\|\\d{4}-\\d{2}-\\d{2}T23:59$`))
    await expect(dialog).toBeVisible()
    // On to the start time.
    for (let i = 0; i < 6; i++) {
      if (await page.evaluate(() => !!document.activeElement?.closest("[data-part=times]"))) break
      await page.keyboard.press("Tab")
    }
    expect(await page.evaluate(() => !!document.activeElement?.closest("[data-part=times]"))).toBe(true)
    await expectFocusRing(page)
    await page.keyboard.type("0930")
    await expect(page.getByTestId("range")).toHaveText(new RegExp(`^${startDay}T09:30\\|`))
    await page.keyboard.press("Escape")
    await expect(dialog).toHaveCount(0)
    await expect(trigger).toBeFocused()
    await tabUntil(page, page.getByTestId("after-range"), 3)
  })

  test("Escape from the day grid closes the popover back to the trigger", async ({ page }) => {
    await go(page, "range")
    const trigger = page.getByRole("button", { name: /Window/ })
    await tab(page, trigger)
    await page.keyboard.press("Enter")
    for (let i = 0; i < 15; i++) {
      if (await page.evaluate(() => document.activeElement?.hasAttribute("data-value"))) break
      await page.keyboard.press("Tab")
    }
    await page.keyboard.press("Escape")
    await expect(page.locator("[data-reka-popper-content-wrapper]")).toHaveCount(0)
    await expect(trigger).toBeFocused()
  })

  test("a preset is picked with Tab + Enter and closes the popover back to the trigger", async ({ page }) => {
    await go(page, "range")
    const trigger = page.getByRole("button", { name: /Window/ })
    await tab(page, trigger)
    await page.keyboard.press("Enter")
    await tabUntil(page, page.getByRole("button", { name: "Last 7 days" }), 4)
    await expectFocusRing(page)
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("range")).not.toHaveText("")
    await expect(page.locator("[data-reka-popper-content-wrapper]")).toHaveCount(0)
    await expect(trigger).toBeFocused()
  })
})

/* ───────────────────────── LpRating ───────────────────────── */

test.describe("LpRating", () => {
  test("whole: one tab stop, arrows step, Home/End jump, focus follows the checked star, 0 clears", async ({ page }) => {
    await go(page, "rating")
    const score = page.getByRole("radiogroup", { name: "Score" })
    await tab(page, score.getByRole("radio").first())
    await expectFocusRing(page)
    await page.keyboard.press("ArrowRight")
    await expect(page.getByTestId("score")).toHaveText("1")
    await page.keyboard.press("ArrowRight")
    await expect(page.getByTestId("score")).toHaveText("2")
    await expect(score.getByRole("radio").nth(1)).toBeFocused()
    await page.keyboard.press("End")
    await expect(page.getByTestId("score")).toHaveText("5")
    await expect(score.getByRole("radio").nth(4)).toBeFocused()
    await page.keyboard.press("Home")
    await expect(page.getByTestId("score")).toHaveText("1")
    await page.keyboard.press("ArrowUp")
    await expect(page.getByTestId("score")).toHaveText("2")
    await page.keyboard.press("0")
    await expect(page.getByTestId("score")).toHaveText("0")
    await expect(score.getByRole("radio").first()).toBeFocused()
  })

  test("half: arrows step by a half, Tab moves between the two ratings and out", async ({ page }) => {
    await go(page, "rating")
    await tabUntil(page, page.getByRole("radiogroup", { name: "Half" }).getByRole("radio").first(), 3)
    await page.keyboard.press("ArrowRight")
    await expect(page.getByTestId("half")).toHaveText("0.5")
    await page.keyboard.press("ArrowRight")
    await expect(page.getByTestId("half")).toHaveText("1")
    await page.keyboard.press("ArrowRight")
    await expect(page.getByTestId("half")).toHaveText("1.5")
    await expect(page.getByRole("radiogroup", { name: "Half" }).getByRole("radio").nth(1)).toBeFocused()
    await page.keyboard.press("ArrowLeft")
    await expect(page.getByTestId("half")).toHaveText("1")
    await tab(page, page.getByTestId("after-rating"))
  })

  test("Shift+F10 on a star opens Clear rating", async ({ page }) => {
    await go(page, "rating")
    const star = page.getByRole("radiogroup", { name: "Score" }).getByRole("radio").first()
    await tab(page, star)
    await page.keyboard.press("End")
    const menu = await contextMenuFromKeyboard(page)
    await expect(menu.getByRole("menuitem", { name: "Clear rating" })).toBeVisible()
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("score")).toHaveText("0")
    await expect.poll(() => focusedName(page)).not.toBe("<body>")
  })
})

/* ───────────────────────── LpLiquidToggle ───────────────────────── */

test.describe("LpLiquidToggle", () => {
  test("Tab reaches the switch, Space and Enter flip it, Tab leaves", async ({ page }) => {
    await go(page, "liquid")
    const sw = page.getByRole("switch", { name: "Go live" })
    await tab(page, sw)
    await expectFocusRing(page)
    await page.keyboard.press(" ")
    await expect(sw).toHaveAttribute("aria-checked", "true")
    await expect(page.getByTestId("live")).toHaveText("true")
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("live")).toHaveText("false")
    await tab(page, page.getByTestId("after-liquid"))
  })
})

/* ───────────────────────── LpWheelPicker ───────────────────────── */

test.describe("LpWheelPicker", () => {
  test("↑ ↓ step, Page Up/Down move a screen, Home/End jump, and the value stays once the drum settles", { tag: "@timing" }, async ({ page }) => {
    await go(page, "wheel")
    const wheel = page.getByRole("listbox", { name: "Hour" })
    await tab(page, wheel)
    await expectFocusRing(page)
    await page.keyboard.press("ArrowDown")
    await expect(page.getByTestId("hour")).toHaveText("09")
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("ArrowDown")
    await expect(page.getByTestId("hour")).toHaveText("11")
    await page.waitForTimeout(800)
    await expect(page.getByTestId("hour")).toHaveText("11")
    await expect(wheel).toHaveAttribute("aria-activedescendant", /-11$/)
    await page.keyboard.press("PageDown")
    await expect(page.getByTestId("hour")).toHaveText("15")
    await page.keyboard.press("PageUp")
    await expect(page.getByTestId("hour")).toHaveText("11")
    await page.keyboard.press("End")
    await expect(page.getByTestId("hour")).toHaveText("23")
    await page.keyboard.press("Home")
    await expect(page.getByTestId("hour")).toHaveText("00")
    await page.waitForTimeout(800)
    await expect(page.getByTestId("hour")).toHaveText("00")
    await tab(page, page.getByTestId("after-wheel"))
  })

  test("held ArrowDown (fast repeats) lands on the row it says, after the drum settles", async ({ page }) => {
    await go(page, "wheel")
    await tab(page, page.getByRole("listbox", { name: "Hour" }))
    for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowDown", { delay: 0 })
    await page.waitForTimeout(1000)
    await expect(page.getByTestId("hour")).toHaveText("14")
  })

  test("keys pressed while the drum still turns all count, and a wheel then takes it from there", async ({ page }) => {
    await go(page, "wheel")
    const drum = page.getByRole("listbox", { name: "Hour" })
    await tab(page, drum)
    const hour = page.getByTestId("hour")
    for (let round = 0; round < 3; round++) {
      await page.keyboard.press("Home")
      await expect(hour).toHaveText("00")
      await page.waitForTimeout(900)
      await drum.evaluate(async (el) => {
        for (let i = 0; i < 8; i++) {
          el.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }))
          await new Promise((done) => setTimeout(done, 15))
        }
      })
      await page.waitForTimeout(900)
      await expect(hour).toHaveText("08")
    }
    await drum.hover()
    await page.mouse.wheel(0, 200)
    await expect(hour).not.toHaveText("08")
  })
})

/* ───────────────────────── LpSignaturePad ───────────────────────── */

test.describe("LpSignaturePad", () => {
  test("the pad is a tab stop with a visible focus ring", async ({ page }) => {
    await go(page, "signature")
    await tab(page, page.getByRole("img", { name: /Signature pad/ }))
    await expectFocusRing(page)
  })

  test("Type instead: reached by Tab, Enter switches, the name field is reachable, typing signs, Clear empties and focus is not lost", async ({ page }) => {
    await go(page, "signature")
    await tab(page, page.getByRole("img", { name: /Signature pad/ }))
    const typeBtn = page.getByRole("button", { name: "Type instead" })
    await tab(page, typeBtn)
    await expectFocusRing(page)
    await page.keyboard.press("Enter")
    const name = page.getByRole("textbox", { name: "Your name" })
    await expect(name).toBeVisible()
    await expect.poll(() => focusedName(page)).not.toBe("<body>")
    await tabUntil(page, name, 3, true)
    await expectFocusRing(page)
    await page.keyboard.type("Ada Lovelace")
    await expect(page.getByTestId("signature")).toHaveText("signed")
    await tab(page, page.getByRole("button", { name: "Draw instead" }))
    const clear = page.getByRole("button", { name: "Clear" })
    await tab(page, clear)
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("signature")).toHaveText("empty")
    // Clear disables itself once empty: focus must land somewhere, not on <body>.
    await expect.poll(() => focusedName(page)).not.toBe("<body>")
  })

  test("Draw instead brings the pad back as a tab stop; Tab leaves the component", async ({ page }) => {
    await go(page, "signature")
    await tab(page, page.getByRole("img", { name: /Signature pad/ }))
    await tab(page, page.getByRole("button", { name: "Type instead" }))
    await page.keyboard.press("Enter")
    await expect(page.getByRole("button", { name: "Draw instead" })).toBeFocused()
    await page.keyboard.press("Enter")
    await expect(page.getByRole("button", { name: "Type instead" })).toBeFocused()
    await tab(page, page.getByRole("img", { name: /Signature pad/ }), true)
    await tabUntil(page, page.getByTestId("after-signature"), 3)
  })

  test("Shift+F10 on the pad opens its menu; Type instead from it moves to the name field", async ({ page }) => {
    await go(page, "signature")
    await tab(page, page.getByRole("img", { name: /Signature pad/ }))
    const menu = await contextMenuFromKeyboard(page)
    const item = menu.getByRole("menuitem", { name: "Type instead" })
    await expect(item).toBeVisible()
    for (let i = 0; i < 4 && !(await item.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press("ArrowDown")
    await page.keyboard.press("Enter")
    await expect(page.getByRole("textbox", { name: "Your name" })).toBeVisible()
    await expect.poll(() => focusedName(page)).not.toBe("<body>")
  })
})

/* ───────────────────────── LpSlideConfirm ───────────────────────── */

test.describe("LpSlideConfirm", () => {
  test("a slider to the keyboard: arrows step a quarter, Escape/Home take it back, End confirms", async ({ page }) => {
    await go(page, "slide")
    const knob = page.getByRole("slider", { name: "Slide to wipe" })
    await tab(page, knob)
    await expectFocusRing(page)
    await page.keyboard.press("ArrowRight")
    await expect(knob).toHaveAttribute("aria-valuenow", "25")
    await page.keyboard.press("ArrowUp")
    await expect(knob).toHaveAttribute("aria-valuenow", "50")
    await page.keyboard.press("Escape")
    await expect(knob).toHaveAttribute("aria-valuenow", "0")
    await page.keyboard.press("ArrowRight")
    await page.keyboard.press("Home")
    await expect(knob).toHaveAttribute("aria-valuenow", "0")
    await expect(page.getByTestId("slid")).toHaveText("")
    await page.keyboard.press("End")
    await expect(page.getByTestId("slid")).toHaveText("confirm")
    await tab(page, page.getByTestId("after-slide"))
  })

  test("four ArrowRight presses carry it to the end and confirm", async ({ page }) => {
    await go(page, "slide")
    await tab(page, page.getByRole("slider", { name: "Slide to wipe" }))
    for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowRight")
    await expect(page.getByTestId("slid")).toHaveText("confirm")
  })
})

/* ───────────────────────── LpPasswordStrength ───────────────────────── */

test.describe("LpPasswordStrength", () => {
  test("typing in the field updates the meter and checklist; the meter adds no tab stops; Tab leaves", async ({ page }) => {
    await go(page, "password")
    const input = page.getByLabel("Password", { exact: true })
    await tab(page, input)
    await expectFocusRing(page)
    await page.keyboard.type("Abcdefg1!")
    await expect(page.locator("[data-lp-password-strength]")).toHaveAttribute("data-score", "4")
    await expect(page.locator("[data-lp-password-strength] [role=status]")).not.toHaveText("")
    // The reveal button of the field, then out: the meter itself is not focusable.
    await tabUntil(page, page.getByTestId("after-password"), 3)
    const stops = await page.locator("[data-lp-password-strength] :is(a,button,input,[tabindex])").count()
    expect(stops).toBe(0)
  })
})

/* ───────────────────────── LpGhostInput ───────────────────────── */

test.describe("LpGhostInput", () => {
  test("Tab takes the suggestion and keeps focus; Escape dismisses it and then Tab moves on", async ({ page }) => {
    await go(page, "ghost")
    const input = page.getByRole("textbox", { name: "Query" })
    await tab(page, input)
    await expectFocusRing(page)
    await page.keyboard.type("res")
    await expect(page.locator("[data-lp-ghost]")).toHaveText("tart server")
    await page.keyboard.press("Tab")
    await expect(input).toHaveValue("restart server")
    await expect(input).toBeFocused()
    await page.keyboard.press("Control+a")
    await page.keyboard.type("rel")
    await expect(page.locator("[data-lp-ghost]")).toHaveText("oad config")
    await page.keyboard.press("Escape")
    await expect(page.locator("[data-lp-ghost]")).toHaveCount(0)
    await expect(input).toBeFocused()
    await tab(page, page.getByTestId("after-ghost"))
  })

  test("Ctrl+→ and → each take one word", async ({ page }) => {
    await go(page, "ghost")
    const input = page.getByRole("textbox", { name: "Query" })
    await tab(page, input)
    await page.keyboard.type("resto")
    await expect(page.locator("[data-lp-ghost]")).toHaveText("re backup")
    await page.keyboard.press("Control+ArrowRight")
    await expect(input).toHaveValue("restore")
    await page.keyboard.press("ArrowRight")
    await expect(input).toHaveValue("restore backup")
  })
})

/* ───────────────────────── LpChatComposer ───────────────────────── */

test.describe("LpChatComposer", () => {
  test("Enter sends, Shift+Enter breaks the line; focus stays in the box", async ({ page }) => {
    await go(page, "chat")
    const box = page.getByRole("textbox", { name: "Message" })
    await tab(page, box)
    await expectFocusRing(page)
    await page.keyboard.type("hi")
    await page.keyboard.press("Shift+Enter")
    await page.keyboard.type("there")
    await expect(box).toHaveValue("hi\nthere")
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("messages")).toHaveText("hi\nthere#0")
    await expect(box).toHaveValue("")
    await expect(box).toBeFocused()
  })

  test("attach with the keyboard, remove the chip with the keyboard (focus back to the box), send with the button", async ({ page }) => {
    await go(page, "chat")
    const box = page.getByRole("textbox", { name: "Message" })
    await tab(page, box)
    const attach = page.locator("[data-lp-chat-attach]")
    await tab(page, attach)
    await expectFocusRing(page)
    const chooser = page.waitForEvent("filechooser")
    await page.keyboard.press("Enter")
    await (await chooser).setFiles({ name: "a.txt", mimeType: "text/plain", buffer: Buffer.from("x") })
    await expect(page.getByTestId("files")).toHaveText("a.txt")
    const remove = page.getByRole("button", { name: "Remove a.txt" })
    await tabUntil(page, remove, 3, true)
    await expectFocusRing(page)
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("files")).toHaveText("")
    await expect(box).toBeFocused()
    await page.keyboard.type("yo")
    await tab(page, attach)
    const send = page.locator("[data-lp-chat-send]")
    await tab(page, send)
    await expectFocusRing(page)
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("messages")).toHaveText("yo#0")
    await expect.poll(() => focusedName(page)).not.toBe("<body>")
    await tabUntil(page, page.getByTestId("after-chat"), 4)
  })
})

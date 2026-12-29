import type { Page } from "@playwright/test"
import { expect, sheetLoaded, test } from "./fixtures"

const open = (page: Page, part: string, extra = "") => page.goto(`/tests/browser/?scenario=consumer-asks-135&part=${part}${extra}`)
const PHONE = { width: 390, height: 844 }
const openSheet = async (page: Page, extra = "") => {
  await open(page, "modal", extra)
  await sheetLoaded(page)
  await page.getByRole("button", { name: "Open", exact: true }).click()
}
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
  await openSheet(page)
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

test("sticky scroll pinned on a phone: pictures of different heights do not swap back and forth at rest", async ({ page }) => {
  await page.setViewportSize(PHONE)
  await open(page, "sticky", "&phone&uneven")
  const root = page.locator("[data-test=sticky]")
  await expect(root.locator("[data-part=media]")).toContainText("Create a server")
  const worst = await root.evaluate(async (el) => {
    let most = 0
    const max = document.documentElement.scrollHeight - innerHeight
    for (let top = 0; top <= max; top += 40) {
      const now = () => el.querySelector("[aria-current=step]")?.getAttribute("data-index")
      window.scrollTo({ top, behavior: "instant" })
      let last = now()
      let changes = 0
      const until = performance.now() + 900
      while (performance.now() < until) {
        await new Promise(requestAnimationFrame)
        if (now() !== last) {
          last = now()
          changes++
        }
      }
      most = Math.max(most, changes)
    }
    return most
  })
  expect(worst).toBeLessThanOrEqual(2)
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

for (const group of ["manual", "children", "rows"])
  test(`activation-mode="manual", ${group}: arrows only move the focus, Space and Enter pick`, async ({ page }) => {
    await open(page, "choice")
    const radios = page.locator(`[data-test=${group}]`).getByRole("radio")
    const last = (await radios.count()) - 1
    await radios.first().focus()
    // Held down for a while and tapped: neither picks.
    await page.keyboard.down("ArrowDown")
    await expect(radios.nth(1)).toBeFocused()
    await page.waitForTimeout(80)
    await page.keyboard.up("ArrowDown")
    await expect(radios.first()).toBeChecked()
    await page.keyboard.press("ArrowDown")
    await expect(radios.nth(last)).toBeFocused()
    await page.waitForTimeout(50)
    await expect(radios.first()).toBeChecked()
    await page.keyboard.press("Space")
    await expect(radios.nth(last)).toBeChecked()
    await page.keyboard.press("ArrowUp")
    await expect(radios.nth(1)).toBeFocused()
    await expect(radios.nth(last)).toBeChecked()
    await page.keyboard.press("Enter")
    await expect(radios.nth(1)).toBeChecked()
    await radios.first().click()
    await expect(radios.first()).toBeChecked()
    // One Tab stop, on the picked option again once the focus has left.
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("Tab")
    await expect(page.locator(`[data-test=${group}] :focus`)).toHaveCount(0)
    await page.keyboard.press("Shift+Tab")
    await expect(radios.first()).toBeFocused()
  })

test("radio group: arrows pick without activation-mode", async ({ page }) => {
  await open(page, "choice")
  const radios = page.locator("[data-test=automatic]").getByRole("radio")
  await radios.first().focus()
  await page.keyboard.press("ArrowDown")
  await expect(radios.nth(1)).toBeChecked()
})

test("stepper in a narrow place: the current step has the room for its name", async ({ page }) => {
  await page.setViewportSize(PHONE)
  await open(page, "wizard")
  const labels = page.locator("[data-test=wizard] [data-part=label]")
  const cut = (i: number) => labels.nth(i).evaluate((el) => el.scrollWidth - el.clientWidth)
  const marks = () => page.locator("[data-test=wizard] [data-part=step]").evaluateAll((all) => all.map((el) => Math.round(el.getBoundingClientRect().right)))
  await expect.poll(() => cut(1)).toBeLessThanOrEqual(0)
  expect(Math.max(...(await marks()))).toBeLessThanOrEqual(PHONE.width - 16)
  for (const at of [0, 3]) {
    await page.evaluate((n) => ((window as unknown as { asks: { current: { value: number } } }).asks.current.value = n), at)
    await expect.poll(() => cut(at)).toBeLessThanOrEqual(0)
    await expect.poll(async () => Math.max(...(await marks()))).toBeLessThanOrEqual(PHONE.width - 16)
  }
  // No room even so: the name gives way, not the marks of the others.
  await page.setViewportSize({ width: 250, height: 800 })
  await page.evaluate(() => ((window as unknown as { asks: { current: { value: number } } }).asks.current.value = 1))
  await expect.poll(() => cut(1)).toBeGreaterThan(0)
  await expect.poll(async () => Math.max(...(await marks()))).toBeLessThanOrEqual(250 - 16)
})

test("modal as a sheet: its actions and its classes come along", async ({ page }) => {
  for (const size of [PHONE, { width: 1440, height: 900 }]) {
    await page.setViewportSize(size)
    await openSheet(page, "&dressed")
    const sheet = page.locator("[data-lp-drawer]")
    await expect(sheet).toHaveCount(size === PHONE ? 1 : 0)
    const dialog = page.getByRole("dialog")
    const action = dialog.locator("[data-part=actions] [data-test=action]")
    await expect(action).toBeVisible()
    await action.click()
    const right = async (part: string) => (await dialog.locator(`[data-part=${part}]`).boundingBox())!.x
    expect(await right("actions")).toBeGreaterThan(await right("title"))
    expect(await right("close")).toBeGreaterThan(await right("actions"))
    await expect(dialog.locator("[data-part=title]")).toHaveCSS("text-transform", "uppercase")
    await expect(dialog.locator("[data-part=body]")).toHaveCSS("font-family", /mono/i)
    await expect(dialog.locator("[data-part=footer]")).toHaveCSS("border-top-width", "1px")
    await expect(dialog.locator("[data-part=footer]")).toHaveCSS("justify-content", "flex-start")
  }
  // The panel an app gives its modals describes the card, not the sheet.
  await page.setViewportSize(PHONE)
  await openSheet(page, "&dressed")
  await expect(page.locator("[data-lp-drawer]")).toHaveClass(/border-brand/)
  await expect(page.locator("[data-lp-drawer]")).not.toHaveClass(/rounded-none/)
})

const SHEET_MODULE = "**/modalSheet.ts*"
/** What each frame shows of the overlay: which form, where its panel stands and how opaque it is. */
const watchForm = (page: Page) =>
  page.addInitScript(() => {
    const seen: { at: number; form: string; middle: number; opacity: number }[] = []
    Object.assign(window, { seen })
    const look = () => {
      const panel = document.querySelector<HTMLElement>("[role=dialog]")
      if (panel) {
        const box = panel.getBoundingClientRect()
        seen.push({ at: performance.now(), form: panel.closest("[data-lp-drawer]") ? "sheet" : "dialog", middle: (box.top + box.height / 2) / innerHeight, opacity: Number(getComputedStyle(panel).opacity) })
      } else seen.push({ at: performance.now(), form: "none", middle: 0, opacity: 0 })
      requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
  })
type Seen = { at: number; form: string; middle: number; opacity: number }[]
const seenBy = (page: Page) => page.evaluate(() => (window as unknown as { seen: Seen }).seen)

test("modal as a sheet: when the sheet cannot load it opens as a dialog, closes, and gives focus back", async ({ page }) => {
  await page.setViewportSize(PHONE)
  await page.route(SHEET_MODULE, (route) => route.abort())
  await open(page, "modal")
  const opener = page.getByRole("button", { name: "Open", exact: true })
  const dialog = page.getByRole("dialog")
  for (const way of ["Escape", "button"]) {
    await opener.focus()
    await page.keyboard.press("Enter")
    await expect(dialog).toBeVisible()
    await expect(page.locator("[data-lp-drawer]")).toHaveCount(0)
    await expect.poll(() => dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true)
    if (way === "Escape") await page.keyboard.press("Escape")
    else await dialog.locator("[data-part=close]").click()
    await expect(dialog).toHaveCount(0)
    await expect(opener).toBeFocused()
  }
})

test("modal as a sheet: opened before the sheet arrived it stays a dialog, the next opening is the sheet", async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 844 })
  let arrive = () => {}
  const held = new Promise<void>((resolve) => (arrive = resolve))
  await page.route(SHEET_MODULE, async (route) => {
    await held
    await route.continue()
  })
  await watchForm(page)
  await open(page, "modal")
  // Asked for only now: Firefox holds the page's load event for a module on its way.
  const asked = page.waitForRequest(SHEET_MODULE)
  await page.setViewportSize(PHONE)
  await asked
  const opener = page.getByRole("button", { name: "Open", exact: true })
  const dialog = page.getByRole("dialog")
  await opener.click()
  await expect(dialog).toBeVisible()
  const landed = page.waitForResponse(SHEET_MODULE)
  arrive()
  await landed
  await page.waitForTimeout(400)
  expect(new Set((await seenBy(page)).map((frame) => frame.form))).toEqual(new Set(["none", "dialog"]))
  await page.keyboard.press("Escape")
  await expect(dialog).toHaveCount(0)
  await opener.click()
  await expect(page.locator("[data-lp-drawer]")).toBeVisible()
})

for (const delay of [0, 300, 500])
  test(`modal as a sheet: mounted open with the sheet ${delay} ms away, it never changes its form`, async ({ page }) => {
    await page.setViewportSize(PHONE)
    await page.route(SHEET_MODULE, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, delay))
      await route.continue()
    })
    await watchForm(page)
    await open(page, "modal", "&open")
    await expect(page.getByRole("dialog")).toBeVisible()
    await page.waitForTimeout(delay + 700)
    const frames = await seenBy(page)
    const first = frames.findIndex((frame) => frame.form !== "none")
    const { form } = frames[first]!
    if (delay) expect(form).toBe("dialog")
    expect(frames.slice(first).every((frame) => frame.form === form), JSON.stringify(frames.slice(first))).toBe(true)
    if (form === "dialog") for (const frame of frames.slice(first)) expect(Math.abs(frame.middle - 0.5)).toBeLessThan(0.05)
  })

test("pipeline across on a phone: the row scrolls to its last step, and its edges say there is more", async ({ page }) => {
  await page.setViewportSize(PHONE)
  await open(page, "steps")
  const row = page.locator("[data-test=pipeline]")
  const last = row.locator("[data-part=step]").last()
  await expect(row).toHaveAttribute("data-lp-more-end", "")
  await expect(row).not.toHaveAttribute("data-lp-more-start")
  expect(await row.evaluate((el) => getComputedStyle(el).maskImage || getComputedStyle(el).webkitMaskImage)).toContain("gradient")
  await row.evaluate((el) => el.scrollTo({ left: el.scrollWidth }))
  await expect(last).toBeInViewport({ ratio: 0.99 })
  await expect(row).not.toHaveAttribute("data-lp-more-end")
  await expect(row).toHaveAttribute("data-lp-more-start", "")
  // The keyboard brings a step in too, clear of the fade.
  await row.evaluate((el) => el.scrollTo({ left: 0 }))
  await row.locator("[data-part=step] > [data-part=text]").first().focus()
  await page.keyboard.press("Tab")
  await page.keyboard.press("Tab")
  await expect(last.locator("> [data-part=text]")).toBeFocused()
  await expect(last.locator("> [data-part=text]")).toBeInViewport({ ratio: 0.99 })
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(row).not.toHaveAttribute("data-lp-more-end")
  await expect(row).not.toHaveAttribute("data-lp-more-start")
})

test("table: the header's labels stand on one line, whatever their side, sorting and filter", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, "heads")
  for (const density of ["compact", "comfortable"]) {
    const spread = () =>
      page.locator(`[data-test=${density}] [data-part=headCell]`).evaluateAll((cells) => {
        const bottoms = cells.map((cell) => {
          const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT, (node) => (node.textContent!.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT))
          const range = document.createRange()
          range.selectNodeContents(walker.nextNode()!)
          return range.getBoundingClientRect().bottom
        })
        return Math.max(...bottoms) - Math.min(...bottoms)
      })
    expect(await spread(), density).toBeLessThan(0.6)
    // Sorted, a column shows another icon and may show its place in the order.
    await page.locator(`[data-test=${density}]`).getByRole("button", { name: "Size" }).click()
    await page.locator(`[data-test=${density}]`).getByRole("button", { name: "File" }).click({ modifiers: ["Shift"] })
    expect(await spread(), density).toBeLessThan(0.6)
  }
})

for (const layout of ["table", "list"])
  test(`${layout}: no row is marked until someone stands on it, and Tab still lands on the first`, async ({ page }) => {
    await open(page, "marks", `&${layout}`)
    const rows = page.locator("[data-roving-id]")
    const back = (n: number) => rows.nth(n).evaluate((el) => getComputedStyle(el).backgroundColor)
    await expect(page.locator("[data-roving-id][data-active]")).toHaveCount(0)
    const plain = await back(1)
    expect(await back(0)).toBe(plain)
    const find = page.getByRole("textbox", { name: "Find" })
    await rows.nth(1).focus()
    await page.keyboard.press("ArrowUp")
    await expect(rows.nth(0)).toBeFocused()
    await expect(rows.nth(0)).toHaveAttribute("data-active", "")
    await page.keyboard.press("ArrowDown")
    await expect(rows.nth(1)).toHaveAttribute("data-active", "")
    await expect(page.locator("[data-roving-id][data-active]")).toHaveCount(1)
    // Its row filtered away, the Tab stop falls back to the first one; the mark does not.
    const first = (await rows.nth(0).getAttribute("data-roving-id"))!
    await find.fill(first)
    await expect(rows).toHaveCount(1)
    await expect(page.locator("[data-roving-id][data-active]")).toHaveCount(0)
    await expect(rows.nth(0)).toHaveAttribute("tabindex", "0")
  })

test("segmented, block: the shares are equal on a phone, a long label gives way to a short one", async ({ page }) => {
  await page.setViewportSize(PHONE)
  await open(page, "shares")
  for (const bar of await page.locator("[data-shares]").all())
    await expect.poll(async () => {
      const widths = await bar.locator("[data-pill-key]").evaluateAll((all) => all.map((el) => el.getBoundingClientRect().width))
      return Math.max(...widths) - Math.min(...widths)
    }).toBeLessThan(1)
})

const LAYERS = [
  ["modal", "", "[role=dialog]"],
  ["sheet", "", "[role=dialog]"],
  ["drawer", "&side=right", "[data-lp-drawer]"],
  ["drawer", "&side=top", "[data-lp-drawer]"],
  ["drawer", "&side=bottom&full", "[data-lp-drawer]"],
  ["drawer", "&side=bottom&fit", "[data-lp-drawer]"],
  ["drawer", "&side=bottom&snaps", "[data-lp-drawer]"],
  ["palette", "", "[role=dialog]"],
  ["lightbox", "", "[role=dialog]"],
] as const

for (const [over, extra, panel] of LAYERS)
  for (const size of [PHONE, { width: 1440, height: 900 }])
    test(`window bar, ${size.width}px: ${over}${extra} and its scrim begin under it, its buttons work`, async ({ page }) => {
      await page.setViewportSize(size)
      await open(page, "window", `&over=${over}${extra}&open`)
      const dialog = page.locator(panel).first()
      await expect(dialog).toBeVisible()
      if (extra.includes("snaps")) await page.locator("[data-part=handle]").click()
      const top = async () => (await dialog.boundingBox())!.y
      const exact = extra.includes("right") || extra.includes("top") || extra.includes("full") || extra.includes("snaps") || over === "lightbox"
      await expect.poll(async () => (exact ? Math.round(await top()) === 40 : (await top()) >= 40)).toBe(true)
      await expect.poll(async () => { const box = (await dialog.boundingBox())!; return box.y + box.height }).toBeLessThanOrEqual(size.height + 1)
      expect((await page.locator(".lp-scrim").first().boundingBox())!.y).toBe(40)
      await page.locator("[data-test=minimise]").click()
      await expect(page.locator("[data-test=presses]")).toHaveText("1")
      await page.waitForTimeout(400)
      await expect(dialog).toBeVisible()
    })

test("no window bar: the scrim and a full sheet still cover the window", async ({ page }) => {
  await page.setViewportSize(PHONE)
  await open(page, "window", "&over=drawer&full&open&bar=0px")
  await expect.poll(async () => Math.round((await page.locator("[data-lp-drawer]").boundingBox())!.y)).toBe(0)
  expect((await page.locator(".lp-scrim").first().boundingBox())!.y).toBe(0)
})

for (const [over, panel] of [["modal", "[role=dialog]"], ["drawer", "[data-lp-drawer]"]] as const)
  test(`data-lp-no-backdrop: ${over} opens without any backdrop filter`, async ({ page }) => {
    await open(page, "window", `&over=${over}&open`)
    const blurred = () => page.evaluate(() => [...document.querySelectorAll("body *")].filter((el) => {
      const style = getComputedStyle(el)
      return /blur/.test(style.backdropFilter || style.getPropertyValue("-webkit-backdrop-filter"))
    }).length)
    await expect(page.locator(panel)).toBeVisible()
    // The Linux WebKit is flagged on start: it blurs nothing.
    await page.evaluate(() => document.documentElement.removeAttribute("data-lp-no-backdrop"))
    await expect.poll(blurred).toBeGreaterThan(0)
    await page.evaluate(() => document.documentElement.setAttribute("data-lp-no-backdrop", ""))
    await expect.poll(blurred).toBe(0)
  })

test("otp input: a label of its own names the cells as one group and focuses the first", async ({ page }) => {
  await open(page, "code")
  const own = page.getByRole("group", { name: "Code from the app" })
  await expect(own).toHaveAccessibleName(/^Code from the app/)
  await expect(own.getByRole("textbox")).toHaveCount(6)
  await expect(own.getByRole("textbox").first()).toHaveAccessibleDescription("It changes every 30 seconds")
  await page.getByText("Code from the app").click()
  await expect(own.getByRole("textbox").first()).toBeFocused()
  await expect(page.getByRole("group", { name: "Backup code" }).getByRole("textbox")).toHaveCount(8)
  await expect(page.getByRole("group", { name: "Unseen name" }).getByRole("textbox")).toHaveCount(6)
})

test("modal as a sheet on a phone is as tall as its content, the footer's button in view", async ({ page }) => {
  await page.setViewportSize(PHONE)
  await openSheet(page)
  const sheet = page.locator("[data-lp-drawer]")
  await expect.poll(async () => (await sheet.boundingBox())!.height).toBeGreaterThan(PHONE.height * 0.9)
  await expect(page.locator("[data-test=next]")).toBeInViewport({ ratio: 1 })
})

type Asks = { asks: { step: { value: number }; setSystem: (first: boolean) => void } }

for (const [name, extra] of [["", ""], [", a step", "&slide"], [", motion off", "&still"], [", content drawn a moment later", "&late=30"]] as const)
  test(`swap${name}: a scrolled page keeps its place when the content changes`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 500 })
    await open(page, "swap", extra)
    await page.evaluate(() => window.scrollTo(0, 600))
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(600)
    const lowest = await page.evaluate(async () => {
      let low = window.scrollY
      ;(window as unknown as Asks).asks.step.value = 2
      const end = performance.now() + 900
      while (performance.now() < end) {
        await new Promise((done) => requestAnimationFrame(done))
        low = Math.min(low, window.scrollY)
      }
      return low
    })
    await expect(page.getByText("Section 2")).toBeVisible()
    expect(lowest).toBe(600)
  })

test("swap: shorter content takes a scrolled page along with the easing box, not in one jump", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 500 })
  await open(page, "swap", "&shrink")
  await page.evaluate(() => window.scrollTo(0, 9999))
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(700)
  const seen = await page.evaluate(async () => {
    const at = new Set<number>()
    ;(window as unknown as Asks).asks.step.value = 2
    const end = performance.now() + 900
    while (performance.now() < end) {
      await new Promise((done) => requestAnimationFrame(done))
      at.add(Math.round(window.scrollY))
    }
    return [...at]
  })
  expect(seen.length).toBeGreaterThan(3)
  await expect(page.getByText("Section 2")).toBeVisible()
})

test("setSystem with the theme the page already wears plays no reveal, a real change does", async ({ page, browserName }) => {
  test.skip(browserName === "firefox", "older Firefox has no view transitions")
  await page.addInitScript(() => {
    const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown }
    const real = doc.startViewTransition?.bind(doc)
    if (!real) return
    doc.startViewTransition = (cb) => {
      document.documentElement.dataset.reveals = String(Number(document.documentElement.dataset.reveals ?? 0) + 1)
      return real(cb)
    }
  })
  await page.emulateMedia({ colorScheme: "dark" })
  await open(page, "theme")
  const set = (first: boolean) => page.evaluate((v) => (window as unknown as Asks).asks.setSystem(v), first)
  const reveals = () => page.evaluate(() => Number(document.documentElement.dataset.reveals ?? 0))
  await set(true)
  expect(await reveals()).toBe(0)
  await set(false)
  expect(await reveals()).toBe(1)
})

test("copy button: with a label of its own it raises no tip that repeats it", async ({ page }) => {
  await open(page, "theme")
  await page.getByRole("button", { name: "Copy", exact: true }).hover()
  await expect(page.locator("[data-lp-tooltip]")).toHaveCount(1)
  await page.mouse.move(700, 600)
  await expect(page.locator("[data-lp-tooltip]")).toHaveCount(0)
  await page.getByRole("button", { name: "Copy the key" }).hover()
  await page.waitForTimeout(700)
  await expect(page.locator("[data-lp-tooltip]")).toHaveCount(0)
})

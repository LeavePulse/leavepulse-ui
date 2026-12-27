import { expect, sheetLoaded, test } from "./fixtures"
import type { Page } from "@playwright/test"

const open = async (page: Page, query = "") => {
  await page.goto(`/tests/browser/?scenario=focus-policy${query}`)
  if (query.includes("drawer")) await sheetLoaded(page)
}
const log = (page: Page) => page.getByTestId("log")
const active = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null
    return {
      tag: el?.tagName ?? "",
      text: (el?.textContent ?? "").trim(),
      part: el?.getAttribute("data-part") ?? "",
      role: el?.getAttribute("role") ?? "",
      close: !!el?.closest("[data-lp-dialog-close], [data-part='close']"),
      test: el?.getAttribute("data-test") ?? "",
    }
  })

test.describe("confirm", () => {
  test("opens on the confirm button, Enter confirms, focus goes back to the opener", async ({ page }) => {
    await open(page)
    await page.locator("[data-test=ask]").click()
    const confirmButton = page.getByRole("alertdialog").locator("[data-part=confirm]")
    await expect(confirmButton).toBeFocused()
    await page.keyboard.press("Enter")
    await expect(log(page)).toHaveText("plain:true")
    await expect(page.locator("[data-test=ask]")).toBeFocused()
  })

  test("requireText: opens on the field, Enter does nothing until the text matches", async ({ page }) => {
    await open(page)
    await page.locator("[data-test=ask-typed]").click()
    const field = page.getByRole("alertdialog").locator("[data-part=requireInput] input, input[data-part=requireInput]").first()
    await expect(field).toBeFocused()
    await page.keyboard.press("Enter")
    await page.keyboard.type("delete m")
    await page.keyboard.press("Enter")
    await page.waitForTimeout(300)
    await expect(log(page)).toHaveText("")
    await expect(page.getByRole("alertdialog")).toBeVisible()
    await page.keyboard.type("e")
    await page.keyboard.press("Enter")
    await expect(log(page)).toHaveText("typed:true")
  })

  test("hold: a short Enter only says to hold, a held one confirms", async ({ page }) => {
    await open(page)
    await page.locator("[data-test=ask-hold]").click()
    await expect(page.getByRole("alertdialog").locator("[data-part=confirm]")).toBeFocused()
    await page.keyboard.press("Enter")
    await page.waitForTimeout(400)
    await expect(log(page)).toHaveText("")
    await page.keyboard.down("Enter")
    await page.waitForTimeout(1300)
    await page.keyboard.up("Enter")
    await expect(log(page)).toHaveText("hold:true")
  })
})

test.describe("forms", () => {
  test("a new form opens on its first field; Enter there creates, Enter in a textarea is a new line, Ctrl+Enter creates", async ({ page }) => {
    await open(page)
    await page.locator("[data-test=create]").click()
    await expect(page.getByLabel("Name")).toBeFocused()
    await page.keyboard.type("Zed")
    await page.keyboard.press("Tab")
    await expect(page.getByLabel("Note")).toBeFocused()
    await page.keyboard.type("one")
    await page.keyboard.press("Enter")
    await page.keyboard.type("two")
    await expect(log(page)).toHaveText("")
    await page.keyboard.press("ControlOrMeta+Enter")
    await expect(log(page)).toHaveText("created:Zed|one\ntwo")
  })

  test("Enter in a one-line field presses the primary action", async ({ page }) => {
    await open(page)
    await page.locator("[data-test=create]").click()
    await page.keyboard.type("Quick")
    await page.keyboard.press("Enter")
    await expect(log(page)).toHaveText("created:Quick|")
    await expect(page.locator("[data-test=create]")).toBeFocused()
  })

  test("a form being edited opens on the dialog itself, and Tab starts at its first field", async ({ page }) => {
    await open(page)
    await page.locator("[data-test=edit]").click()
    const dialog = page.getByRole("dialog")
    await expect(dialog).toBeFocused()
    await page.keyboard.press("Tab")
    await expect(page.getByLabel("Name")).toBeFocused()
  })

  test("a drawer follows the same policy", async ({ page }) => {
    await open(page)
    await page.locator("[data-test=sheet]").click()
    await expect(page.getByLabel("Sheet name")).toBeFocused()
    await page.keyboard.type("S1")
    await page.keyboard.press("Enter")
    await expect(log(page)).toHaveText("sheet:S1")
    await expect(page.locator("[data-test=sheet]")).toBeFocused()
  })
})

test("a view with actions in the footer opens on the dialog, not on its content or the close button", async ({ page }) => {
  await open(page)
  await page.locator("[data-test=view]").click()
  await expect(page.getByRole("dialog")).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(page.locator("[data-test=view]")).toBeFocused()
})

test("the close button never takes the initial focus", async ({ page }) => {
  await open(page)
  for (const opener of ["ask", "ask-typed", "create", "edit", "view", "sheet"]) {
    await page.locator(`[data-test=${opener}]`).click()
    await page.waitForTimeout(250)
    expect((await active(page)).close, opener).toBe(false)
    await page.keyboard.press("Escape")
    await expect(page.locator(`[data-test=${opener}]`)).toBeFocused()
  }
})

test("a searchable select draws one ring, on its shell", async ({ page }) => {
  await open(page)
  await page.locator("[data-test=palette]").focus()
  await page.keyboard.press("Tab")
  const trigger = page.locator("[data-test-select] button[tabindex='0']")
  await expect(trigger).toBeFocused()
  const rings = await trigger.evaluate((el) => {
    const ring = (node: Element) => {
      const style = getComputedStyle(node)
      return (style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0) || style.boxShadow !== "none"
    }
    const shell = el.closest("[data-lp-ring-owner]")!
    return { inner: ring(el), shell: ring(shell) }
  })
  expect(rings).toEqual({ inner: false, shell: true })
  await page.keyboard.press("Enter")
  const search = page.getByRole("combobox", { name: "Search" }).or(page.locator("[data-part=search] input"))
  await expect(search.first()).toBeFocused()
  const searchRing = await search.first().evaluate((el) => getComputedStyle(el).boxShadow !== "none" || getComputedStyle(el).outlineStyle !== "none")
  expect(searchRing).toBe(false)
})

/*
 * Every frame of a close, sampled: whatever window is on screen is whole. The
 * fixture clears the view's data in the same tick it closes it, which used to
 * leave the footer alone on screen for the exit.
 */
async function sampleClose(page: Page, close: () => Promise<void>) {
  await page.evaluate(() => {
    const frames: { panels: number; footerOnly: number; headless: number }[] = []
    const w = window as unknown as { __frames: typeof frames; __sampling: boolean }
    w.__frames = frames
    w.__sampling = true
    const seen = (el: Element) => {
      if (!(el as HTMLElement).checkVisibility({ visibilityProperty: true, opacityProperty: true })) return false
      const box = el.getBoundingClientRect()
      return box.width > 0 && box.height > 0
    }
    const tick = () => {
      if (!w.__sampling) return
      const panels = [...document.querySelectorAll("[data-lp-modal], [data-lp-drawer]")].filter(seen)
      let footerOnly = 0
      let headless = 0
      for (const panel of panels) {
        const header = panel.querySelector("[data-part=header]")
        const footer = panel.querySelector("[data-part=footer]")
        if (!header || !seen(header)) headless++
        if (footer && seen(footer) && (!header || !seen(header))) footerOnly++
      }
      frames.push({ panels: panels.length, footerOnly, headless })
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
  await close()
  await page.waitForTimeout(800)
  return page.evaluate(() => {
    const w = window as unknown as { __frames: { panels: number; footerOnly: number; headless: number }[]; __sampling: boolean }
    w.__sampling = false
    return w.__frames
  })
}

for (const look of ["", "soft", "pixel"]) {
  for (const drawer of [false, true]) {
    test(`a closing window leaves in one piece (look ${look || "default"}${drawer ? ", as a drawer" : ""})`, { tag: "@timing" }, async ({ page }) => {
      const query = [look && `look=${look}`, drawer && "drawer"].filter(Boolean).join("&")
      await open(page, query ? `&${query}` : "")
      const paths: [string, () => Promise<void>][] = [
        ["escape", () => page.keyboard.press("Escape")],
        ["footer", () => page.locator("[data-test-close-footer]").last().click()],
        ["cross", () => page.locator("[data-part=close]").last().click()],
      ]
      for (const [name, close] of paths) {
        await page.locator("[data-test=view]").click()
        await expect(page.getByText("Write the report").first()).toBeVisible()
        await page.waitForTimeout(400)
        const frames = await sampleClose(page, close)
        expect(frames.length, name).toBeGreaterThan(3)
        expect(frames.filter((f) => f.footerOnly || f.headless), name).toEqual([])
        expect(frames.at(-1)?.panels, name).toBe(0)
        await expect(page.locator("[data-lp-exit-ghost]")).toHaveCount(0)
      }
    })
  }
}

test("the modal and the command palette share one way in and out", async ({ page }) => {
  await open(page)
  const motion = async (selector: string) => {
    const el = page.locator(selector).first()
    await expect(el).toBeVisible()
    return el.evaluate((node) => getComputedStyle(node).animationName)
  }
  await page.locator("[data-test=edit]").click()
  const modalIn = await motion("[role=dialog]")
  await page.keyboard.press("Escape")
  await page.waitForTimeout(400)
  await page.locator("[data-test=palette]").click()
  const paletteIn = await motion("[data-lp-command-palette]")
  expect(modalIn).toBe("rise-in")
  expect(paletteIn).toBe(modalIn)
})

test("a fold that is opening follows content that grows under it, without clipping it", async ({ page }) => {
  await open(page)
  await page.locator("[data-test-disclosure] button").first().click()
  const samples = await page.evaluate(
    () =>
      new Promise<{ t: number; box: number; content: number }[]>((resolve) => {
        const out: { t: number; box: number; content: number }[] = []
        const start = performance.now()
        const tick = () => {
          const late = document.querySelector<HTMLElement>("[data-test-late]")
          const id = document.querySelector("[data-test-disclosure] [aria-controls]")?.getAttribute("aria-controls")
          const box = id ? document.getElementById(id) : null
          if (late && box) out.push({ t: performance.now() - start, box: box.getBoundingClientRect().height, content: late.getBoundingClientRect().height })
          if (performance.now() - start < 1500) requestAnimationFrame(tick)
          else resolve(out)
        }
        requestAnimationFrame(tick)
      }),
  )
  const grown = samples.find((s) => s.content >= 320)
  expect(grown, "the content grew").toBeTruthy()
  const motion = 500
  const caught = samples.find((s) => s.t >= grown!.t && s.box >= s.content - 1)
  expect(caught, "the box reached the content").toBeTruthy()
  expect(caught!.t - grown!.t).toBeLessThanOrEqual(motion)
  // From the moment it grew, the box moves toward it frame by frame: no stall at the old height.
  const after = samples.filter((s) => s.t > grown!.t + 50 && s.t < caught!.t)
  for (let i = 1; i < after.length; i++) expect(after[i]!.box).toBeGreaterThanOrEqual(after[i - 1]!.box - 0.5)
  expect(after.some((s) => s.box > 60) || after.length === 0).toBe(true)
})

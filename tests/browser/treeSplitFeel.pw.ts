import type { Page } from "@playwright/test"
import { expect, settledBox, test } from "./fixtures"

const tree = (extra = "") => `/tests/browser/?scenario=tree-split&part=tree${extra}`
const split = "/tests/browser/?scenario=tree-split&part=split"
const row = (page: Page, id: string) => page.locator(`[data-node-id="${id}"]`)
const glide = (page: Page) => page.locator("[data-tree-glide]")
/* The branch (role="group") under a folder row. */
const branchOf = (page: Page, id: string) => row(page, id).locator("xpath=ancestor::li[1]").locator(':scope [role="group"]').first()

/* Where the highlight sits against the row it should cover, in px (0 = on it). */
async function glideOffset(page: Page, id: string) {
  const g = (await glide(page).boundingBox())!
  const r = (await row(page, id).boundingBox())!
  return Math.abs(g.y - r.y)
}

test.describe("file tree feel", () => {
  test("levels step 22px by default, and as much as `indent` says", async ({ page }) => {
    await page.goto(tree())
    await expect(row(page, "src/a.ts")).toHaveCSS("padding-left", "28px")
    await expect(row(page, "src/lib")).toHaveCSS("padding-left", "28px")
    await page.goto(tree("&indent=30"))
    await expect(row(page, "src/a.ts")).toHaveCSS("padding-left", "36px")
  })

  test("an open folder hangs a guide under its chevron; the branch holding the selection brightens it", async ({ page }) => {
    await page.goto(tree())
    const branch = branchOf(page, "src")
    const guide = branch.locator(":scope > [data-guide]")
    await expect(guide).toHaveCount(1)
    await expect(guide).toHaveCSS("left", "14px")
    await expect(guide).not.toHaveAttribute("data-active", "")
    const rest = await guide.evaluate((el) => getComputedStyle(el).backgroundColor)

    await row(page, "src/a.ts").click()
    await expect(guide).toHaveAttribute("data-active", "")
    await expect.poll(() => guide.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe(rest)

    // A closed folder has no branch, so no guide.
    await expect(page.locator('[data-node-id="src/lib"]')).toHaveAttribute("aria-expanded", "false")
    expect(await page.locator("[data-guide]").count()).toBe(2)
  })

  test("one highlight for the selection, gliding from row to row on a spring", async ({ page }) => {
    await page.goto(tree())
    await expect(glide(page)).toHaveCount(1)
    await expect(glide(page)).toHaveCSS("opacity", "0")
    await row(page, "src/a.ts").click()
    await expect(glide(page)).toHaveCSS("opacity", "1")
    await expect.poll(() => glideOffset(page, "src/a.ts")).toBeLessThan(1)
    // The selected row paints no background of its own: the highlight is it.
    await expect(row(page, "src/a.ts")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")

    // Far away, then sample the travel: it passes through rows between, it does not jump.
    // Clicked in the page and sampled from the same frame: a slow round trip would miss the travel.
    const samples = await page.evaluate(
      () =>
        new Promise<number[]>((resolve) => {
          const el = document.querySelector("[data-tree-glide]") as HTMLElement
          ;(document.querySelector('[data-node-id="docs/guide.md"]') as HTMLElement).click()
          const ys: number[] = []
          const tick = () => {
            ys.push(el.getBoundingClientRect().y)
            if (ys.length < 30) requestAnimationFrame(tick)
            else resolve(ys)
          }
          requestAnimationFrame(tick)
        }),
    )
    const a = (await row(page, "src/a.ts").boundingBox())!.y
    const b = (await row(page, "docs/guide.md").boundingBox())!.y
    const [from, to] = [Math.min(a, b), Math.max(a, b)]
    expect(samples.some((y) => y > from + 4 && y < to - 4), `glide samples ${samples.join(",")}`).toBe(true)
    await expect.poll(() => glideOffset(page, "docs/guide.md")).toBeLessThan(1)
  })

  test("the highlight follows its row when a folder above it folds, and fades when its row is hidden", async ({ page }) => {
    await page.goto(tree())
    await row(page, "src/a.ts").click()
    await expect.poll(() => glideOffset(page, "src/a.ts")).toBeLessThan(1)
    const before = (await row(page, "src/a.ts").boundingBox())!.y
    // docs sorts above src: folding it lifts a.ts by a row, and the highlight goes with it.
    await row(page, "docs").locator("> span").first().click()
    await expect(row(page, "docs/guide.md")).toHaveCount(0)
    await expect.poll(async () => (await row(page, "src/a.ts").boundingBox())!.y).toBeLessThan(before - 20)
    await expect.poll(() => glideOffset(page, "src/a.ts")).toBeLessThan(1)
    await row(page, "src").locator("> span").first().click()
    await expect(glide(page)).toHaveCSS("opacity", "0")
  })

  test("a folder slides open beneath itself, its rows rising in one after another", async ({ page }) => {
    await page.goto(tree())
    const heights = await page.evaluate(
      () =>
        new Promise<number[]>((resolve) => {
          ;(document.querySelector('[data-node-id="src/lib"] > span') as HTMLElement).click()
          const out: number[] = []
          const tick = () => {
            const branch = document.querySelector('[data-node-id="src/lib"]')?.closest("li")?.querySelector('[role="group"]')
            out.push(branch?.parentElement?.getBoundingClientRect().height ?? -1)
            if (out.length < 12) requestAnimationFrame(tick)
            else resolve(out)
          }
          tick()
        }),
    )
    const final = heights.at(-1)!
    expect(heights.some((h) => h > 0 && h < final - 1), `heights ${heights.join(",")}`).toBe(true)
    await expect(row(page, "src/lib/c.ts").locator("xpath=ancestor::li[1]")).toHaveCSS("animation-name", "tree-row-in")

    // Siblings stagger: the second row starts later than the first.
    await page.locator('[data-node-id="src"]').locator("> span").first().click()
    await expect(row(page, "src/a.ts")).toHaveCount(0)
    await page.locator('[data-node-id="src"]').locator("> span").first().click()
    const delays = await branchOf(page, "src").locator(":scope > li").evaluateAll((items) => items.map((li) => getComputedStyle(li).animationDelay))
    expect(delays.slice(0, 2)).toEqual(["0s", "0.018s"])
  })

  test("the keyboard still walks the tree and carries the highlight", async ({ page }) => {
    await page.goto(tree())
    // Sorted: docs, guide.md, src, lib, a.ts …
    await row(page, "docs").focus()
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("ArrowDown")
    await expect(row(page, "src")).toBeFocused()
    await page.keyboard.press("ArrowDown")
    await expect(row(page, "src/lib")).toBeFocused()
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("Enter")
    await expect(page.getByRole("status", { name: "Selected" })).toHaveText("src/a.ts")
    await expect.poll(() => glideOffset(page, "src/a.ts")).toBeLessThan(1)
    await page.keyboard.press("ArrowLeft")
    await expect(row(page, "src")).toBeFocused()
    await page.keyboard.press("ArrowLeft")
    await expect(row(page, "src/a.ts")).toHaveCount(0)
  })

  test("reduced motion: the highlight lands at once", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.goto(tree())
    await row(page, "src/a.ts").click()
    await row(page, "docs/guide.md").click()
    const offset = await page.evaluate(
      () =>
        new Promise<number>((resolve) =>
          requestAnimationFrame(() => {
            const g = document.querySelector("[data-tree-glide]")!.getBoundingClientRect()
            const r = document.querySelector('[data-node-id="docs/guide.md"]')!.getBoundingClientRect()
            resolve(Math.abs(g.y - r.y))
          }),
        ),
    )
    expect(offset).toBeLessThan(1)
  })
})

test.describe("split pane feel", () => {
  async function dragTo(page: Page, shares: number[], hold?: (share: number) => Promise<void>) {
    const divider = page.getByRole("separator", { name: "Resize panes" })
    const root = await settledBox(page.locator("[data-lp-split-pane]"))
    const d = (await divider.boundingBox())!
    await page.mouse.move(d.x + d.width / 2, d.y + d.height / 2)
    await page.mouse.down()
    for (const share of shares) {
      await page.mouse.move(root.x + (root.width * share) / 100, d.y + 20, { steps: 6 })
      await hold?.(share)
    }
    await page.mouse.up()
  }
  const value = (page: Page) => page.getByRole("status", { name: "Split" })
  const share = async (page: Page) => Number(await value(page).textContent())

  test("the pane resists near its minimum: it gives less than the hand asks and never passes min", async ({ page }) => {
    await page.goto(split)
    const seen: Record<number, number> = {}
    await dragTo(page, [26, 22, 14], async (at) => {
      seen[at] = await share(page)
      if (at === 14) await expect(page.locator("[data-lp-split-pane]")).toHaveAttribute("data-resisting", "")
    })
    // 20 + 8·e^(-(28 - at)/8): the further in, the less it gives.
    expect(seen[26]).toBeGreaterThan(26)
    expect(seen[22]).toBeGreaterThan(23)
    expect(seen[14]).toBeGreaterThanOrEqual(20)
    expect(seen[14]).toBeLessThan(22)
    expect(seen[22] - seen[14]).toBeLessThan(22 - 14)
    await expect(page.locator("[data-lp-split-pane]")).not.toHaveAttribute("data-resisting", "")
  })

  test("pulled past half its minimum it folds on a spring, and dragging back out unfolds it", async ({ page }) => {
    await page.goto(split)
    const pane = page.locator("[data-lp-split-start]")
    await dragTo(page, [5], async () => {
      await expect(value(page)).toHaveText("0")
      await expect(page.locator("[data-lp-split-pane]")).toHaveAttribute("data-collapsed", "")
      // It travels shut rather than vanishing.
      await expect.poll(async () => (await pane.boundingBox())?.width ?? 0).toBeLessThan(1)
    })
    await expect(pane).toHaveAttribute("inert", "")

    await dragTo(page, [3, 40], async (at) => {
      if (at === 40) {
        await expect(value(page)).toHaveText("40")
        await expect(page.locator("[data-lp-split-pane]")).not.toHaveAttribute("data-collapsed", "")
      }
    })
    await expect.poll(async () => Math.round(((await pane.boundingBox())!.width / 600) * 100)).toBe(40)
  })

  test("a fold is animated: the width passes through the middle and never rebounds", async ({ page }) => {
    await page.goto(split)
    const divider = page.getByRole("separator", { name: "Resize panes" })
    await divider.focus()
    await page.keyboard.press("Enter")
    const widths = await page.evaluate(
      () =>
        new Promise<number[]>((resolve) => {
          const el = document.querySelector("[data-lp-split-start]")!
          const out: number[] = []
          const tick = () => {
            out.push(el.getBoundingClientRect().width)
            if (out.length < 50) requestAnimationFrame(tick)
            else resolve(out)
          }
          tick()
        }),
    )
    expect(widths.some((w) => w > 20 && w < 220), `widths ${widths.join(",")}`).toBe(true)
    // It lands shut against the wall: no frame grows again, no rebound off zero.
    expect(widths.every((w, i) => i === 0 || w <= widths[i - 1]! + 0.5), `widths ${widths.join(",")}`).toBe(true)
    await expect(value(page)).toHaveText("0")
  })

  test("the keyboard still steps, folds at the minimum and comes back", async ({ page }) => {
    await page.goto(split)
    const divider = page.getByRole("separator", { name: "Resize panes" })
    await divider.focus()
    await page.keyboard.press("ArrowLeft")
    await expect(value(page)).toHaveText("38")
    await page.keyboard.press("Shift+ArrowLeft")
    await page.keyboard.press("Shift+ArrowLeft")
    await expect(value(page)).toHaveText("20")
    await page.keyboard.press("ArrowLeft")
    await expect(value(page)).toHaveText("0")
    await page.keyboard.press("Enter")
    await expect(value(page)).toHaveText("20")
    await expect(divider).toBeFocused()
  })

  test("reduced motion: a fold lands at once", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.goto(split)
    const divider = page.getByRole("separator", { name: "Resize panes" })
    await divider.focus()
    await expect(divider).toBeFocused()
    await page.keyboard.press("Enter")
    await expect(value(page)).toHaveText("0")
    const width = await page.evaluate(
      () => new Promise<number>((resolve) => requestAnimationFrame(() => resolve(document.querySelector("[data-lp-split-start]")!.getBoundingClientRect().width))),
    )
    expect(width).toBeLessThan(1)
  })
})

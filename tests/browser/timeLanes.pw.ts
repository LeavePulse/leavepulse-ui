import type { Page } from "@playwright/test"
import type { Ref } from "vue"
import type { TimeLane } from "../../src"
import { expect, test } from "./fixtures"

declare const lanes: Ref<TimeLane[]>
declare const active: Ref<string | number | null>

const open = (page: Page, query = "") => page.goto(`/tests/browser/?scenario=time-lanes${query}`)
const item = (page: Page, id: string) => page.locator(`[data-item="${id}"]`)
const box = async (page: Page, id: string) => (await item(page, id).boundingBox())!

test("items stand where their times are, and overlapping ones do not cover each other", async ({ page }) => {
  await open(page)
  const track = (await page.locator("[data-part=track]").first().boundingBox())!
  const x = (min: number) => track.x + (track.width * (min + 50)) / 90
  const run = await box(page, "run")
  expect(run.x).toBeCloseTo(x(-12), 0)
  expect(run.x + run.width).toBeCloseTo(x(12), 0)
  const fill = (await item(page, "run").locator("[data-part=fill]").boundingBox())!
  expect(fill.x + fill.width).toBeCloseTo(x(0), 0)
  // One with no end reaches the present, one from before the window begins at its edge, one all outside is not drawn.
  const going = await box(page, "open")
  expect(going.x + going.width).toBeCloseTo(x(0), 0)
  expect((await box(page, "early")).x).toBeCloseTo(track.x, 0)
  await expect(item(page, "gone")).toHaveCount(0)
  const beside = await box(page, "over")
  expect(beside.y).toBeGreaterThanOrEqual(going.y + going.height)
})

test("the axis has round times of the app's zone, none under the present one", async ({ page }) => {
  await open(page)
  const jobs = page.getByTestId("jobs")
  await expect(jobs.locator("[data-part=now]")).toHaveText("14:32")
  const words = await jobs.locator("[data-part=mark]").allTextContents()
  expect(words.length).toBeGreaterThan(2)
  for (const word of words) expect(word).toMatch(/^1[345]:(00|10|15|20|30|40|45|50)$/)
  await expect(page.getByTestId("rota").locator("[data-part=mark]").first()).toHaveText(/^\d+ Dec$/)
})

test("one Tab stop: arrows walk a lane and go to the nearest item of the next", async ({ page }) => {
  await open(page)
  await page.keyboard.press("Tab")
  await expect(item(page, "early")).toBeFocused()
  await page.keyboard.press("ArrowRight")
  await page.keyboard.press("ArrowRight")
  await expect(item(page, "run")).toBeFocused()
  expect(await page.evaluate(() => active.value)).toBe("run")
  await page.keyboard.press("ArrowDown")
  await expect(item(page, "over")).toBeFocused()
  // Past a lane with nothing on it.
  await page.keyboard.press("ArrowDown")
  await expect(item(page, "block")).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(page.getByTestId("picked")).toHaveText("shut/block")
  await page.keyboard.press("Tab")
  await expect(page.getByTestId("rota").locator("[data-item]:focus")).toHaveCount(1)
})

test("right to left, the arrows follow the eye", async ({ page }) => {
  await open(page, "&rtl")
  await page.keyboard.press("Tab")
  await page.keyboard.press("ArrowLeft")
  await expect(item(page, "failed")).toBeFocused()
  expect((await box(page, "failed")).x).toBeLessThan((await box(page, "early")).x)
})

test("an item says its name, time and note, and is lit from outside", async ({ page }) => {
  await open(page)
  await expect(item(page, "failed")).toHaveAccessibleName(/^Sign-in tests, 14:05.14:18, 2 of 214 failed$/)
  await item(page, "failed").hover()
  await expect(page.locator("[data-part=tip]").first()).toContainText("2 of 214 failed")
  await page.mouse.move(5, 5)
  await page.evaluate(() => void (active.value = "next"))
  await expect(item(page, "next")).toHaveAttribute("data-active", "")
})

test("an item that comes and goes does not take the others with it", async ({ page }) => {
  await open(page)
  await page.evaluate(() => {
    lanes.value[2]!.items.push({ id: "new", label: "New", start: Date.UTC(2026, 11, 30, 14, 40), end: Date.UTC(2026, 11, 30, 14, 55) })
    lanes.value[0]!.items = lanes.value[0]!.items.filter((i) => i.id !== "failed")
  })
  await expect(item(page, "new")).toBeVisible()
  await expect(item(page, "failed")).toHaveCount(0)
  await expect(item(page, "run")).toBeVisible()
})

test("narrow, the names stand over the lanes and nothing sticks out", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await open(page)
  const name = (await page.locator("[data-part=name]").first().boundingBox())!
  const track = (await page.locator("[data-part=track]").first().boundingBox())!
  expect(track.y).toBeGreaterThanOrEqual(name.y + name.height - 1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
})

test("an item with no end fades out past the present, and never past the lane", async ({ page }) => {
  for (const query of ["", "&rtl"]) {
    await open(page, query)
    const tail = await item(page, "open").evaluate((el) => {
      const style = getComputedStyle(el, "::after")
      return { width: parseFloat(style.width), mask: style.maskImage || style.webkitMaskImage }
    })
    expect(tail.width).toBeGreaterThan(40)
    expect(tail.mask).toContain("gradient")
    expect(await item(page, "run").evaluate((el) => getComputedStyle(el, "::after").content)).toMatch(/none|normal/)
    await page.evaluate(() => {
      const last = lanes.value[2]!
      last.items = [{ id: "edge", label: "At the edge", start: Date.UTC(2026, 11, 30, 14, 0) }]
    })
    const [rest, wide] = await item(page, "edge").evaluate((el) => {
      const lane = el.closest("[data-part=track]")!.getBoundingClientRect(), own = el.getBoundingClientRect(), rtl = getComputedStyle(el).direction === "rtl"
      return [rtl ? own.left - lane.left : lane.right - own.right, parseFloat(getComputedStyle(el, "::after").width)]
    })
    expect(wide).toBeLessThanOrEqual(rest! + 1)
  }
})

test("the right-click reaches the item, the rest of its lane, and the keyboard's focused item", async ({ page }) => {
  await open(page)
  const menu = page.getByRole("menu")
  const pick = async (label: string) => {
    await menu.getByRole("menuitem", { name: label }).click()
    await expect(menu).toHaveCount(0)
  }
  await item(page, "run").click({ button: "right" })
  await expect(menu).toContainText("Full test run")
  await expect(menu).toContainText("14:20")
  await pick("Stop")
  await expect(page.getByTestId("picked")).toHaveText("stop run")
  // The lane's name, its empty track, and an item with nothing of its own all speak of the lane.
  for (const [at, lane] of [[page.getByText("Free", { exact: true }), "free"], [page.locator("[data-lane=free] [data-part=track]"), "free"], [item(page, "block"), "shut"]] as const) {
    await at.click({ button: "right" })
    await pick("Take it")
    await expect(page.getByTestId("picked")).toHaveText(`take ${lane}`)
  }
  await item(page, "run").focus()
  await page.keyboard.press("Shift+F10")
  await pick("Stop")
  await expect(page.getByTestId("picked")).toHaveText("stop run")
})

import { expect, test } from "./fixtures"
import type { Locator, Page } from "@playwright/test"

const states = (target: Locator) => target.evaluate((el) => [...new Set(el.getAnimations({ subtree: true }).map((a) => a.playState))].sort())

/* Every endless animation on the page, by name, with its state. */
const loops = (page: Page) =>
  page.evaluate(() =>
    document
      .getAnimations()
      .filter((a) => a.effect?.getComputedTiming().iterations === Infinity)
      .map((a) => `${(a as CSSAnimation).animationName}:${a.playState}`)
      .sort(),
  )

test("a marquee and a beam run only on screen", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=ambient")
  await expect.poll(() => states(page.getByTestId("marquee"))).toEqual(["running"])
  await expect.poll(() => states(page.getByTestId("beam"))).toEqual(["running"])
  await expect.poll(() => states(page.getByTestId("marquee-below"))).toEqual(["paused"])
  await expect.poll(() => states(page.getByTestId("beam-below"))).toEqual(["paused"])
  await page.getByTestId("beam-below").scrollIntoViewIfNeeded()
  await expect.poll(() => states(page.getByTestId("marquee-below"))).toEqual(["running"])
  await expect.poll(() => states(page.getByTestId("beam-below"))).toEqual(["running"])
  await expect.poll(() => states(page.getByTestId("marquee"))).toEqual(["paused"])
})

test("idle pauses decoration and keeps progress moving; hidden pauses both", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=ambient")
  await expect.poll(async () => (await loops(page)).some((l) => l.startsWith("lp-loader"))).toBe(true)
  await page.getByRole("button", { name: "Save power" }).click()
  const state = async (name: string) => [...new Set((await loops(page)).filter((l) => l.startsWith(`${name}:`)).map((l) => l.split(":")[1]))]
  for (const name of ["lp-marquee-x", "lp-beam-run", "lp-shiny-move"]) await expect.poll(() => state(name), { message: name }).toEqual(["paused"])
  for (const name of ["lp-skeleton-pulse", "lp-halo", "ping"]) expect(await state(name), name).toEqual(["running"])
  expect((await state("lp-loader-spin")).concat(await state("lp-loader-dot"), await state("lp-loader-cell"), await state("lp-loader-breathe"))).not.toContain("paused")
  const agent = () => page.getByTestId("agent").locator('[data-part="mark"]').evaluate((el) => [...new Set(el.getAnimations({ subtree: true }).map((a) => a.playState))])
  await page.waitForTimeout(200)
  expect(await agent()).toEqual(["running"])
  await page.getByRole("button", { name: "Hide" }).click()
  await expect.poll(async () => (await loops(page)).filter((l) => l.endsWith(":running"))).toEqual([])
})

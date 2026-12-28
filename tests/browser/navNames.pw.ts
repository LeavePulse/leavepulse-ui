import { expect, test } from "./fixtures"

const PAGE = "/tests/browser/?scenario=nav-names"

test("a section heading keeps the case it was given, folding or not", async ({ page }) => {
  await page.goto(PAGE)
  const nav = page.getByRole("navigation", { name: "Sidebar" }).first()
  for (const title of ["Survival", "Friday games"]) {
    const drawn = await nav.getByText(title, { exact: true }).evaluate((el) => {
      const style = getComputedStyle(el)
      return { transform: style.textTransform, spacing: style.letterSpacing }
    })
    expect(drawn).toEqual({ transform: "none", spacing: "normal" })
  }
})

test("the phone drawer has a name, and opening it says nothing in the console", async ({ page }) => {
  const said: string[] = []
  page.on("console", (message) => {
    if (message.type() === "warning" || message.type() === "error") said.push(message.text())
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(PAGE)
  await page.getByTestId("open").click()
  await expect(page.getByRole("dialog", { name: "Sidebar" })).toBeVisible()
  await expect(page.getByRole("dialog").getByText("Survival", { exact: true })).toBeVisible()
  expect(said).toEqual([])
})

test("what is off in a menu leaves its place empty, and the tick fades in there", async ({ page }) => {
  await page.goto(PAGE)
  await page.getByRole("button", { name: "View", exact: true }).click()
  const tick = (name: string) => page.getByRole("menu").locator("[role^=menuitem]", { hasText: name }).locator("[data-lp-menu-tick]")
  const shown = (name: string) => tick(name).evaluate((el) => [...el.children].filter((mark) => getComputedStyle(mark).opacity !== "0").length)
  await expect.poll(() => shown("By name")).toBe(1)
  await expect.poll(() => shown("By date")).toBe(0)
  await expect.poll(() => shown("By kind")).toBe(1)
  await expect.poll(() => shown("By colour")).toBe(1)
  await expect.poll(() => shown("Hidden files")).toBe(0)
  const widths = await Promise.all(["By name", "By date", "Hidden files"].map((name) => tick(name).evaluate((el) => (el as HTMLElement).offsetWidth)))
  expect(widths).toEqual([15, 15, 15])

  // The opacities the tick passes through, read on every frame of the change.
  const steps = tick("Hidden files").evaluate(async (el) => {
    const mark = el.lastElementChild!
    const seen: number[] = []
    const start = performance.now()
    while (performance.now() - start < 5000 && seen.at(-1) !== 1) {
      await new Promise(requestAnimationFrame)
      seen.push(Number(getComputedStyle(mark).opacity))
    }
    return seen
  })
  await page.getByRole("menuitemcheckbox", { name: "Hidden files" }).click()
  const seen = await steps
  expect(seen.at(-1)).toBe(1)
  expect(seen.some((value) => value > 0 && value < 1)).toBe(true)
  await expect(page.getByRole("menuitemcheckbox", { name: "Hidden files" })).toHaveAttribute("aria-checked", "true")
})

import { expect, test } from "./fixtures"

test.use({ viewport: { width: 1920, height: 1080 } })

test.beforeEach(async ({ page }) => {
  await page.goto("/tests/browser/?scenario=graphite-bits")
  await expect(page.locator("[data-lp-page]")).toBeVisible()
})

test("tabs that do not fit move into More, which wears the open tab's name", async ({ page }) => {
  const box = page.getByTestId("tabs-box")
  const more = page.locator("[data-lp-tabs-more]")
  await expect(more).toHaveCount(0)
  await expect(page.getByRole("tab", { name: "Keycards" })).toBeVisible()

  await box.evaluate((el) => (el.style.width = "420px"))
  await expect(more).toBeVisible()
  await expect(page.getByRole("tab", { name: "Keycards" })).toHaveCount(0)
  await expect(more).toHaveAttribute("data-state", "inactive")
  const right = await box.evaluate((el) => el.getBoundingClientRect().right)
  const moreRight = await more.evaluate((el) => el.getBoundingClientRect().right)
  expect(moreRight).toBeLessThanOrEqual(right + 1)

  await more.click()
  await page.getByRole("menuitemradio", { name: "Keycards" }).click()
  await expect(more).toHaveAttribute("data-state", "active")
  await expect(more).toHaveAccessibleName(/Keycards/)
  await expect(more.locator("[data-part=indicator]")).toHaveCount(1)

  await box.evaluate((el) => (el.style.width = ""))
  await expect(more).toHaveCount(0)
  await expect(page.getByRole("tab", { name: "Keycards" })).toHaveAttribute("data-state", "active")
})

test("the filter bar: inline filter, the Filters menu, a chip that removes it, the search", async ({ page }) => {
  const out = page.getByTestId("filters")
  await page.locator("[data-lp-filter][data-key=scope]").click()
  await page.getByRole("menuitemradio", { name: "Counted" }).click()
  await expect(out).toContainText('"scope":"tracked"')
  await expect(page.locator("[data-lp-filter][data-key=scope]")).toContainText("Channels: Counted")
  await expect(page.locator("[data-lp-filter-bar] [data-part=chip]")).toHaveCount(0)
  // The inline menu has finished leaving (its focus hand-back included) before the next one opens.
  const menus = page.locator("[data-lp-dropdown-menu]")
  await expect(menus).toHaveCount(0)

  await page.locator("[data-lp-filter-menu]").click()
  await expect(menus).toHaveCount(1)
  await expect(menus).toHaveAttribute("data-state", "open")
  await page.getByRole("menuitem", { name: "Branch" }).click()
  await page.getByRole("menuitemcheckbox", { name: "Support" }).click()
  await page.keyboard.press("Escape")
  await page.keyboard.press("Escape")
  await expect(out).toContainText('"branch":["support"]')
  await expect(page.locator("[data-lp-filter-count]")).toHaveAttribute("data-count", "1")
  const chip = page.locator("[data-lp-filter-bar] [data-part=chip][data-key=branch]")
  await expect(chip).toContainText("Branch: Support")

  await chip.getByRole("button").click()
  await expect(out).toContainText('"branch":[]')
  await expect(page.locator("[data-lp-filter-count]")).toHaveCount(0)

  await page.getByPlaceholder("Search channels").fill("lounge")
  await expect(out).toContainText('"search":"lounge"')
})

test("a field filter opens its control from the Filters menu and wears a chip; a long option list is searched by keywords", async ({ page }) => {
  const out = page.getByTestId("filters")
  const menus = page.locator("[data-lp-dropdown-menu]")
  await page.locator("[data-lp-filter-menu]").click()
  await page.getByRole("menuitem", { name: "Who…" }).click()
  const popover = page.locator("[data-lp-filter-field]")
  await expect(popover).toBeVisible()
  await expect(menus).toHaveCount(0)
  const field = popover.getByRole("textbox", { name: "Who" })
  await field.click()
  await field.fill("mira")
  await expect(out).toContainText('"who":"mira"')
  await popover.locator("[data-lp-filter-done]").click()
  await expect(popover).toHaveCount(0)
  await expect(page.locator("[data-lp-filter-menu]")).toBeFocused()
  await expect(page.locator("[data-lp-filter-bar] [data-part=chip][data-key=who]")).toContainText("Who: @mira")
  await expect(page.locator("[data-lp-filter-count]")).toHaveAttribute("data-count", "1")

  await page.locator("[data-lp-filter-menu]").click()
  await page.getByRole("menuitem", { name: "Action" }).hover()
  const search = page.getByRole("searchbox", { name: "Search Action" })
  await expect(search).toBeFocused()
  await search.pressSequentially("sanct")
  const sub = page.locator("[role=menu]").filter({ has: search })
  await expect(sub.getByRole("menuitemradio")).toHaveCount(1)
  await page.keyboard.press("Enter")
  await expect(out).toContainText('"action":"warning"')
  await expect(menus).toHaveCount(0)
  await expect(page.locator("[data-lp-filter-bar] [data-part=chip][data-key=action]")).toContainText("Action: Warning issued")
})

test("object rows in a group are one radio group: one Tab stop, arrows move the choice past a disabled row", async ({ page }) => {
  const group = page.getByRole("radiogroup", { name: "Server" })
  const radios = group.getByRole("radio")
  await expect(radios).toHaveCount(3)
  await expect(radios.nth(0)).toHaveAttribute("tabindex", "0")
  await expect(radios.nth(2)).toHaveAttribute("tabindex", "-1")
  await expect(radios.nth(1)).toHaveAttribute("aria-disabled", "true")
  await radios.nth(0).focus()
  await page.keyboard.press("ArrowDown")
  await expect(page.getByTestId("server")).toHaveText("hel")
  await expect(radios.nth(2)).toBeFocused()
  await expect(radios.nth(2)).toHaveAttribute("aria-checked", "true")
  await expect(radios.nth(2)).toHaveAttribute("tabindex", "0")
  await expect(radios.nth(0)).toHaveAttribute("tabindex", "-1")
  await page.keyboard.press("ArrowDown")
  await expect(page.getByTestId("server")).toHaveText("fra")
  await expect(group.locator("[data-lp-object-row][data-selected]")).toHaveCount(1)
  await radios.nth(1).click({ force: true })
  await expect(page.getByTestId("server")).toHaveText("fra")
  await radios.nth(2).click()
  await expect(page.getByTestId("server")).toHaveText("hel")
})

test("the reader's pinned row stays in view at whichever edge it would leave by", async ({ page }) => {
  const list = page.getByTestId("ranking")
  const you = list.locator("[data-you]")
  await expect(you).toContainText("You")
  const inside = async () => {
    const [l, r] = await Promise.all([list.boundingBox(), you.boundingBox()])
    return r!.y >= l!.y - 1 && r!.y + r!.height <= l!.y + l!.height + 1
  }
  await expect.poll(inside).toBe(true)
  const atTop = await you.evaluate((el) => el.getBoundingClientRect().bottom)
  const listBottom = await list.evaluate((el) => el.getBoundingClientRect().bottom)
  expect(Math.abs(atTop - listBottom)).toBeLessThan(2)

  await list.evaluate((el) => (el.scrollTop = el.scrollHeight))
  await expect.poll(inside).toBe(true)
  const top = await you.evaluate((el) => el.getBoundingClientRect().top)
  const listTop = await list.evaluate((el) => el.getBoundingClientRect().top)
  expect(Math.abs(top - listTop)).toBeLessThan(2)
})

test("soft bars ease on hover: the rest fade back, no ring for the pointer, no flash between bars", async ({ page }) => {
  const chart = page.locator("[data-lp-chart]").first()
  const bars = chart.locator("[data-lp-chart-bar]")
  await expect(bars).toHaveCount(4)
  const box = async (i: number) => (await bars.nth(i).boundingBox())!
  const b0 = await box(0)
  await page.mouse.move(b0.x + b0.width / 2, b0.y + b0.height / 2)
  await expect(chart.locator("[data-lp-chart-bar][data-dim]")).toHaveCount(3)
  await expect(chart.locator("[data-lp-chart-ring]")).toHaveCount(0)
  const transition = await bars.nth(1).evaluate((el) => getComputedStyle(el).transitionProperty)
  expect(transition).toContain("opacity")
  await expect.poll(() => bars.nth(1).evaluate((el) => Number(getComputedStyle(el).opacity))).toBeLessThan(0.5)

  // Over to the next bar: the dimmed set only swaps the two, never empties.
  const b1 = await box(1)
  const seen = await page.evaluate(() => {
    const counts: number[] = []
    const obs = new MutationObserver(() => counts.push(document.querySelectorAll("[data-lp-chart] [data-lp-chart-bar][data-dim]").length))
    obs.observe(document.body, { attributes: true, subtree: true, attributeFilter: ["data-dim"] })
    ;(window as unknown as { __dims: number[]; __obs: MutationObserver }).__dims = counts
    ;(window as unknown as { __obs: MutationObserver }).__obs = obs
    return true
  })
  expect(seen).toBe(true)
  await page.mouse.move(b1.x + b1.width / 2, b1.y + b1.height / 2, { steps: 6 })
  await expect(bars.nth(1)).not.toHaveAttribute("data-dim", "")
  const dims = await page.evaluate(() => (window as unknown as { __dims: number[] }).__dims)
  expect(Math.min(...dims)).toBeGreaterThanOrEqual(2)

  await page.mouse.move(5, 5)
  await expect(chart.locator("[data-lp-chart-bar][data-dim]")).toHaveCount(0)
})

test("a future slot of a soft chart answers a hover with nothing: no band, no tooltip, nothing dimmed", async ({ page }) => {
  const chart = page.locator("[data-lp-chart]").first()
  const future = chart.locator("[data-lp-chart-future]").first()
  const box = (await future.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.waitForTimeout(300)
  await expect(chart.locator(".lp-chart-band")).toHaveCount(0)
  await expect(chart.locator("[data-lp-chart-bar][data-dim]")).toHaveCount(0)
  await expect(chart.locator("[data-part=tooltip]")).toHaveCount(0)
})

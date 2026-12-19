import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => page.goto("/tests/browser/?scenario=kit-waits"))

test("the log viewer's empty state is in the UI font, not the log's monospace", async ({ page }) => {
  const log = page.getByTestId("log")
  const fonts = await log.evaluate((el) => {
    const title = el.querySelector("[data-lp-empty-state] [data-part=title]")!
    return { root: getComputedStyle(el).fontFamily, empty: getComputedStyle(title).fontFamily }
  })
  expect(fonts.empty).not.toBe(fonts.root)
  expect(fonts.root.toLowerCase()).toContain("mono")
  expect(fonts.empty.toLowerCase()).not.toContain("mono")
})

test("an insight's details fold open under it beside the one action, with a copy button", async ({ page }) => {
  const insight = page.getByTestId("insight")
  const toggle = insight.locator("[data-part=secondary]")
  await expect(toggle).toHaveText("Details")
  await expect(toggle).toHaveAttribute("aria-expanded", "false")
  await expect(insight.locator("[data-part=more]")).toHaveCount(0)
  await expect(insight.getByRole("button", { name: "Retry" })).toBeVisible()
  await toggle.click()
  await expect(toggle).toHaveAttribute("aria-expanded", "true")
  const more = insight.locator("[data-part=more]")
  await expect(more).toContainText("request 7f3a9c")
  await expect(more).toHaveAttribute("id", (await toggle.getAttribute("aria-controls"))!)
  await expect(more.getByRole("button")).toBeVisible()
  await toggle.click()
  await expect(more).toHaveCount(0)
})

test("a windowed table with a total draws placeholders for the unloaded tail and asks for them", async ({ page }) => {
  const inbox = page.getByTestId("inbox")
  await expect(inbox.locator("[data-part=row]").first()).toBeVisible()
  await expect(page.getByTestId("inbox-asked")).toHaveText("none")
  const height = await inbox.locator("table").evaluate((el) => el.getBoundingClientRect().height)
  expect(height).toBeGreaterThan(5000 * 40 * 0.9)
  await inbox.locator("table").evaluate((el) => {
    let node: HTMLElement | null = el.parentElement
    while (node && node.scrollHeight <= node.clientHeight + 1) node = node.parentElement
    node!.scrollTo({ top: 4000 * 40, behavior: "instant" })
  })
  const asked = async () => (await page.getByTestId("inbox-asked").textContent())!.split("-").map(Number)
  await expect.poll(async () => (await asked())[0]).toBeGreaterThan(3900)
  const [start, end] = await asked()
  expect(end).toBeLessThan(4100)
  await expect(inbox.locator('[data-part=row]', { hasText: `dialog-${start! + 1}` })).toBeVisible()
})

test("a windowed data list with a total draws its unloaded rows as placeholders", async ({ page }) => {
  const facts = page.getByTestId("facts")
  await expect(facts.locator("[data-part=row]").first()).toBeVisible()
  await expect(page.getByTestId("facts-asked")).toHaveText(/^10-\d+$/)
  await expect(facts.locator("[data-part=unloaded]").first()).toBeVisible()
  await expect(facts.locator("[data-part=unloaded]").first()).toHaveAttribute("aria-hidden", "true")
  const dl = facts.locator("dl")
  expect(await dl.evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThan(300 * 41 * 0.9)
})

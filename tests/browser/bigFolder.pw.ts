import { expect, test } from "./fixtures"

declare const window: Window & { drawn: { rows: number } }

test("a press in a big open folder draws only the rows it changes", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=big-folder")
  const row = (name: string) => page.getByRole("treeitem", { name, exact: true })
  const drawn = () => page.evaluate(() => { const n = window.drawn.rows; window.drawn.rows = 0; return n })
  await row("packs").click()
  await expect(page.getByRole("treeitem")).toHaveCount(223)
  await drawn()

  // The one pressed and the one that had the focus.
  await row("pack-3.zip").click()
  await expect(row("pack-3.zip")).toHaveAttribute("aria-selected", "true")
  expect(await drawn()).toBeLessThan(12)

  // A folder inside: its own row and what it opens.
  await row("deep").click()
  await expect(row("deep-2.zip")).toBeVisible()
  expect(await drawn()).toBeLessThan(16)

  // What the open one hands on is current: a press in it shows, and leaves the old row.
  await row("deep-1.zip").click()
  await expect(row("deep-1.zip")).toHaveAttribute("aria-selected", "true")
  await expect(row("pack-3.zip")).not.toHaveAttribute("aria-selected", "true")
  await row("deep").click()
  await expect(row("deep-1.zip")).toHaveCount(0)
  // The folder took the selection as it was pressed: the rows come back without it.
  await row("deep").click()
  await expect(row("deep-1.zip")).toHaveAttribute("aria-selected", "false")
  await drawn()

  await row("packs").click()
  await expect(page.getByRole("treeitem")).toHaveCount(2)
  expect(await drawn()).toBeLessThan(16)
})

test("a big folder shut while it is still filling mounts no more rows, and fills again when opened", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=big-folder")
  await expect(page.getByRole("treeitem", { name: "packs", exact: true })).toBeVisible()
  const seen = await page.evaluate(async () => {
    const row = [...document.querySelectorAll<HTMLElement>("[role=treeitem]")].find((el) => el.textContent?.trim().startsWith("packs"))!
    const count = () => document.querySelectorAll("[role=treeitem]").length
    const frame = () => new Promise((done) => requestAnimationFrame(done))
    row.click()
    await frame()
    await frame()
    const before = count()
    row.click()
    let most = 0
    for (let i = 0; i < 5; i++) {
      await frame()
      most = Math.max(most, count())
    }
    // Turned back on the way: the rows it has stay, and the rest follow.
    row.click()
    await frame()
    return { before, most, back: count() }
  })
  expect(seen.before).toBeLessThan(223)
  expect(seen.most).toBeLessThanOrEqual(seen.before)
  expect(seen.back).toBeGreaterThanOrEqual(seen.before)
  await expect(page.getByRole("treeitem")).toHaveCount(223)
  await page.getByRole("treeitem", { name: "packs", exact: true }).click()
  await expect(page.getByRole("treeitem")).toHaveCount(2)
  await page.getByRole("treeitem", { name: "packs", exact: true }).click()
  await expect(page.getByRole("treeitem")).toHaveCount(223)
})

import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => {
  await page.goto("/tests/browser/?scenario=toast-stack")
  await page.getByTestId("burst").click()
  await expect(page.locator("[data-part=viewport] > li")).toHaveCount(4)
  await page.waitForTimeout(500)
})

const tops = (page: import("@playwright/test").Page) =>
  page.locator("[data-part=viewport] > li").evaluateAll((lis) => lis.map((li) => Math.round(li.getBoundingClientRect().top)))

test("folded: the newest in front, two edges peeking behind it, the fourth hidden", async ({ page }) => {
  const [a, b, c, d] = await tops(page) // oldest → newest
  expect(d! - c!).toBeGreaterThan(8) // the second edge peeks above the front
  expect(c! - b!).toBeGreaterThan(8) // the third above it
  const hidden = await page.locator("[data-part=viewport] > li").first().evaluate((li) => getComputedStyle(li).opacity)
  expect(hidden).toBe("0") // the oldest of four, past the three shown
  void a
})

test("pointing at the stack fans it into a list; leaving folds it again", async ({ page }) => {
  const folded = await tops(page)
  const box = (await page.locator("[data-part=viewport]").boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height - 30)
  await page.waitForTimeout(600)
  const open = await tops(page)
  expect(open[0]! - folded[0]!).toBeLessThan(-100) // the oldest rose into the list
  for (let i = 1; i < open.length; i++) expect(open[i]! - open[i - 1]!).toBeGreaterThan(40) // one above the other, no overlap
  await page.mouse.move(10, 10)
  await page.waitForTimeout(600)
  expect(await tops(page)).toEqual(folded)
})

test("focus fans it too (F8), and a toast closes from the open list", async ({ page }) => {
  await page.keyboard.press("F8")
  await page.waitForTimeout(500)
  const open = await tops(page)
  expect(open[1]! - open[0]!).toBeGreaterThan(40)
  await page.locator("[data-part=viewport] > li").last().getByRole("button", { name: "Dismiss" }).click()
  await expect(page.locator("[data-part=viewport] > li")).toHaveCount(3)
})

test.describe("urgent first (the default)", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/tests/browser/?scenario=toast-stack&order=urgent")
  })

  test("an error stays in front of calmer news that came after it; a warning sits right behind", async ({ page }) => {
    await page.getByTestId("burst").click() // error, success, info, warning, in that order
    await page.waitForTimeout(500)
    const fronts = await page.locator("[data-part=viewport] > li").evaluateAll((lis) =>
      lis.map((li) => ({ text: li.textContent ?? "", z: Number(getComputedStyle(li).zIndex), edge: getComputedStyle(li).boxShadow })),
    )
    const byZ = [...fronts].sort((a, b) => b.z - a.z)
    expect(byZ[0]!.text).toContain("Payment declined")
    expect(byZ[1]!.text).toContain("Disk at 91%")
    expect(byZ[1]!.edge).toContain("inset") // an urgent toast behind shows its tone on the peeking edge
    expect(byZ[2]!.edge).not.toContain("inset")
  })

  test("a flood of calm toasts never pushes the error out", async ({ page }) => {
    await page.getByTestId("flood").click()
    await page.waitForTimeout(400)
    await expect(page.locator("[data-part=viewport] > li")).toHaveCount(4)
    await expect(page.locator("[data-part=viewport]")).toContainText("Deploy failed")
    await expect(page.locator("[data-part=viewport]")).toContainText("Vasya read your mail 5")
    await expect(page.locator("[data-part=viewport]")).not.toContainText("Vasya read your mail 1")
  })
})

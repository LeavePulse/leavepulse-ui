import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => {
  await page.goto("/tests/browser/?scenario=mobile-bits")
})

test("swipe deck: a drag past a third flings the card, short of it springs back; buttons and keys decide too", async ({ page }) => {
  const card = page.locator("[data-lp-swipe-card][data-top]")
  const box = (await card.boundingBox())!
  // Short pull: back it comes.
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2, { steps: 5 })
  await page.mouse.up()
  await expect(page.getByTestId("decided")).toHaveText("")
  // Long pull to the right: kept.
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 200, box.y + box.height / 2, { steps: 10 })
  await page.mouse.up()
  await expect(page.getByTestId("decided")).toHaveText("Alpha:right")
  await page.getByRole("button", { name: "Skip" }).click()
  await expect(page.getByTestId("decided")).toHaveText("Alpha:right,Beta:left")
  await page.getByRole("group", { name: "Cards" }).focus()
  await page.keyboard.press("ArrowRight")
  await expect(page.getByTestId("decided")).toHaveText("Alpha:right,Beta:left,Gamma:right")
  await expect(page.getByText("All done")).toBeVisible()
})

test("checklist: ticking fills the bar, the last one completes it once, auto steps are not the person's to tick", async ({ page }) => {
  const list = page.getByRole("region", { name: "Get started" })
  await expect(list.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "1")
  // The app marks this one; it is not the person's to tick.
  await expect(list.getByRole("checkbox", { name: "First deploy" })).toHaveAttribute("aria-disabled", "true")
  await expect(list.getByRole("checkbox", { name: "First deploy" })).toHaveAttribute("aria-checked", "true")
  await list.getByRole("checkbox", { name: "Create a server" }).click()
  await expect(list.getByRole("link", { name: "Go" })).toBeVisible()
  await list.getByRole("checkbox", { name: "Connect a domain" }).click()
  await expect(list.getByText("All done")).toBeVisible()
  await expect(page.getByTestId("completed")).toHaveText("1")
  await expect(list.getByRole("link", { name: "Go" })).toHaveCount(0)
})

test("pull to refresh: a mouse gets a button, and it refreshes", async ({ page }) => {
  await page.getByRole("button", { name: "Refresh" }).click()
  await expect(page.getByTestId("refreshed")).toHaveText("1")
})

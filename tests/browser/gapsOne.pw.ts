import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => {
  await page.goto("/tests/browser/?scenario=gaps-one")
  await page.evaluate(() => localStorage.removeItem("lp-banner:test-banner"))
  await page.reload()
})

test("accordion opens one at a time, skips disabled headers with arrows, and closes again", async ({ page }) => {
  const alpha = page.getByRole("button", { name: "Alpha" })
  const beta = page.getByRole("button", { name: "Beta" })
  await alpha.click()
  await expect(alpha).toHaveAttribute("aria-expanded", "true")
  await expect(page.getByText("Body of Alpha")).toBeVisible()
  await beta.click()
  await expect(alpha).toHaveAttribute("aria-expanded", "false")
  await expect(page.getByTestId("open")).toHaveText('"b"')
  await beta.press("ArrowDown")
  await expect(alpha).toBeFocused()
  await beta.click()
  await expect(page.getByTestId("open")).toHaveText("null")
})

test("timeline is an ordered list with a pending event", async ({ page }) => {
  const list = page.locator("[data-lp-timeline]")
  await expect(list.locator("> li")).toHaveCount(3)
  await expect(list).toContainText("March 3")
  await expect(list.locator("time")).toHaveCount(1)
})

test("a dismissed banner with an id stays dismissed after a reload", async ({ page }) => {
  await expect(page.locator("[data-lp-banner]")).toBeVisible()
  await page.getByRole("button", { name: "Dismiss" }).click()
  await expect(page.locator("[data-lp-banner]")).toHaveCount(0)
  await page.reload()
  await expect(page.locator("[data-lp-banner]")).toHaveCount(0)
})

test("checkbox group keeps options' order and leaves disabled ones alone", async ({ page }) => {
  await page.getByRole("checkbox", { name: "Write" }).click()
  await expect(page.getByTestId("perms")).toHaveText("read,write")
  await page.getByRole("checkbox", { name: "Read" }).click()
  await expect(page.getByTestId("perms")).toHaveText("write")
  await expect(page.getByRole("checkbox", { name: "Admin" })).toBeDisabled()
})

test("segmented multiple toggles values independently, none required", async ({ page }) => {
  await page.getByRole("button", { name: "Error" }).click()
  await expect(page.getByTestId("levels")).toHaveText("warn,error")
  await page.getByRole("button", { name: "Warn" }).click()
  await page.getByRole("button", { name: "Error" }).click()
  await expect(page.getByTestId("levels")).toHaveText("")
})

test("input counter reads n/max and turns danger at the limit; add-ons sit inside the field", async ({ page }) => {
  const input = page.getByRole("textbox", { name: "MOTD" })
  const counter = page.locator("[data-lp-counter]").first()
  await expect(counter).toHaveText("5/10")
  await input.fill("helloworld")
  await expect(counter).toHaveText("10/10")
  await expect(counter).toHaveClass(/text-danger/)
  const describedBy = await input.getAttribute("aria-describedby")
  expect(describedBy).toContain(await counter.getAttribute("id"))
  await expect(page.locator('[data-part="prefix"]')).toHaveText("https://")
  await expect(page.locator('[data-part="suffix"]')).toHaveText(".net")
  await page.getByRole("textbox", { name: "Note" }).fill("abc")
  await expect(page.locator("[data-lp-counter]").nth(1)).toHaveText("3/5")
})

test("radio cards select by clicking the card", async ({ page }) => {
  await page.getByText("Pro", { exact: true }).click()
  await expect(page.getByRole("radio", { name: "Pro" })).toHaveAttribute("aria-checked", "true")
})

test("button group joins its buttons; split button runs the main action or a menu item", async ({ page }) => {
  const group = page.getByRole("group", { name: "Power" })
  const [first, second] = [group.getByRole("button", { name: "Start" }), group.getByRole("button", { name: "Stop" })]
  const a = (await first.boundingBox())!
  const b = (await second.boundingBox())!
  expect(Math.round(b.x - (a.x + a.width))).toBe(-1)
  await page.getByRole("button", { name: "Run", exact: true }).click()
  await expect(page.getByTestId("picked")).toHaveText("main")
  await page.getByRole("button", { name: "More options" }).click()
  await page.getByRole("menuitem", { name: "Run safely" }).click()
  await expect(page.getByTestId("picked")).toHaveText("safe")
})

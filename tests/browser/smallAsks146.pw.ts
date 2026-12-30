import { expect, test } from "./fixtures"

test.use({ hasTouch: true })
test.beforeEach(async ({ page }) => page.goto("/tests/browser/?scenario=small-asks-146"))

test("a menu item carries a quieter second line that describes it, and a reason takes its place", async ({ page }) => {
  await page.getByRole("button", { name: "Servers" }).click()
  const row = page.getByRole("menuitem", { name: /Survival/ })
  await expect(row).toHaveAccessibleDescription("Running, 14 of 60 players")
  await expect(row.locator("[data-part=description]")).toBeVisible()
  const off = page.getByRole("menuitem", { name: /Shop/ })
  await expect(off).toHaveAccessibleDescription("No access")
  await expect(off.locator("[data-part=description]")).toHaveCount(0)
})

for (const kind of ["drawer", "modal"]) {
  test(`${kind}: under a finger the close button answers 9 px outside its cross`, async ({ page }) => {
    test.skip(!(await page.evaluate(() => matchMedia("(any-pointer: coarse)").matches)), "no coarse pointer in this browser")
    await page.getByRole("button", { name: `Open ${kind}` }).click()
    const close = page.getByRole("dialog").getByRole("button", { name: "Close" })
    await expect(close).toBeVisible()
    await page.waitForTimeout(600)
    const box = (await close.boundingBox())!
    await page.mouse.click(box.x - 7, box.y + box.height / 2)
    await expect(page.getByRole("dialog")).toHaveCount(0)
  })
}

test("code takes its own colours where they are given, and the theme's elsewhere", async ({ page }) => {
  const colour = (id: string) => page.getByTestId(id).getByText("Survival", { exact: true }).evaluate((el) => getComputedStyle(el).color)
  expect(await colour("code")).toBe("rgb(1, 2, 3)")
  expect(await colour("code-plain")).not.toBe("rgb(1, 2, 3)")
})

test("a rolling character is never cut to an ellipsis", async ({ page }) => {
  await page.getByRole("button", { name: "Load" }).click()
  const seen = await page.getByTestId("roll").evaluate((el) => [...el.querySelectorAll(".lp-roll__item--pre")].map((x) => getComputedStyle(x).textOverflow))
  expect(seen.length).toBeGreaterThan(0)
  expect(new Set(seen)).toEqual(new Set(["clip"]))
  // Words that do not fit still say so.
  await expect.poll(() => page.getByTestId("roll-words").locator(".lp-roll__item").last().evaluate((el) => getComputedStyle(el).textOverflow)).toBe("ellipsis")
})

test("a table of contents writes the section into the address, unless told not to", async ({ page }) => {
  await page.getByTestId("toc-quiet").getByRole("link", { name: "Two" }).click()
  await page.waitForTimeout(100)
  expect(new URL(page.url()).hash).toBe("")
  await page.getByTestId("toc-hash").getByRole("link", { name: "One" }).click()
  await expect.poll(() => new URL(page.url()).hash).toBe("#one")
})

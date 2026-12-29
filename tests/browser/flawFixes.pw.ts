import { expect, test } from "./fixtures"

const svg = (colour: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="${colour}"/></svg>`

test.beforeEach(async ({ page }) => {
  await page.route("**/one.svg", (route) => route.fulfill({ contentType: "image/svg+xml", body: svg("red") }))
  await page.route("**/two.svg", async (route) => {
    await new Promise((done) => setTimeout(done, 400))
    await route.fulfill({ contentType: "image/svg+xml", body: svg("blue") })
  })
  await page.route("**/missing.svg", (route) => route.fulfill({ status: 404, body: "" }))
  await page.goto("/tests/browser/?scenario=flaw-fixes")
})

test("a box with a long way to go takes longer over it than one with a short way", async ({ page }) => {
  const box = page.getByTestId("shift")
  const time = () => box.evaluate((el) => Number.parseFloat(getComputedStyle(el).transitionDuration) * 1000)
  const press = (id: string) =>
    page.getByTestId(id).evaluate(async (el: HTMLElement) => {
      el.click()
      await new Promise((done) => setTimeout(done, 60))
    })
  await expect.poll(time).toBe(160)
  await press("small")
  expect(await time()).toBe(160)
  await expect.poll(() => box.evaluate((el) => (el as HTMLElement).offsetHeight)).toBe(80)
  await page.waitForTimeout(250)
  await press("big")
  expect(await time()).toBe(345)
  await expect.poll(() => box.evaluate((el) => (el as HTMLElement).offsetHeight)).toBe(480)
  await expect.poll(() => box.evaluate((el) => el.style.transitionDuration)).toBe("")
})

test("a changed picture comes in over the old one, and a broken one gives way to the initials", async ({ page }) => {
  const avatar = page.getByTestId("avatar")
  await expect(avatar.locator("[data-part=image]")).toBeVisible()
  await page.getByTestId("swap").click()
  await expect(avatar.locator("img[src='/one.svg']")).toHaveCount(1)
  await expect(avatar.locator("[data-part=fallback]")).toHaveCount(0)
  await expect(avatar.locator("[data-part=image]")).toBeVisible()
  await expect(avatar.locator("img")).toHaveCount(1)
  await page.getByTestId("broken").click()
  await expect(avatar.locator("[data-part=fallback]")).toHaveText("AL")
})

test("a row titled through the slot is named by it; one out of reach keeps its words readable", async ({ page }) => {
  await expect(page.getByTestId("named").getByRole("button")).toHaveAccessibleName("Keycard A-112")
  const off = page.getByTestId("off")
  await expect(off).toHaveCSS("opacity", "1")
  await expect(off.locator("[data-part=leading]")).toHaveCSS("opacity", "0.45")
})

test("a long step wraps, a fraction stays, the waiting steps fade as far as the app says", async ({ page }) => {
  const label = page.getByTestId("steps").locator("[data-part=label]").first()
  expect(await label.evaluate((el) => el.scrollWidth <= el.clientWidth && el.clientHeight > 30)).toBe(true)
  await expect(page.getByTestId("quota")).toHaveAttribute("aria-valuetext", "12.5 h of 20 h used, 7.5 h left")
  await expect(page.getByTestId("quota").locator("[data-part=footer]")).not.toBeVisible()
  await expect(page.getByTestId("tour").locator("[data-part=step]:not([aria-current])")).toHaveCSS("opacity", "0.8")
})

test("a sidebar item says its state by a light and in words", async ({ page }) => {
  const side = page.getByTestId("side")
  await expect(side.getByRole("button", { name: /Forum.*Crashed/ })).toBeVisible()
  await expect(side.getByRole("button", { name: /Shop.*Online/ }).locator("[data-part=status]")).toBeVisible()
})

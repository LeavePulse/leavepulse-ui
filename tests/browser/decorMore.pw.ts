import { expect, test } from "./fixtures"

test("image trail leaves images behind a mouse and they leave on their own", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=decor-more")
  const box = (await page.getByTestId("trail").boundingBox())!
  await page.mouse.move(box.x + 10, box.y + 60)
  for (let x = 10; x < 300; x += 20) await page.mouse.move(box.x + x, box.y + 60)
  const images = page.locator("[data-lp-trail-image]")
  expect(await images.count()).toBeGreaterThan(2)
  await expect(images.first()).toHaveCSS("pointer-events", "none")
  await expect(images).toHaveCount(0, { timeout: 3000 })
})

test("radial menu: Enter opens it on the first choice, arrows skip disabled ones, Escape returns focus", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=decor-more")
  const trigger = page.getByRole("button", { name: "Add" })
  await trigger.focus()
  await page.keyboard.press("Enter")
  await expect(trigger).toHaveAttribute("aria-expanded", "true")
  await expect(page.getByRole("menuitem", { name: "Note" })).toBeFocused()
  await page.keyboard.press("ArrowRight")
  await page.keyboard.press("ArrowRight")
  await expect(page.getByRole("menuitem", { name: "Task" })).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(trigger).toHaveAttribute("aria-expanded", "false")
  await expect(trigger).toBeFocused()
  await page.keyboard.press("Enter")
  await page.keyboard.press("ArrowLeft")
  await page.keyboard.press("Enter")
  await expect(page.getByTestId("picked")).toHaveText("task")
})

test("radial menu: press, move toward a choice and let go picks it", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=decor-more")
  const t = (await page.getByRole("button", { name: "Add" }).boundingBox())!
  const cx = t.x + t.width / 2
  const cy = t.y + t.height / 2
  await page.mouse.move(cx, cy)
  await page.mouse.down()
  // Four choices on a ring from the top: the second is to the right.
  await page.mouse.move(cx + 70, cy, { steps: 6 })
  await expect(page.getByRole("menuitem", { name: "Image" })).toHaveAttribute("data-active", "")
  await page.mouse.up()
  await expect(page.getByTestId("picked")).toHaveText("image")
  // A plain click opens it and it stays open; a click outside closes it.
  await page.mouse.click(cx, cy)
  await expect(page.locator("[data-lp-radial-menu]")).toHaveAttribute("data-state", "open")
  await page.mouse.click(t.x + 400, t.y)
  await expect(page.locator("[data-lp-radial-menu]")).toHaveAttribute("data-state", "closed")
})

test("dynamic island takes its view's size and goes back to the bare pill", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=decor-more")
  const island = page.getByTestId("island")
  // The pill itself is not live (a percent ticking inside would be read every time): a status line says each view once.
  await expect(island).not.toHaveAttribute("role", "status")
  expect(Math.round((await island.boundingBox())!.width)).toBe(120)
  await page.getByRole("button", { name: "Wide" }).click()
  await expect(island).toHaveAttribute("data-view", "wide")
  await expect.poll(async () => Math.round((await island.boundingBox())!.width)).toBe(256)
  await expect(island).toContainText("Uploading build")
  await expect(island.getByRole("status")).toHaveText("Uploading build")
  await page.getByRole("button", { name: "Bare" }).click()
  await expect.poll(async () => Math.round((await island.boundingBox())!.width)).toBe(120)
})

test("liquid toggle is a named switch that flips on click and Space", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=decor-more")
  const sw = page.getByRole("switch", { name: "Go live" })
  await sw.click()
  await expect(sw).toHaveAttribute("aria-checked", "true")
  await expect(page.getByTestId("live")).toHaveText("true")
  await page.keyboard.press("Space")
  await expect(sw).toHaveAttribute("aria-checked", "false")
})

test("skeleton morph is busy while loading and grows to the content's height", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=decor-more")
  const morph = page.getByTestId("morph")
  await expect(morph).toHaveAttribute("aria-busy", "true")
  const before = (await morph.boundingBox())!.height
  await page.getByRole("button", { name: "Toggle loading" }).click()
  await expect(morph).not.toHaveAttribute("aria-busy", "true")
  await expect(morph).toContainText("Loaded content")
  await expect.poll(async () => Math.round((await morph.boundingBox())!.height)).toBe(130)
  expect(before).toBeLessThan(60)
})

test("radial menu opened by a click still takes Escape and the arrows on its trigger", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=decor-more")
  const trigger = page.getByRole("button", { name: "Add" })
  await trigger.click()
  await expect(trigger).toHaveAttribute("aria-expanded", "true")
  await page.keyboard.press("ArrowRight")
  await expect(page.getByRole("menuitem", { name: "Note" })).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(trigger).toHaveAttribute("aria-expanded", "false")
  // Still visible while it closes, so the items can be seen flying home.
  expect(await page.locator("[data-lp-radial-menu] [role=menu]").evaluate((el) => getComputedStyle(el).visibility)).toBe("visible")
})

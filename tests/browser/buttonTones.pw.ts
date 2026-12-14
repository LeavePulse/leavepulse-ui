import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => {
  await page.goto("/tests/browser/?scenario=button-tones")
})

const style = (page: import("@playwright/test").Page, id: string, property: "color" | "backgroundColor" | "borderColor" | "boxShadow") =>
  page.getByTestId(id).evaluate((el, name) => getComputedStyle(el)[name], property)

test("tone=danger paints the quiet variants red and leaves their shape", async ({ page }) => {
  const neutral = await style(page, "ghost", "color")
  const danger = await style(page, "ghost-danger", "color")
  expect(danger).not.toBe(neutral)
  // The icon takes the tone through currentColor.
  const icon = page.getByTestId("ghost-danger").locator('[data-part="icon"]')
  expect(await icon.evaluate((el) => getComputedStyle(el).color)).toBe(danger)
  expect(await style(page, "outline-danger", "color")).toBe(danger)
  expect(await style(page, "soft-danger", "color")).toBe(danger)
  await expect(page.getByTestId("ghost-danger")).toHaveAttribute("data-tone", "danger")
  await expect(page.getByTestId("ghost")).not.toHaveAttribute("data-tone")
  // Ghost stays transparent until hovered; muted stays grey until hovered.
  expect(await style(page, "ghost-danger", "backgroundColor")).toBe("rgba(0, 0, 0, 0)")
  expect(await style(page, "muted-danger", "color")).not.toBe(danger)
  await page.getByTestId("muted-danger").hover()
  await expect.poll(() => style(page, "muted-danger", "color")).toBe(danger)
  // Solid with the danger tone is the danger button.
  expect(await style(page, "solid-danger", "backgroundColor")).toBe(await style(page, "danger", "backgroundColor"))
})

test("pressed sets aria-pressed and the on look, easing between them", async ({ page }) => {
  const toggle = page.getByTestId("toggle")
  await expect(toggle).toHaveAttribute("aria-pressed", "false")
  await expect(page.getByTestId("plain")).not.toHaveAttribute("aria-pressed")
  const off = await style(page, "plain", "backgroundColor")
  expect(await toggle.evaluate((el) => getComputedStyle(el).transitionProperty)).toContain("background-color")
  await toggle.click()
  await expect(toggle).toHaveAttribute("aria-pressed", "true")
  await page.mouse.move(0, 0)
  await expect.poll(() => style(page, "toggle", "backgroundColor")).not.toBe(off)
  await expect(page.getByRole("button", { name: "Meetings", pressed: true })).toBeVisible()
  expect(await style(page, "outline-on", "borderColor")).not.toBe(await style(page, "outline-off", "borderColor"))
})

test("lpPropCheck reports an icon-only button with no name, and only that one", async ({ page }) => {
  const reports = page.getByTestId("reports")
  await expect(reports).toContainText('<LpButton icon="lucide:trash-2"> has no name')
  await expect(reports).not.toContainText("lucide:pencil")
  // A hotkey gives the button a title, which names it.
  await expect(reports).not.toContainText("lucide:copy")
})

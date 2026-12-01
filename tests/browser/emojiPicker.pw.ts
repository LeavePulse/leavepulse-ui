import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => page.goto("/tests/browser/?scenario=emoji-bits"))

test("search: Enter picks the first result; ↓ goes into the grid, arrows move, ↑ on the top row goes back", async ({ page }) => {
  const search = page.getByRole("textbox", { name: "Search emoji" })
  await search.fill("tada")
  await search.press("Enter")
  await expect(page.getByTestId("log")).toHaveText("🎉")
  await search.fill("")
  await search.press("ArrowDown")
  await expect(page.getByRole("button", { name: "thumbs up" })).toBeFocused()
  await page.keyboard.press("ArrowRight")
  await expect(page.getByRole("button", { name: "red heart" })).toBeFocused()
  await page.keyboard.press("ArrowUp")
  await expect(search).toBeFocused()
})

test("Shift keeps: a pick with Shift says keep, a plain one does not", async ({ page }) => {
  await page.getByRole("button", { name: "fire" }).click({ modifiers: ["Shift"] })
  await page.getByRole("button", { name: "fire" }).focus()
  await page.keyboard.press("Enter")
  await expect(page.getByTestId("log")).toHaveText("🔥+,🔥")
})

test("sets: a server set shows pictures, an unusable one is disabled, an unloaded one says loading; search spans sets", async ({ page }) => {
  await page.getByRole("radio", { name: "Server" }).or(page.getByRole("button", { name: "Server" })).click()
  await expect(page.getByRole("button", { name: ":party_blob:" }).locator("img")).toBeVisible()
  await expect(page.getByRole("button", { name: ":locked_one:" })).toBeDisabled()
  await page.getByRole("radio", { name: "Later" }).or(page.getByRole("button", { name: "Later" })).click()
  await expect(page.getByRole("status")).toHaveText("Loading…")
  await page.getByRole("textbox", { name: "Search emoji" }).fill("party")
  await expect(page.getByRole("button", { name: ":party_blob:" })).toBeVisible()
  await expect(page.getByRole("button", { name: "party popper" })).toBeVisible()
})

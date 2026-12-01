import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => page.goto("/tests/browser/?scenario=kit-asks"))

test("a switch whose action returns false flips back quietly: no error, no toast", async ({ page }) => {
  const sw = page.getByRole("switch", { name: "Beta" })
  await sw.click()
  await expect(sw).toHaveAttribute("aria-checked", "false")
  await expect(page.getByTestId("switch")).toHaveText("false 0")
  await page.getByTestId("allow").check()
  await sw.click()
  await expect(sw).toHaveAttribute("aria-checked", "true")
})

test("a code display takes a label and a hint, and is named by its label", async ({ page }) => {
  await expect(page.getByText("Pairing code")).toBeVisible()
  await expect(page.getByRole("group", { name: "Pairing code" })).toBeVisible()
  await expect(page.getByText("Type it on the device")).toBeVisible()
})

test("usePolling refresh({ throw: true }) rejects with the failure, and resolves once it works", async ({ page }) => {
  await page.getByTestId("retry").click()
  await expect(page.getByTestId("retried")).toHaveText("threw down")
  await page.getByTestId("heal").click()
  await page.getByTestId("retry").click()
  await expect(page.getByTestId("retried")).toHaveText("ok")
})

test("confirm-label: an armed button asks its own question, the second press goes through", async ({ page }) => {
  const buy = page.getByRole("button", { name: /Buy/ })
  await buy.click()
  await expect(page.locator("[data-lp-confirm-armed]")).toHaveText("Buy for 350?")
  await expect(page.getByTestId("bought")).toHaveText("0")
  await buy.click()
  await expect(page.getByTestId("bought")).toHaveText("1")
})

test("bar list: shares beside values, the tail unfolds and folds, select hands back the row's data", async ({ page }) => {
  const list = page.locator("[data-lp-bar-list]")
  await expect(list.getByRole("button", { name: "Alpha, 60, 60%" })).toBeVisible()
  await expect(list.getByRole("button", { name: /Gamma/ })).toHaveCount(0)
  const more = list.getByRole("button", { name: "+2 more" })
  await more.click()
  await expect(list.getByRole("button", { name: "Delta, 4, 4%" })).toBeVisible()
  await list.getByRole("button", { name: "Show less" }).click()
  await expect(list.getByRole("button", { name: /Gamma/ })).toHaveCount(0)
  await list.getByRole("button", { name: /Beta/ }).click()
  await expect(page.getByTestId("picked")).toHaveText("beta")
})

test("LpButton icon: alone it is a square icon button named by its aria-label; with a label it leads", async ({ page }) => {
  const only = page.getByRole("button", { name: "Delete key" })
  await expect(only.locator("svg")).toBeVisible()
  const box = await only.boundingBox()
  expect(Math.round(box!.width)).toBe(Math.round(box!.height))
  const withText = page.getByRole("button", { name: "Add" })
  await expect(withText.locator("svg")).toBeVisible()
  const b2 = await withText.boundingBox()
  expect(b2!.width).toBeGreaterThan(b2!.height)
})

test("a full-size drawer covers the screen without rounding, and still closes", async ({ page }) => {
  await page.getByTestId("open-full").click()
  const dialog = page.getByRole("dialog", { name: "Editor" })
  await expect(dialog).toBeVisible()
  await page.waitForTimeout(500)
  const box = await dialog.boundingBox()
  const vp = page.viewportSize()!
  expect(Math.round(box!.width)).toBe(vp.width)
  expect(await dialog.evaluate((el) => getComputedStyle(el).borderTopLeftRadius)).toBe("0px")
  await page.keyboard.press("Escape")
  await expect(dialog).toBeHidden()
})

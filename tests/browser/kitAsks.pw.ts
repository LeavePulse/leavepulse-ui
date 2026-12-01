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

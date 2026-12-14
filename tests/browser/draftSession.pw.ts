import { expect, test } from "./fixtures"

const open = async (page: import("@playwright/test").Page) => {
  await page.getByRole("button", { name: "Edit" }).click()
  return page.getByRole("dialog", { name: "Profile" })
}

test("a draft from the same version comes back by itself, Reset draft undoes it, secrets are never kept", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=draft-session")
  let dialog = await open(page)
  await dialog.getByLabel("Name").fill("Grace")
  await dialog.getByLabel("Secret").fill("hunter2")
  const stored = await page.evaluate(() => localStorage.getItem("draft-session:profile"))
  expect(stored).toContain("Grace")
  expect(stored).not.toContain("hunter2")
  await page.reload()
  await expect(page.getByTestId("peek")).toHaveText("waiting")
  dialog = await open(page)
  await expect(dialog.getByLabel("Name")).toHaveValue("Grace")
  await expect(dialog.getByLabel("Secret")).toHaveValue("")
  await expect(dialog.locator("[data-lp-draft-notice]")).toContainText("Restored a draft saved")
  await dialog.getByRole("button", { name: "Reset draft" }).click()
  await expect(dialog.getByLabel("Name")).toHaveValue("Ada")
  await expect(dialog.locator("[data-lp-draft-notice]")).toHaveCount(0)
  await expect(page.getByTestId("peek")).toHaveText("none")
})

test("a draft from another version is offered; Restore puts it back, Save clears it", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=draft-session")
  let dialog = await open(page)
  await dialog.getByLabel("Name").fill("Old edit")
  await page.keyboard.press("Escape")
  await page.getByRole("button", { name: "Bump" }).click()
  dialog = await open(page)
  const notice = dialog.locator("[data-lp-draft-notice]")
  await expect(notice).toContainText("Unsaved draft")
  await expect(dialog.getByLabel("Name")).toHaveValue("Ada")
  await notice.getByRole("button", { name: "Restore" }).click()
  await expect(dialog.getByLabel("Name")).toHaveValue("Old edit")
  await expect(notice).toContainText("Restored a draft")
  await dialog.getByRole("button", { name: "Save" }).click()
  await expect(page.getByTestId("record")).toHaveText("Old edit v3")
  await expect(page.getByTestId("peek")).toHaveText("none")
  dialog = await open(page)
  await expect(dialog.locator("[data-lp-draft-notice]")).toHaveCount(0)
})

test("the notice folds open instead of appearing at full height", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=draft-session")
  const dialog = await open(page)
  await dialog.getByLabel("Name").fill("Fold")
  await page.keyboard.press("Escape")
  await page.getByRole("button", { name: "Bump" }).click()
  // Sampled from before the dialog opens, so a fast fold cannot finish unseen.
  await page.evaluate(() => {
    const seen: number[] = []
    ;(window as unknown as { seen: number[] }).seen = seen
    const t0 = performance.now()
    const step = () => {
      const el = document.querySelector("[data-lp-draft-notice]")
      if (el) seen.push(el.getBoundingClientRect().height)
      if (performance.now() - t0 < 2000) requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  })
  await open(page)
  await page.waitForTimeout(2100)
  const heights = await page.evaluate(() => (window as unknown as { seen: number[] }).seen)
  expect(heights.length).toBeGreaterThan(3)
  expect(Math.min(...heights)).toBeLessThan(Math.max(...heights) / 2)
})

test("a drawer draws the notice from its draft prop, with auto start", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=draft-session")
  await page.getByRole("button", { name: "Note" }).click()
  await page.getByLabel("Note text").fill("remember the milk")
  await page.reload()
  await page.getByRole("button", { name: "Note" }).click()
  await expect(page.getByLabel("Note text")).toHaveValue("remember the milk")
  await expect(page.locator("[data-lp-drawer] [data-lp-draft-notice]")).toContainText("Restored a draft")
})

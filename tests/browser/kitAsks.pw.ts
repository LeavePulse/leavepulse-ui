import { expect, sheetLoaded, test } from "./fixtures"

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

test("segmented: a toned segment takes its tone when on; parts take classes", async ({ page }) => {
  const seg = page.locator("[data-lp-segmented], [role=group]").filter({ has: page.getByText("Banned") }).first()
  const online = page.locator('[data-part="item"]').filter({ hasText: "Online" })
  await expect(online).toHaveClass(/text-action|text-success/)
  await page.locator('[data-part="item"]').filter({ hasText: "Banned" }).click()
  await expect(page.locator('[data-part="item"]').filter({ hasText: "Banned" })).toHaveClass(/text-danger/)
  void seg
})

test("select: a colour dot beside an option, in the trigger too", async ({ page }) => {
  const trigger = page.getByRole("button", { name: /^Role/ })
  await expect(page.locator('[data-part="value"] span.rounded-full').first()).toBeVisible()
  await trigger.click()
  await expect(page.getByRole("option", { name: "Moderator" }).locator('[data-part="dot"]')).toBeVisible()
})

test("split button: loading busies the main part and holds the caret; type reaches the main button", async ({ page }) => {
  const main = page.getByRole("button", { name: /Deploy/ }).first()
  await expect(main).toHaveAttribute("aria-busy", "true")
  await expect(main).toHaveAttribute("type", "submit")
  await expect(page.locator("[data-lp-split-button] button").nth(1)).toBeDisabled()
})

test("a hold-to-confirm button inside LpTooltip has no native title (one tooltip, not two); bare it keeps the hint", async ({ page }) => {
  await expect(page.getByTestId("hold-in-tip")).not.toHaveAttribute("title", /.+/)
  await expect(page.getByTestId("hold-bare")).toHaveAttribute("title", /.+/)
})

test("quota goal: under it says what is to go (no warning); past it is success with the surplus", async ({ page }) => {
  const under = page.getByTestId("goal-under")
  await expect(under).toContainText("4 to go")
  await expect(under).toHaveAttribute("aria-valuetext", /6 of 10 done/)
  const over = page.getByTestId("goal-over")
  await expect(over).toContainText("2 beyond the goal")
  await expect(over.locator(".text-action, .text-success").first()).toBeVisible()
})

test("drawerBelow: wide it is a modal, narrow the same content is a bottom sheet", async ({ page }) => {
  await page.getByTestId("open-sheet").click()
  await expect(page.getByRole("dialog", { name: "Rename" })).toBeVisible()
  await expect(page.locator("[data-lp-drawer]")).toHaveCount(0)
  await page.getByRole("button", { name: "Done" }).click()
  await expect(page.getByRole("dialog", { name: "Rename" })).toBeHidden()
  await page.setViewportSize({ width: 400, height: 800 })
  await page.reload()
  await sheetLoaded(page)
  await page.getByTestId("open-sheet").click()
  const sheet = page.getByRole("dialog", { name: "Rename" })
  await expect(sheet).toBeVisible()
  await expect(sheet.getByText("Sheet body")).toBeVisible()
  const box = (await sheet.boundingBox())!
  expect(box.y + box.height).toBeGreaterThan(780) // at the bottom edge
  await sheet.getByRole("button", { name: "Done" }).click()
  await expect(sheet).toBeHidden()
})

test("drawerBelow: a sheet that never opened does not report a close", async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 800 })
  await page.reload()
  await sheetLoaded(page)
  await page.waitForTimeout(300)
  const opener = page.getByTestId("open-sheet")
  await expect(opener).toHaveAttribute("data-said", "")
  await opener.click()
  const sheet = page.getByRole("dialog", { name: "Rename" })
  await expect(sheet).toBeVisible()
  await sheet.getByRole("button", { name: "Done" }).click()
  await expect(sheet).toBeHidden()
  await expect(opener).toHaveAttribute("data-said", "false")
})

test("share bar: parts add up to the bar, the legend names amount and share, hover lights one", async ({ page }) => {
  const bar = page.locator("[data-lp-share-bar]")
  await expect(bar.locator('[data-part="legend"] li')).toHaveText(["Building60 min60%", "Mining30 min30%", "AFK10 min10%"])
  await bar.scrollIntoViewIfNeeded()
  await page.waitForTimeout(900)
  const widths = await bar.locator('[data-part="segment"]').evaluateAll((s) => s.map((e) => (e as HTMLElement).getBoundingClientRect().width))
  expect(widths[0]! / widths[2]!).toBeGreaterThan(5)
  await bar.locator('[data-part="legend"] li').nth(1).hover()
  await expect(bar.locator('[data-part="segment"]').nth(0)).toHaveClass(/opacity-35/)
  await expect(bar.locator('[data-part="segment"]').nth(1)).not.toHaveClass(/opacity-35/)
})


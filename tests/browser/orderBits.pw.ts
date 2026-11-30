import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => {
  await page.goto("/tests/browser/?scenario=order-bits")
})

test("sortable list: dragging a grip reorders the list", async ({ page }) => {
  const grip = page.getByRole("button", { name: "Reorder Deploy" })
  const target = page.getByRole("button", { name: "Reorder Build" })
  const a = (await grip.boundingBox())!
  const b = (await target.boundingBox())!
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
  await page.mouse.down()
  await page.mouse.move(b.x + b.width / 2, b.y + 2, { steps: 12 })
  await page.mouse.up()
  await expect(page.getByTestId("order")).toHaveText("Deploy,Build,Test,Notify")
})

test("sortable list: the row text is not a grip", async ({ page }) => {
  const text = page.getByText("Notify", { exact: true })
  const box = (await text.boundingBox())!
  await page.mouse.move(box.x + 5, box.y + 5)
  await page.mouse.down()
  await page.mouse.move(box.x + 5, box.y - 120, { steps: 10 })
  await page.mouse.up()
  await expect(page.getByTestId("order")).toHaveText("Build,Test,Deploy,Notify")
})

test("sortable list: keyboard picks up, moves, drops and cancels", async ({ page }) => {
  await page.getByRole("button", { name: "Reorder Build" }).focus()
  await page.keyboard.press("Space")
  await expect(page.getByRole("status").filter({ hasText: "Build picked up, position 1 of 4." })).toHaveCount(1)
  await page.keyboard.press("ArrowDown")
  await page.keyboard.press("ArrowDown")
  await expect(page.getByTestId("order")).toHaveText("Test,Deploy,Build,Notify")
  await expect(page.getByRole("button", { name: "Reorder Build" })).toBeFocused()
  await page.keyboard.press("Space")
  await expect(page.getByRole("status").filter({ hasText: "Build dropped at 3 of 4." })).toHaveCount(1)

  await page.keyboard.press("Space")
  await page.keyboard.press("End")
  await expect(page.getByTestId("order")).toHaveText("Test,Deploy,Notify,Build")
  await page.keyboard.press("Escape")
  await expect(page.getByTestId("order")).toHaveText("Test,Deploy,Build,Notify")

  await page.keyboard.press("Alt+ArrowUp")
  await expect(page.getByTestId("order")).toHaveText("Test,Build,Deploy,Notify")
})

test("split pane: dragging moves the divider within bounds, keys step, Enter folds", async ({ page }) => {
  const divider = page.getByRole("separator", { name: "Resize panes" })
  const root = (await page.locator("[data-lp-split-pane]").boundingBox())!
  const d = (await divider.boundingBox())!
  await page.mouse.move(d.x + d.width / 2, d.y + d.height / 2)
  await page.mouse.down()
  await page.mouse.move(root.x + root.width * 0.6, d.y + 20, { steps: 8 })
  await page.mouse.up()
  await expect(page.getByTestId("split")).toHaveText(/^(59\.\d+|60(\.\d+)?)$/)
  await page.mouse.move(root.x + root.width * 0.6, d.y + 20)
  await page.mouse.down()
  await page.mouse.move(root.x + root.width * 0.95, d.y + 20, { steps: 8 })
  await page.mouse.up()
  await expect(page.getByTestId("split")).toHaveText("80")

  await divider.focus()
  await page.keyboard.press("ArrowLeft")
  await expect(page.getByTestId("split")).toHaveText("78")
  await page.keyboard.press("Enter")
  await expect(page.getByTestId("split")).toHaveText("0")
  await expect(divider).toHaveAttribute("aria-valuenow", "0")
  await page.keyboard.press("Enter")
  await expect(page.getByTestId("split")).toHaveText("78")
})

test("sortable list: a row's right-click menu moves it, the ends disabled where they are", async ({ page }) => {
  await page.getByText("Deploy", { exact: true }).click({ button: "right" })
  await page.getByRole("menuitem", { name: "Move to top" }).click()
  await expect(page.getByTestId("order")).toHaveText("Deploy,Build,Test,Notify")
  await page.getByText("Deploy", { exact: true }).click({ button: "right" })
  await expect(page.getByRole("menuitem", { name: "Move up" })).toHaveAttribute("aria-disabled", "true")
  await page.getByRole("menuitem", { name: "Move to bottom" }).click()
  await expect(page.getByTestId("order")).toHaveText("Build,Test,Notify,Deploy")
})

test("split pane: the divider's right-click menu folds, unfolds and resets", async ({ page }) => {
  const divider = page.getByRole("separator", { name: "Resize panes" })
  await divider.click({ button: "right" })
  await page.getByRole("menuitem", { name: "Collapse" }).click()
  await expect(page.getByTestId("split")).toHaveText("0")
  await divider.click({ button: "right" })
  await page.getByRole("menuitem", { name: "Expand" }).click()
  await expect(page.getByTestId("split")).toHaveText("40")
  await divider.focus()
  await page.keyboard.press("ArrowRight")
  await divider.click({ button: "right" })
  await page.getByRole("menuitem", { name: "Reset size" }).click()
  await expect(page.getByTestId("split")).toHaveText("50")
})

import { expect, test } from "./fixtures"

const log = (page: import("@playwright/test").Page) => page.getByTestId("log")

test.beforeEach(async ({ page }) => {
  await page.goto("/tests/browser/?scenario=confirm-press")
})

test.describe("confirm=again", () => {
  test("the first click arms, the second goes through", async ({ page }) => {
    const button = page.getByRole("button", { name: "Delete" })
    await button.click()
    await expect(log(page)).toHaveText("")
    await expect(button.locator("[data-lp-confirm-armed]")).toHaveText("Confirm?")
    // The armed overlay stays out of the button's name.
    await expect(page.getByRole("button", { name: "Delete", exact: true })).toBeVisible()
    await button.click()
    await expect(log(page)).toHaveText("again")
    await expect(button.locator("[data-lp-confirm-armed]")).toHaveCount(0)
  })

  test("an icon-only button asks with a tick that fits it", async ({ page }) => {
    const button = page.getByRole("button", { name: "Trash row" })
    await button.click()
    const armed = button.locator("[data-lp-confirm-armed]")
    await expect(armed.locator("svg")).toBeVisible()
    await expect(armed).toHaveText("")
    await expect(button).toHaveAttribute("title", "Confirm?")
    expect(await button.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
    await button.click()
    await expect(log(page)).toHaveText("icon")
    await expect(button).not.toHaveAttribute("title")
  })

  test("an armed button disarms on its own, and on Escape", async ({ page }) => {
    const button = page.getByRole("button", { name: "Delete" })
    await button.click()
    await expect(button.locator("[data-lp-confirm-armed]")).toHaveCount(0, { timeout: 2000 })
    await button.click()
    await page.keyboard.press("Escape")
    await expect(button.locator("[data-lp-confirm-armed]")).toHaveCount(0)
    await button.click()
    await expect(log(page)).toHaveText("")
  })
})

test.describe("confirm=hold", () => {
  test("a plain click does nothing", async ({ page }) => {
    await page.getByRole("button", { name: "Remove" }).click()
    await page.waitForTimeout(600)
    await expect(log(page)).toHaveText("")
  })

  test("a short press says to hold where the eye is, a hold takes the words away", async ({ page }) => {
    const button = page.getByRole("button", { name: "Remove" })
    const tip = page.locator("[data-lp-hold-tip]")
    await expect(tip).toHaveCount(0)
    await button.click()
    await expect(tip).toHaveText("Press and hold to confirm")
    await expect(tip).toBeVisible()
    const near = await Promise.all([tip.boundingBox(), button.boundingBox()])
    expect(near[0]!.x).toBeGreaterThanOrEqual(0)
    expect(Math.min(Math.abs(near[0]!.y + near[0]!.height - near[1]!.y), Math.abs(near[0]!.y - near[1]!.y - near[1]!.height))).toBeLessThan(14)
    await page.mouse.down()
    await expect(tip).toHaveCount(0)
    await expect(log(page)).toHaveText("hold", { timeout: 2000 })
    await page.mouse.up()
  })

  test("in a dialog the words stand over it, and the dialog stays", async ({ page }) => {
    await page.getByRole("button", { name: "Hold in a dialog" }).click()
    await page.getByRole("button", { name: "Erase", exact: true }).click()
    const tip = page.locator("[data-lp-hold-tip]")
    await expect(tip).toBeVisible()
    const above = await tip.evaluate((el) => {
      const z = (node: Element | null) => { let top = 0; for (; node; node = node.parentElement) top = Math.max(top, Number(getComputedStyle(node).zIndex) || 0); return top }
      return z(el) > z(document.querySelector('[role="alertdialog"], [role="dialog"]'))
    })
    expect(above).toBe(true)
    await expect(page.getByText("They cannot be brought back.")).toBeVisible()
    await expect(log(page)).toHaveText("")
  })

  test("a press elsewhere takes the words away", async ({ page }) => {
    await page.getByRole("button", { name: "Remove" }).click()
    await expect(page.locator("[data-lp-hold-tip]")).toBeVisible()
    await page.mouse.click(600, 20)
    await expect(page.locator("[data-lp-hold-tip]")).toHaveCount(0, { timeout: 1200 })
  })

  test("the words go on their own", async ({ page }) => {
    await page.getByRole("button", { name: "Remove" }).focus()
    await page.keyboard.press("Enter")
    await expect(page.locator("[data-lp-hold-tip]")).toBeVisible()
    await expect(page.locator("[data-lp-hold-tip]")).toHaveCount(0, { timeout: 5000 })
    await expect(log(page)).toHaveText("")
  })

  test("holding the pointer for holdMs goes through once", async ({ page }) => {
    const button = page.getByRole("button", { name: "Remove" })
    await button.hover()
    await page.mouse.down()
    await expect(log(page)).toHaveText("hold", { timeout: 2000 })
    await page.mouse.up()
    await page.waitForTimeout(300)
    await expect(log(page)).toHaveText("hold")
  })

  test("letting go early sends nothing", async ({ page }) => {
    await page.getByRole("button", { name: "Remove" }).hover()
    await page.mouse.down()
    await page.waitForTimeout(150)
    await page.mouse.up()
    await page.waitForTimeout(500)
    await expect(log(page)).toHaveText("")
  })

  test("holding Space on the focused button goes through", async ({ page }) => {
    await page.getByRole("button", { name: "Remove" }).focus()
    await page.keyboard.down(" ")
    await expect(log(page)).toHaveText("hold", { timeout: 2000 })
    await page.keyboard.up(" ")
    await expect(log(page)).toHaveText("hold")
  })

  test("the hotkey confirms by pressing twice", async ({ page }) => {
    await page.keyboard.press("Shift+D")
    await expect(log(page)).toHaveText("")
    await page.keyboard.press("Shift+D")
    await expect(log(page)).toHaveText("hold")
  })
})

test.describe("LpSlideConfirm", () => {
  const knob = (page: import("@playwright/test").Page) => page.getByRole("slider", { name: "Slide to wipe" })

  async function slide(page: import("@playwright/test").Page, share: number) {
    const k = await knob(page).boundingBox()
    const track = await page.locator("[data-lp-slide-confirm]").boundingBox()
    if (!k || !track) throw new Error("no slider")
    const y = k.y + k.height / 2
    await page.mouse.move(k.x + k.width / 2, y)
    await page.mouse.down()
    const to = k.x + k.width / 2 + (track.width - k.width) * share
    await page.mouse.move(to, y, { steps: 12 })
    await page.mouse.up()
  }

  test("sliding to the end confirms and runs the action", async ({ page }) => {
    await slide(page, 1)
    await expect(log(page)).toHaveText("slide,done")
    await expect(page.locator("[data-lp-slide-confirm]")).toHaveAttribute("data-state", "done")
  })

  test("letting go halfway slides back and sends nothing", async ({ page }) => {
    await slide(page, 0.5)
    await expect(knob(page)).toHaveAttribute("aria-valuenow", "0")
    await expect(log(page)).toHaveText("")
  })

  test("End on the focused knob confirms", async ({ page }) => {
    await knob(page).focus()
    await page.keyboard.press("ArrowRight")
    await expect(knob(page)).toHaveAttribute("aria-valuenow", "25")
    await page.keyboard.press("End")
    await expect(log(page)).toHaveText("slide,done")
  })

  test("a failed action slides back and reports the error", async ({ page }) => {
    await page.goto("/tests/browser/?scenario=confirm-press&fail")
    await slide(page, 1)
    await expect(log(page)).toHaveText("slide,error")
    await expect(knob(page)).toHaveAttribute("aria-valuenow", "0")
  })
})

test.describe("requireText", () => {
  test("confirm stays off until the exact text is typed; Enter then confirms", async ({ page }) => {
    await page.getByRole("button", { name: "Destroy database" }).click()
    const dialog = page.getByRole("alertdialog")
    const go = dialog.getByRole("button", { name: "Destroy" })
    await expect(dialog.getByText("prod-db", { exact: true })).toBeVisible()
    await expect(go).toBeDisabled()
    const field = dialog.getByRole("textbox", { name: /Type prod-db to confirm/ })
    await field.fill("prod")
    await field.press("Enter")
    await expect(log(page)).toHaveText("")
    await expect(go).toBeDisabled()
    await field.fill(" prod-db ")
    await expect(go).toBeEnabled()
    await field.press("Enter")
    await expect(log(page)).toHaveText("typed,destroyed")
    await expect(dialog).toHaveCount(0)
  })

  test("the field starts empty each time the dialog opens", async ({ page }) => {
    await page.getByRole("button", { name: "Destroy database" }).click()
    const dialog = page.getByRole("alertdialog")
    await dialog.getByRole("textbox").fill("prod-db")
    await page.keyboard.press("Escape")
    await expect(dialog).toHaveCount(0)
    await page.getByRole("button", { name: "Destroy database" }).click()
    await expect(page.getByRole("alertdialog").getByRole("textbox")).toHaveValue("")
    await expect(page.getByRole("alertdialog").getByRole("button", { name: "Destroy" })).toBeDisabled()
  })
})

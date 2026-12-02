import { expect, test } from "./fixtures"
import type { Locator } from "@playwright/test"

test.beforeEach(async ({ page }) => page.goto("/tests/browser/?scenario=panel-asks-116"))

const centreY = (box: { y: number; height: number }) => box.y + box.height / 2

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox()
  expect(box).not.toBeNull()
  return box!
}

test.describe("LpRadioGroup", () => {
  test("a badge sits on the label's line, beside the label in a list", async ({ page }) => {
    const list = page.getByTestId("list")
    await expect(list.locator('[data-part="badge"]')).toHaveCount(2)
    const paper = list.locator('[data-part="option"]', { hasText: "Paper" })
    const badge = paper.locator('[data-part="badge"]')
    await expect(badge).toContainText("Recommended")
    await expect(list.locator('[data-part="option"]', { hasText: "Fabric" }).locator('[data-part="badge"]')).toContainText("Beta")
    const label = await boxOf(paper.getByText("Paper", { exact: true }))
    const chip = await boxOf(badge)
    expect(Math.abs(centreY(chip) - centreY(label))).toBeLessThan(6)
    // Right after the words, not pushed to the far edge of the row.
    expect(chip.x).toBeGreaterThanOrEqual(label.x + label.width)
    expect(chip.x - (label.x + label.width)).toBeLessThan(16)
  })

  test("in cards the badge ends the card's header line", async ({ page }) => {
    const cards = page.getByTestId("cards")
    const card = cards.locator('[data-part="option"]', { hasText: "Fabric" })
    const label = await boxOf(card.getByText("Fabric", { exact: true }))
    const chip = await boxOf(card.locator('[data-part="badge"]'))
    const frame = await boxOf(card)
    expect(Math.abs(centreY(chip) - centreY(label))).toBeLessThan(6)
    // The card's padding is all that is left between the badge and its edge.
    expect(frame.x + frame.width - (chip.x + chip.width)).toBeLessThanOrEqual(16)
    expect(chip.x - (label.x + label.width)).toBeGreaterThan(16)
  })

  test("a disabled option without a description shows its reason as one", async ({ page }) => {
    const list = page.getByTestId("list")
    const forge = list.getByRole("radio", { name: "Forge" })
    await expect(forge).toBeDisabled()
    await expect(forge).toHaveAccessibleDescription("Needs a paid plan")
    await expect(list.locator('[data-part="option"]', { hasText: "Forge" }).locator('[data-part="description"]')).toHaveText("Needs a paid plan")
  })

  test("a disabled option keeps its own description and shows the reason as a tooltip", async ({ page }) => {
    const list = page.getByTestId("list")
    const vanilla = list.locator('[data-part="option"]', { hasText: "Vanilla" })
    await expect(vanilla.locator('[data-part="description"]')).toHaveText("No mods")
    await expect(vanilla).not.toContainText("Retired")
    await vanilla.getByText("No mods").hover()
    await expect(page.locator("[data-lp-tooltip]", { hasText: "Retired" })).toBeVisible()
  })

  test("the reason tooltip also opens on a disabled option without a description", async ({ page }) => {
    await page.getByTestId("cards").locator('[data-part="option"]', { hasText: "Forge" }).getByText("Needs a paid plan").hover()
    await expect(page.locator("[data-lp-tooltip]", { hasText: "Needs a paid plan" })).toBeVisible()
  })

  test("an enabled option has no tooltip", async ({ page }) => {
    await page.getByTestId("list").locator('[data-part="option"]', { hasText: "Paper" }).getByText("Paper", { exact: true }).hover()
    await page.waitForTimeout(500)
    await expect(page.locator("[data-lp-tooltip]")).toHaveCount(0)
  })
})

test.describe("LpStepper navigable", () => {
  test("completed steps are buttons; the current and pending ones are not", async ({ page }) => {
    const stepper = page.getByTestId("completed")
    const buttons = stepper.getByRole("button")
    await expect(buttons).toHaveCount(2)
    await expect(buttons.nth(0)).toContainText("Plan")
    await expect(buttons.nth(1)).toContainText("Region")
    await expect(buttons.nth(0)).toHaveAttribute("type", "button")
    await expect(stepper.getByRole("button", { name: /Software/ })).toHaveCount(0)
    await expect(stepper.getByRole("button", { name: /Review/ })).toHaveCount(0)
  })

  test("a click moves to the step", async ({ page }) => {
    const stepper = page.getByTestId("completed")
    await stepper.getByRole("button", { name: /Plan/ }).click()
    await expect(page.getByTestId("done")).toHaveText("0")
    // Back at the start nothing is finished, so nothing is a button.
    await expect(stepper.getByRole("button")).toHaveCount(0)
  })

  test("Enter and Space press a focused step, and Tab draws the focus ring", async ({ page }) => {
    const stepper = page.getByTestId("completed")
    await stepper.getByRole("button", { name: /Plan/ }).focus()
    await page.keyboard.press("Tab")
    const region = stepper.getByRole("button", { name: /Region/ })
    await expect(region).toBeFocused()
    expect(await region.evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe("none")
    await page.keyboard.press("Enter")
    await expect(page.getByTestId("done")).toHaveText("1")
    await expect(stepper.getByRole("button")).toHaveCount(1)
    await stepper.getByRole("button", { name: /Plan/ }).focus()
    await page.keyboard.press("Space")
    await expect(page.getByTestId("done")).toHaveText("0")
  })

  test('"all" makes every step but the current one a button, and hands back keys', async ({ page }) => {
    const stepper = page.getByTestId("all")
    await expect(stepper.getByRole("button")).toHaveCount(3)
    await expect(stepper.getByRole("button", { name: /Region/ })).toHaveCount(0)
    await stepper.getByRole("button", { name: /Review/ }).click()
    await expect(page.getByTestId("anywhere")).toHaveText("review")
    await expect(stepper.getByRole("button", { name: /Region/ })).toHaveCount(1)
    await expect(stepper.getByRole("button", { name: /Review/ })).toHaveCount(0)
  })

  test("without v-model:current no step is a button", async ({ page }) => {
    await expect(page.getByTestId("unbound").getByRole("button")).toHaveCount(0)
  })
})

test.describe("required marks", () => {
  test("a required checkbox marks its label and stays aria-required", async ({ page }) => {
    const boxes = page.getByTestId("boxes")
    const accept = boxes.getByRole("checkbox", { name: "Accept the rules" })
    await expect(accept).toHaveAttribute("aria-required", "true")
    const row = boxes.locator("[data-lp-checkbox]").first()
    const mark = row.locator(".text-danger")
    await expect(mark).toHaveText("*")
    await expect(mark).toHaveAttribute("aria-hidden", "true")
    const words = await boxOf(row.getByText("Accept the rules"))
    expect(Math.abs(centreY(await boxOf(mark)) - centreY(words))).toBeLessThan(6)
  })

  test("with a description the mark stays on the label's line", async ({ page }) => {
    const row = page.getByTestId("boxes").locator("[data-lp-checkbox]").nth(1)
    await expect(row.locator(".text-danger")).toHaveCount(1)
    const mark = await boxOf(row.locator(".text-danger"))
    const words = await boxOf(row.getByText("Share usage data"))
    const description = await boxOf(row.getByText("Anonymous, once a day."))
    expect(Math.abs(centreY(mark) - centreY(words))).toBeLessThan(6)
    expect(mark.y).toBeLessThan(description.y)
  })

  test("a required switch marks its label too", async ({ page }) => {
    const boxes = page.getByTestId("boxes")
    await expect(boxes.getByRole("switch", { name: "Start on boot" })).toHaveAttribute("aria-required", "true")
    await expect(boxes.locator("[data-lp-switch] .text-danger")).toHaveText("*")
  })

  test("inside a required LpFormField the field's mark is the only one", async ({ page }) => {
    const grouped = page.getByTestId("grouped")
    await expect(grouped.locator(".text-danger")).toHaveCount(1)
    await expect(grouped.locator("[data-lp-checkbox] .text-danger")).toHaveCount(0)
    // The field names the box (its label is "Consent"), so it is found by role alone.
    await expect(grouped.getByRole("checkbox")).toHaveAttribute("aria-required", "true")
  })
})

test.describe("LpCheckbox description slot and error line", () => {
  /* Where the words of a message line start: its box plus its inline-start padding. */
  const textStart = (locator: Locator) =>
    locator.evaluate((el) => el.getBoundingClientRect().left + parseFloat(getComputedStyle(el).paddingInlineStart))

  test("the description slot holds a link and still describes the box", async ({ page }) => {
    const eula = page.getByTestId("eula")
    const box = eula.getByRole("checkbox", { name: "I accept the EULA" })
    const link = eula.locator('[data-part="description"]').getByRole("link", { name: "Read the EULA" })
    await expect(link).toBeVisible()
    await expect(box).toHaveAccessibleDescription(/You accept it yourself\. Read the EULA/)
    // The link follows itself; it does not tick the box around it.
    await link.click()
    await expect(page).toHaveURL(/#eula$/)
    await expect(box).toHaveAttribute("aria-checked", "false")
  })

  test("a checkbox's error starts where its label does, not under the box", async ({ page }) => {
    const field = page.getByTestId("eula").locator("[data-lp-form-field]").first()
    const error = field.locator('[data-part="error"]')
    await expect(error).toHaveText("Accept the EULA to go on")
    const words = await boxOf(field.getByText("I accept the EULA"))
    expect(Math.abs((await textStart(error)) - words.x)).toBeLessThan(2)
  })

  test("a switch's error starts where its label does", async ({ page }) => {
    const field = page.getByTestId("eula").locator("[data-lp-form-field]").nth(1)
    const error = field.locator('[data-part="error"]')
    await expect(error).toHaveText("Turn it on")
    const words = await boxOf(field.getByText("Keep running"))
    expect(Math.abs((await textStart(error)) - words.x)).toBeLessThan(2)
  })
})

test("LpButton iconEnd draws its icon after the label, centred on its line", async ({ page }) => {
  const button = page.getByTestId("icon-end").getByRole("button", { name: "Next" })
  // Where the label's words end: a range over the button's own text node.
  const wordsEnd = await button.evaluate((el) => {
    const text = [...el.childNodes].find((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim())!
    const range = document.createRange()
    range.selectNodeContents(text)
    const r = range.getBoundingClientRect()
    return { right: r.right, mid: r.top + r.height / 2 }
  })
  const icon = await boxOf(button.locator("[data-part=icon]"))
  expect(icon.x).toBeGreaterThan(wordsEnd.right - 1)
  expect(Math.abs(centreY(icon) - wordsEnd.mid)).toBeLessThan(2)
})

test("a busy alert turns only an icon that is a turn; any other breathes", async ({ page }) => {
  const icons = page.getByTestId("busy-icons").locator("[data-part=icon] svg, [data-part=icon] [class*=animate]")
  const anim = (title: string) =>
    page.getByTestId("busy-icons").locator("[data-lp-alert]", { hasText: title }).locator("[data-part=icon] *").first()
      .evaluate((el) => getComputedStyle(el).animationName)
  await expect(icons.first()).toBeAttached()
  expect(await anim("Reconnecting")).toBe("pulse")
  expect(await anim("Syncing")).toBe("spin")
})

test("a log's info lines draw no rail; a warning's rail stays", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=panel-asks-116")
  const rail = (text: string) =>
    page.getByTestId("log-rails").locator("[data-part=row]", { hasText: text }).locator("[data-part=rail]")
      .evaluate((el) => getComputedStyle(el).backgroundColor)
  expect(await rail("plain info")).toBe("rgba(0, 0, 0, 0)")
  expect(await rail("a warning")).not.toBe("rgba(0, 0, 0, 0)")
})

test("a menu item's disabledReason turns it off and is written under it, readable, describing it", async ({ page }) => {
  await page.getByTestId("menu-reason").getByRole("button", { name: "Actions" }).click()
  const start = page.getByRole("menuitem", { name: /Start/ })
  await expect(start).toHaveAttribute("aria-disabled", "true")
  await expect(start).toHaveAccessibleDescription("The server is already running")
  const reason = start.locator("[data-part=reason]")
  await expect(reason).toBeVisible()
  expect(await reason.evaluate((el) => getComputedStyle(el.closest("[data-part=item]")!).opacity)).toBe("1")
  // The keyboard passes it by, as any disabled item.
  await page.keyboard.press("ArrowDown")
  await expect(page.getByRole("menuitem", { name: "Stop" })).toBeFocused()
})

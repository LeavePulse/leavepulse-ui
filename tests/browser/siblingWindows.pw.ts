import type { Page } from "@playwright/test"
import { expect, sheetLoaded, test } from "./fixtures"

const PHONE = { width: 390, height: 844 }
const DESK = { width: 1440, height: 900 }
const focusIn = (page: Page, name: string) => page.getByRole("dialog", { name }).evaluate((el) => el.contains(document.activeElement))

for (const size of [DESK, PHONE])
  for (const [under, over] of [["modal", "modal"], ["modal", "drawer"], ["drawer", "modal"], ["drawer", "drawer"]] as const)
    for (const order of over === "modal" ? ["after", "before", "inside"] : ["after", "before"])
      test(`sibling windows, ${size.width}px: ${over} over ${under}, ${order} it in the template`, async ({ page }) => {
        await page.setViewportSize(size)
        await page.goto(`/tests/browser/?scenario=sibling-windows&under=${under}&over=${over}&${order}`)
        await sheetLoaded(page)
        const below = page.getByRole("dialog", { name: "Under" })
        const top = page.getByRole("dialog", { name: "Over" })
        await page.locator("[data-test=open]").click()
        await expect(below).toBeVisible()
        for (const leave of ["escape", "cross"]) {
          await page.locator("[data-test=ask]").click()
          await expect(top).toBeVisible()
          // A real press: whatever covers the button takes it.
          await page.locator("[data-test=over-press]").click({ timeout: 5000 })
          await expect(page.locator("[data-test=over-press]")).toHaveText(leave === "escape" ? "Press 1" : "Press 2")
          expect(await focusIn(page, "Over")).toBe(true)
          for (let i = 0; i < 6; i++) {
            await page.keyboard.press("Tab")
            expect(await focusIn(page, "Over")).toBe(true)
          }
          await top.getByRole("textbox").click()
          await page.keyboard.type("x")
          await expect(top.getByRole("textbox")).toHaveValue(leave === "escape" ? "x" : "xx")
          if (leave === "escape") await page.keyboard.press("Escape")
          else await top.locator("[data-part=close]").click()
          await expect(top).toHaveCount(0)
          await expect(below).toBeVisible()
          await page.locator("[data-test=under-press]").click({ timeout: 5000 })
          await expect(page.locator("[data-test=under-press]")).toHaveText(leave === "escape" ? "Count 1" : "Count 2")
          expect(await focusIn(page, "Under")).toBe(true)
        }
        await page.keyboard.press("Escape")
        await expect(below).toHaveCount(0)
        await expect(page.locator("[data-test=open]")).toBeFocused()
        await page.locator("[data-test=open]").click()
        await expect(below).toBeVisible()
      })

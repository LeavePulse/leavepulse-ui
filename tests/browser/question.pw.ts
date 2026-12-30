import type { Page } from "@playwright/test"
import type { Ref } from "vue"
import { expect, test } from "./fixtures"

declare const busy: Ref<boolean>
declare const error: Ref<string>
declare const allow: Ref<boolean>
declare const log: Ref<string[]>

const open = (page: Page, query = "") => page.goto(`/tests/browser/?scenario=question${query}`)
const said = (page: Page) => page.evaluate(() => [...log.value])

test("a press on an option is the answer; it folds, and can be changed", async ({ page }) => {
  await open(page)
  const q = page.getByTestId("q")
  await q.getByRole("button", { name: /^30 days/ }).focus()
  await page.keyboard.press("Enter")
  await expect(q.locator("[data-part=answer]")).toHaveText("30 days")
  await expect(q.locator("[data-part=status]")).toHaveText("Sent")
  // The option is gone; the focus is on what took its place.
  await expect(q.locator("[data-part=answered]")).toBeFocused()
  expect(await said(page)).toEqual(["30|false"])
  await q.getByRole("button", { name: "Change" }).click()
  await expect(q.locator("[data-part=option]").first()).toBeFocused()
  expect(await said(page)).toEqual(["30|false", "change"])
})

test("a change that is refused leaves the answer", async ({ page }) => {
  await open(page)
  const q = page.getByTestId("q")
  await q.getByRole("button", { name: /^14 days/ }).click()
  await page.evaluate(() => void (allow.value = false))
  await q.getByRole("button", { name: "Change" }).click()
  await expect(q.locator("[data-part=answer]")).toHaveText("14 days")
  expect(await said(page)).toEqual(["14|false"])
})

test("an answer in words: sent by Ctrl+Enter, left by Escape, there again to be corrected", async ({ page }) => {
  await open(page)
  const q = page.getByTestId("q")
  await q.getByRole("button", { name: "Answer in your own words" }).click()
  const box = q.getByRole("textbox")
  await expect(box).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(box).toHaveCount(0)
  await expect(q.getByRole("button", { name: "Answer in your own words" })).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(q.getByRole("button", { name: "Answer", exact: true })).toBeDisabled()
  await box.fill("  Two months  ")
  await page.keyboard.press("Control+Enter")
  await expect(q.locator("[data-part=answer]")).toHaveText("Two months")
  expect(await said(page)).toEqual(["Two months|true"])

  const free = page.getByTestId("free")
  await free.getByRole("button", { name: "Change" }).click()
  await expect(free.getByRole("textbox")).toHaveValue("Notes")
})

test("while it is on its way nothing else can be pressed, and a refusal says so", async ({ page }) => {
  await open(page)
  const q = page.getByTestId("q")
  await page.evaluate(() => void (busy.value = true))
  await expect(q.getByRole("button", { name: /^14 days/ })).toBeDisabled()
  await page.evaluate(() => ((busy.value = false), void (error.value = "The job has ended already")))
  await expect(q.getByRole("alert")).toHaveText("The job has ended already")
  await expect(q.getByRole("button", { name: /^14 days/ })).toBeEnabled()
  await expect(q.getByRole("button", { name: /^Keep them all/ })).toBeDisabled()
  await expect(q).toHaveAccessibleName("How long should backups be kept?")
})

test("folded, it is its title; a press opens it on the first answer", async ({ page }) => {
  await open(page)
  const q = page.getByTestId("inline")
  await expect(q.getByRole("button")).toHaveCount(1)
  await q.getByRole("button", { name: /^When shall I/ }).click()
  await expect(q.getByRole("button", { name: "Today" })).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(q.locator("[data-part=answer]")).toHaveText("Today")
})

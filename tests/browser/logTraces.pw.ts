import type { Page } from "@playwright/test"
import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => page.goto("/tests/browser/?scenario=log-traces"))

const rows = (page: Page, id: string) => page.getByTestId(id).locator("[data-log-row]")

test("a stack trace is one row under the line that logged it, folded behind a toggle", async ({ page }) => {
  await expect(rows(page, "small")).toHaveCount(3)
  const failed = rows(page, "small").nth(1)
  await expect(failed).toContainText("request failed")
  await expect(failed).not.toContainText("Session.java")
  const toggle = failed.getByRole("button", { name: "+6 lines" })
  await expect(toggle).toHaveAttribute("aria-expanded", "false")
  await toggle.click()
  await expect(failed.locator("[data-part=trace]")).toContainText("Caused by: java.io.IOException")
  await expect(failed.getByRole("button", { name: "Hide trace" })).toHaveAttribute("aria-expanded", "true")
  await failed.getByRole("button", { name: "Hide trace" }).click()
  await expect(failed.locator("[data-part=trace]")).toHaveCount(0)
  // Shown as it came, every line is its own row.
  await expect(rows(page, "raw")).toHaveCount(9)
})

test("the trace counts once: one error in the level chips, one hit for a search inside it, which opens it", async ({ page }) => {
  const levels = page.getByTestId("small").getByRole("group", { name: "Levels" })
  await expect(levels.getByRole("button", { name: /error/i })).toContainText("1")
  const search = page.getByTestId("small").getByRole("searchbox", { name: "Search logs" })
  await search.fill("com.acme")
  await expect(page.getByTestId("small")).toContainText("– / 1")
  const failed = rows(page, "small").nth(1)
  await expect(failed.locator("[data-part=trace] mark").first()).toHaveText("com.acme")
})

test("in a long stream rows keep one height; an opened trace shows under the stream", async ({ page }) => {
  const viewer = page.getByTestId("many")
  const toggle = viewer.getByRole("button", { name: "+6 lines" })
  await expect(toggle).toBeVisible()
  const row = viewer.locator("[data-log-row]").filter({ hasText: "crash" })
  expect(Math.round((await row.boundingBox())!.height)).toBe(20)
  await toggle.click()
  await expect(viewer.locator("pre[data-part=trace-below]")).toContainText("... 12 more")
  expect(Math.round((await row.boundingBox())!.height)).toBe(20)
})

test("a gap row says what was skipped and asks the app for it; a re-read range does not show a line twice", async ({ page }) => {
  const viewer = page.getByTestId("stream")
  const gap = viewer.locator("[data-gap]")
  await expect(gap).toContainText("Skipped ~12")
  await gap.getByRole("button", { name: "Load" }).click()
  await expect(page.getByTestId("asked")).toHaveText("3")
  await expect(gap).toHaveCount(0)
  await expect(rows(page, "stream")).toHaveText([/boot/, /say hello/, /hello/, /skipped one/, /skipped two/, /after the gap/])
})

test("the user's own command is marked apart, and the toolbar can hide them", async ({ page }) => {
  const viewer = page.getByTestId("stream")
  const typed = viewer.locator("[data-origin=input]")
  await expect(typed).toContainText("say hello")
  await expect(typed).toContainText("you")
  await viewer.getByRole("button", { name: "Hide my commands" }).click()
  await expect(typed).toHaveCount(0)
  await expect(viewer.getByRole("button", { name: "Hide my commands" })).toHaveAttribute("aria-pressed", "true")
})

test("a row without a time keeps the time column, so its message lines up with the timed rows", async ({ page }) => {
  const messages = page.getByTestId("mixed").locator("[data-log-row] [data-part=message]")
  await expect(messages).toHaveCount(2)
  const [a, b] = await messages.evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().left)))
  expect(b).toBe(a)
})

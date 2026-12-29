import type { Locator } from "@playwright/test"

import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => page.goto("/tests/browser/?scenario=narrow-heads"))

const PAIRS = [
  ["Payment methods", "Export everything"],
  ["Keycards", "Request a new key"],
  ["Error Lens", "Install extension"],
] as const

const boxOf = async (locator: Locator) => {
  const box = await locator.boundingBox()
  if (!box) throw new Error("not drawn")
  return box
}

test("in a narrow place the actions go under the heading instead of squeezing it", async ({ page }) => {
  const place = page.getByTestId("box-260")
  const edge = await boxOf(place)
  for (const [heading, action] of PAIRS) {
    const title = await boxOf(place.getByText(heading, { exact: true }))
    const button = await boxOf(place.getByRole("button", { name: action }))
    expect(button.y, `${action} is under ${heading}`).toBeGreaterThanOrEqual(title.y + title.height)
    expect(button.x + button.width, `${action} stays inside`).toBeLessThanOrEqual(edge.x + edge.width + 1)
  }
})

test("with room the actions stay beside the heading", async ({ page }) => {
  const place = page.getByTestId("box-720")
  for (const [heading, action] of PAIRS) {
    const title = await boxOf(place.getByText(heading, { exact: true }))
    const button = await boxOf(place.getByRole("button", { name: action }))
    expect(button.x, `${action} is beside ${heading}`).toBeGreaterThan(title.x)
    expect(button.y, `${action} shares the row`).toBeLessThan(title.y + title.height + 24)
  }
})

import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => {
  await page.goto("/tests/browser/?scenario=log-tools")
  await expect(page.locator("[data-log-row]")).toHaveCount(4)
})

test("a regular expression filters, and a broken one says so without failing", async ({ page }) => {
  await page.getByRole("button", { name: "Regular expression" }).click()
  const search = page.getByRole("searchbox", { name: "Search logs" })
  await search.fill("job 4[12]")
  await expect(page.locator("[data-log-row]")).toHaveCount(2)
  await search.fill("(")
  await expect(page.getByText("Invalid pattern")).toBeVisible()
})

test("source chips, time range and repeats narrow the stream", async ({ page }) => {
  await page.getByRole("group", { name: "Sources" }).getByRole("button", { name: "db" }).click()
  await expect(page.locator("[data-log-row]")).toHaveCount(1)
  await page.getByRole("group", { name: "Sources" }).getByRole("button", { name: "db" }).click()
  await page.getByRole("button", { name: "Toggle range" }).click()
  await expect(page.locator("[data-log-row]")).toHaveCount(2)
  await page.getByRole("button", { name: "Toggle range" }).click()
  await page.getByRole("button", { name: "Group repeats" }).click()
  await expect(page.locator("[data-log-row]")).toHaveCount(3)
  await expect(page.getByText("×2")).toBeVisible()
})

test("selecting a line reports it, ranges with Shift and opens the inspector", async ({ page }) => {
  await page.locator('[data-log-row="3"]').click({ position: { x: 4, y: 4 } })
  await expect(page.getByRole("status", { name: "Picked" })).toContainText("trace_id")
  await expect(page.getByRole("region", { name: "Log entry" }).getByRole("listitem").filter({ hasText: "id:" }).first()).toBeVisible()
  await page.getByRole("region", { name: "Log entry" }).getByRole("searchbox").fill("trace")
  await expect(page.getByRole("region", { name: "Log entry" }).getByRole("listitem")).toHaveCount(1)
  await page.locator('[data-log-row="1"]').click({ position: { x: 4, y: 4 }, modifiers: ["Shift"] })
  await expect(page.getByRole("status", { name: "Selection" })).toHaveText("1-3")
})

test("an id in a message is a button, and does not select the line", async ({ page }) => {
  await page.getByRole("button", { name: "abc123" }).click()
  await expect(page.getByRole("status", { name: "Id" })).toHaveText("trace:abc123")
  await expect(page.getByRole("status", { name: "Picked" })).toHaveText("")
})

test("jumping by time selects the closest line, and a download carries what is shown", async ({ page }) => {
  await page.getByRole("button", { name: "Jump" }).click()
  await expect(page.getByRole("status", { name: "Selection" })).toHaveText("2-2")
  const download = page.waitForEvent("download")
  await page.getByRole("button", { name: "Download" }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe("logs.log")
})

test("a line coloured with ANSI codes shows the colour and keeps plain text", async ({ page }) => {
  const word = page.locator("[data-log-row] span[style]", { hasText: /^connected$/ })
  // Green is the theme's success tone (--color-action), and it really paints: not the text's own colour.
  await expect(word).toHaveAttribute("style", /--color-action/)
  const [own, text] = await word.evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el.closest("[data-part=message]")!).color])
  expect(own).not.toBe(text)
  await expect(page.locator("[data-log-row]").nth(1)).not.toContainText("\x1b")
})

test("a toolbar of the app's own reads the matches, the sources and the text from the viewer", async ({ page }) => {
  const read = page.getByRole("status", { name: "Read" })
  await expect(read).toHaveText("0/0/false/api,db")
  const search = page.getByRole("searchbox", { name: "Search logs" })
  await search.fill("failed")
  await expect(read).toHaveText("2/0/false/api,db")
  await page.keyboard.press("F3")
  await expect(read).toHaveText("2/1/false/api,db")
  await page.getByRole("button", { name: "Text", exact: true }).click()
  await expect(page.getByRole("status", { name: "Text of the log" })).toContainText("job 41 failed")
  await expect(page.getByRole("status", { name: "Text of the log" })).not.toContainText("connected")
  await page.getByRole("button", { name: "Regular expression" }).click()
  await search.fill("(")
  await expect(read).toHaveText("0/0/true/api,db")
})

test("a repeat count that grows fast is one badge, not a row of the old ones leaving", async ({ page }) => {
  await page.getByRole("button", { name: "Group repeats" }).click()
  const row = page.locator("[data-log-row]").first()
  await expect(row).toContainText("×2")
  const seen = await row.evaluate(async (el) => {
    let most = 0
    const watch = new MutationObserver(() => (most = Math.max(most, el.querySelectorAll("[data-lp-badge]").length)))
    watch.observe(el, { childList: true, subtree: true, characterData: true })
    ;[...document.querySelectorAll("button")].find((b) => b.textContent === "Repeat")!.click()
    await new Promise((done) => setTimeout(done, 100))
    watch.disconnect()
    return most
  })
  expect(seen).toBe(1)
  await expect(row.locator("[data-lp-badge]")).toContainText("×7")
})

test("the app says which tools stand in the bar and which wait under More", async ({ page }) => {
  await page.getByRole("button", { name: "Fold tools" }).click()
  await expect(page.getByRole("button", { name: "Copy selection" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Regular expression" })).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Download" })).toHaveCount(0)
  await expect(page.getByRole("group", { name: "Sources" })).toHaveCount(0)
  const more = page.getByRole("button", { name: "More" })
  await expect(page.locator("[data-part=more-on]")).toHaveCount(0)
  await more.click()
  await expect(page.getByRole("menuitemcheckbox")).toHaveCount(2)
  await page.getByRole("menuitemcheckbox", { name: "Group repeats" }).click()
  await expect(page.locator("[data-log-row]")).toHaveCount(3)
  // Something out of sight narrows the log, and the button says so.
  await expect(page.locator("[data-part=more-on]")).toBeVisible()
})

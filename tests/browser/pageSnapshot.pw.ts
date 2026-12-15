import { expect, test } from "./fixtures"

test.beforeEach(async ({ page }) => {
  await page.goto("/tests/browser/?scenario=page-snapshot")
})

const act = (page: import("@playwright/test").Page, role: string, name: string, action: string, value?: string) =>
  page.evaluate(([r, n, a, v]) => (window as unknown as { lpAct: (...x: unknown[]) => Promise<void> }).lpAct(r, n, a, v), [role, name, action, value] as const)

test("snapshot: roles and names as a screen reader reads them, private and excluded parts left out", async ({ page }) => {
  await page.getByTestId("snap").click()
  const out = page.getByTestId("out")
  await expect(out).toContainText('- main')
  await expect(out).toContainText('- heading "Account"')
  await expect(out).toContainText('- textbox "Display name"')
  await expect(out).toContainText('- textbox "Password"')
  await expect(out).toContainText('- checkbox "I agree"')
  await expect(out).toContainText('- button "Save"')
  await expect(out).toContainText('- button "Delete" [disabled]')
  await expect(out).toContainText('- button "More actions" [collapsed]')
  await expect(out).toContainText('- text "Plain words"')
  const text = (await out.textContent()) ?? ""
  expect(text).not.toContain("hunter2")
  expect(text).not.toContain("Private note")
  expect(text).not.toContain("Hidden button")
  expect(text).not.toContain("Stream secret")
  expect(text).not.toContain("Not rendered")
  expect(text).not.toContain("- generic")
  // Ids stay with their elements from one snapshot to the next.
  const id = /button "Save" #(e\d+)/.exec(text)![1]
  await page.getByTestId("snap").click()
  await expect(out).toContainText(`button "Save" #${id}`)
})

test("actions: click, fill, check, select, menu and right-click reach the kit's controls", async ({ page }) => {
  const state = page.getByTestId("state")
  await act(page, "button", "save", "click")
  await expect(state).toHaveText("||false|1|")
  await act(page, "textbox", "Display", "fill", "THEROER")
  await expect(state).toHaveText("THEROER||false|1|")
  await act(page, "checkbox", "I agree", "check")
  await expect(state).toHaveText("THEROER||true|1|")
  await act(page, "checkbox", "I agree", "check", "true")
  await expect(state).toHaveText("THEROER||true|1|")
  await act(page, "button", "Language", "select", "deutsch")
  await expect(state).toHaveText("THEROER|de|true|1|")
  await act(page, "button", "More actions", "click")
  await expect(page.getByRole("menuitem", { name: "Archive" })).toBeVisible()
  await page.getByRole("menuitem", { name: "Archive" }).click()
  await expect(state).toHaveText("THEROER|de|true|1|archive")
  // The first nameless paragraph is the one with the menu.
  await act(page, "paragraph", "", "open_menu")
  await expect(page.getByTestId("error")).toHaveText("")
  await expect(page.getByRole("menuitem", { name: "Copy link" })).toBeVisible()
})

test("actions: a miss and a disabled element say why", async ({ page }) => {
  await act(page, "button", "Stop", "click")
  await expect(page.getByTestId("error")).toContainText('no button named "Stop"')
  await expect(page.getByTestId("error")).toContainText('"Save"')
  await act(page, "button", "Delete", "click")
  await expect(page.getByTestId("error")).toHaveText("the element is disabled")
  await act(page, "button", "Language", "select", "Klingon")
  await expect(page.getByTestId("error")).toContainText("no option")
})

test("snapshot: an assistant's own modal drawer, left out, does not hide the page behind it", async ({ page }) => {
  await page.getByTestId("open-drawer").click()
  await page.getByTestId("snap-behind").click()
  const behind = page.getByTestId("behind")
  await expect(behind).toContainText('- heading "Account"')
  await expect(behind).toContainText('- button "Save"')
  expect((await behind.textContent()) ?? "").not.toContain("read the page")
})

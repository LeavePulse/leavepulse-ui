import { expect, test } from "./fixtures"

test("the queue uploads a few at a time; a failure can be retried, a stuck one canceled and removed", { tag: "@timing" }, async ({ page }) => {
  await page.goto("/tests/browser/?scenario=upload-bits")
  await page.getByRole("button", { name: "Add files" }).click()
  const row = (name: string) => page.locator("[data-lp-upload-list] [data-part=row]").filter({ hasText: name })
  // Two at a time: the third waits.
  await expect(row("slow.dat")).toHaveAttribute("data-status", "queued")
  await expect(row("world.zip")).toHaveAttribute("data-status", "done")
  await expect(row("bad.jar")).toHaveAttribute("data-status", "error")
  await expect(row("bad.jar")).toContainText("Disk full")
  await expect(page.getByRole("status").filter({ hasText: /(world.zip: Uploaded|bad.jar: Failed)/ })).toHaveCount(1)
  await expect(row("slow.dat")).toHaveAttribute("data-status", "uploading")
  await page.getByRole("button", { name: "Cancel upload of slow.dat" }).click()
  await expect(row("slow.dat")).toHaveAttribute("data-status", "canceled")
  await page.getByRole("button", { name: "Retry bad.jar" }).click()
  await expect(row("bad.jar")).toHaveAttribute("data-status", "error")
  await page.getByRole("button", { name: "Remove slow.dat" }).click()
  await expect(row("slow.dat")).toHaveCount(0)
})

import type { Page } from "@playwright/test"
import { expect, test } from "./fixtures"

const open = (page: Page, as: string) => page.goto(`/tests/browser/?scenario=media-sources&as=${as}`)
const seek = (page: Page) => page.getByRole("slider", { name: "Seek" })
const said = (page: Page) => page.locator("[data-test=said]")
const now = async (page: Page) => Number(await seek(page).getAttribute("aria-valuenow"))
const play = (page: Page) => page.getByRole("button", { name: "Play", exact: true }).first().click()

test("a file from the device plays as it is", async ({ page }) => {
  await open(page, "file")
  await expect(seek(page)).toHaveAttribute("aria-valuemax", "6")
  await play(page)
  await expect.poll(() => now(page)).toBeGreaterThan(0)
})

test("the app's own way to open a source is asked once and let go with the player", async ({ page }) => {
  await open(page, "opener")
  await expect(seek(page)).toHaveAttribute("aria-valuemax", "6")
  await play(page)
  await expect.poll(() => now(page)).toBeGreaterThan(0)
  await expect(said(page)).toHaveText("open")
  await page.locator("[data-test=hide]").click()
  await expect(said(page)).toHaveText("open,close")
})

test("the config opens an address the browser cannot", async ({ page }) => {
  await open(page, "address")
  await expect(seek(page)).toHaveAttribute("aria-valuemax", "6")
})

test("an opener says that it failed, and the player shows it", async ({ page }) => {
  await open(page, "broken")
  await expect(page.locator("[data-part=failure]")).toBeVisible()
})

test("a live stream has a mark instead of a seek bar, and plays", async ({ page }) => {
  await open(page, "stream")
  await play(page)
  await expect(page.getByText("Live", { exact: true })).toBeVisible()
  await expect(seek(page)).toHaveCount(0)
  await expect.poll(() => page.locator("video").first().evaluate((el: HTMLVideoElement) => !el.paused && el.currentTime > 0)).toBe(true)
})

test("stills come from the app's sheet, without a second video", async ({ page }) => {
  await open(page, "stills")
  await expect(seek(page)).toHaveAttribute("aria-valuemax", "6")
  const box = (await seek(page).boundingBox())!
  const colour = () => page.locator("[data-lp-video-player] canvas").first().evaluate((el: HTMLCanvasElement) => [...el.getContext("2d")!.getImageData(5, 5, 1, 1).data.slice(0, 3)].join())
  await page.mouse.move(box.x + box.width * 0.1, box.y + box.height / 2)
  await expect.poll(colour).toBe("255,0,0")
  await page.mouse.move(box.x + box.width * 0.9, box.y + box.height / 2)
  await expect.poll(colour).toBe("0,0,255")
  await expect(page.locator("video")).toHaveCount(1)
})

test("a surface that is no <video> is driven by the same controls and keys", async ({ page }) => {
  await open(page, "surface")
  await expect(seek(page)).toHaveAttribute("aria-valuemax", "40")
  await expect(page.locator("video")).toHaveCount(0)
  await play(page)
  await expect.poll(() => now(page)).toBeGreaterThan(0.2)
  await page.getByRole("region", { name: "Clip" }).focus()
  await page.keyboard.press("k")
  await page.keyboard.press("5")
  await expect.poll(() => now(page)).toBeCloseTo(20, 0)
})

test("the trimmer takes the same source and stills", async ({ page }) => {
  await open(page, "trim")
  await expect(page.locator("[data-lp-video-trim] canvas").first()).toBeAttached()
  await expect(page.locator("video")).toHaveCount(1)
})

test("another encoder does the shrinking, with no estimate to give", async ({ page }) => {
  await open(page, "compress")
  await page.getByRole("button", { name: "Shrink" }).click()
  await expect(said(page)).toHaveText("sent clip.webm 720,server.mp4")
})

test("a backdrop opens its source too", async ({ page }) => {
  await open(page, "backdrop")
  await expect(said(page)).toContainText("loaded")
})

test("the viewer shows the app's player for a video", async ({ page }) => {
  await open(page, "viewer")
  await expect(page.locator("[data-test=embed]")).toHaveText("/watch/1")
})

test("the scanner reads a stream it was given with the app's reader, and leaves the stream running", async ({ page }) => {
  await open(page, "qr")
  await expect(said(page)).toContainText("app mine 640")
  await expect(page.locator("[data-test=held]")).toHaveText("live")
})

test("the audio engine plays a file through the app's elements", async ({ page }) => {
  await open(page, "audio")
  await page.waitForTimeout(300)
  await page.getByRole("button", { name: /^Play/ }).click()
  await expect(page.getByRole("button", { name: "Play playing" })).toBeVisible()
  await expect(said(page)).toHaveText("element,element")
})

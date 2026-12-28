import type { Page } from "@playwright/test"
import { expect, test } from "./fixtures"

const player = (page: Page) => page.getByRole("region", { name: "Sample clip" })
const seek = (page: Page) => page.getByRole("slider", { name: "Seek" })
const now = async (page: Page) => Number(await seek(page).getAttribute("aria-valuenow"))

async function open(page: Page) {
  await page.setViewportSize({ width: 1000, height: 800 })
  await page.goto("/tests/browser/?scenario=video-player")
  await expect(seek(page)).toHaveAttribute("aria-valuemax", "6")
}

test("nothing plays until asked; the big button starts it and the keys drive it", async ({ page }) => {
  await open(page)
  await page.waitForTimeout(500)
  await expect(page.locator("[data-test=events]")).toHaveText("")
  await page.getByRole("button", { name: "Play", exact: true }).first().click()
  await expect(page.locator("[data-test=events]")).toHaveText("play")
  await player(page).focus()
  await page.keyboard.press("k")
  await expect(page.locator("[data-test=events]")).toHaveText("play,pause")
  await page.keyboard.press("5")
  await expect.poll(() => now(page)).toBeCloseTo(3, 1)
  // A six-second clip skips two seconds and nudges one: ten would only ever land on an end.
  await page.keyboard.press("j")
  await expect.poll(() => now(page)).toBeCloseTo(1, 1)
  await page.keyboard.press("ArrowRight")
  await expect.poll(() => now(page)).toBeCloseTo(2, 1)
  await page.keyboard.press("m")
  await expect(page.getByRole("button", { name: "Unmute" })).toBeVisible()
})

test("a press on the seek bar seeks there, and hovering it shows the time", async ({ page }) => {
  await open(page)
  const box = (await seek(page).boundingBox())!
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height / 2)
  await expect(player(page).getByText("0:03.0", { exact: true })).toBeVisible()
  await page.mouse.down()
  await page.mouse.up()
  await expect.poll(() => now(page)).toBeCloseTo(3, 0)
})

test("speed comes from the menu and the keys", async ({ page }) => {
  await open(page)
  await page.getByRole("button", { name: "Speed" }).click()
  await page.getByRole("menuitem", { name: "1.5×" }).click()
  await expect(page.getByRole("button", { name: "Speed" })).toContainText("1.5×")
  await player(page).focus()
  await page.keyboard.press("Shift+Comma")
  await expect(page.getByRole("button", { name: "Speed" })).toContainText("1.25×")
})

test("controls step aside while it plays and come back on a move", async ({ page }) => {
  await open(page)
  await player(page).focus()
  await page.keyboard.press(" ")
  const controls = seek(page).locator("..")
  await page.mouse.move(5, 5)
  await expect(controls).toHaveClass(/opacity-0/, { timeout: 4000 })
  const box = (await player(page).boundingBox())!
  await page.mouse.move(box.x + 100, box.y + 100)
  await expect(controls).not.toHaveClass(/opacity-0/)
})

test("the right-click menu holds speed, copy time and copy frame", async ({ page }) => {
  await open(page)
  const box = (await player(page).boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + 80, { button: "right" })
  const menu = page.getByRole("menu")
  await expect(menu).toContainText("At 0:00.0")
  for (const name of ["Play", "Mute", "Speed", "Copy time", "Copy frame"]) await expect(menu.getByRole("menuitem", { name: new RegExp(name) })).toBeVisible()
})

test("the clock keeps its width as the time runs", async ({ page }) => {
  await open(page)
  const clock = player(page).getByText("/ 0:06").locator("..")
  const widths = new Set<number>()
  for (const key of ["0", "3", "6", "9"]) {
    await player(page).focus()
    await page.keyboard.press(key)
    await page.waitForTimeout(100)
    widths.add(Math.round((await clock.boundingBox())!.width))
  }
  expect(widths.size).toBe(1)
})

test("it starts with sound, and the volume slider still moves after muting", async ({ page }) => {
  await open(page)
  await expect(page.getByRole("button", { name: "Mute", exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Mute", exact: true }).click()
  await expect(page.getByRole("button", { name: "Unmute" })).toBeVisible()
  const volume = page.getByRole("slider", { name: "Volume" })
  await page.getByRole("button", { name: "Unmute" }).hover()
  await volume.focus()
  await page.keyboard.press("ArrowRight")
  await expect(volume).not.toHaveAttribute("aria-valuenow", "0")
  await expect(page.getByRole("button", { name: "Mute", exact: true })).toBeVisible()
})

test("the skip buttons move by a step that suits the length, within the video", async ({ page }) => {
  await open(page)
  await player(page).focus()
  await page.keyboard.press("5")
  await expect.poll(() => now(page)).toBeCloseTo(3, 1)
  await page.getByRole("button", { name: "Back 2 seconds" }).click()
  await expect.poll(() => now(page)).toBeCloseTo(1, 1)
  await page.getByRole("button", { name: "Forward 2 seconds" }).click()
  await page.getByRole("button", { name: "Forward 2 seconds" }).click()
  await page.getByRole("button", { name: "Forward 2 seconds" }).click()
  await expect.poll(() => now(page)).toBe(6)
})

test("a narrow player keeps one line of controls, the rest in its menu", async ({ page }) => {
  await open(page)
  await page.setViewportSize({ width: 340, height: 700 })
  const bar = seek(page).locator("xpath=following-sibling::div[1]")
  const frame = (await player(page).boundingBox())!
  await expect(page.getByRole("button", { name: "Back 2 seconds" })).toBeHidden()
  const box = (await bar.boundingBox())!
  expect(box.x + box.width).toBeLessThanOrEqual(frame.x + frame.width + 1)
  expect(box.height).toBeLessThan(40)
})

test("a start eases in and then plays at the chosen speed and volume", async ({ page }) => {
  await open(page)
  await page.getByRole("button", { name: "Play", exact: true }).first().click()
  await expect.poll(() => page.evaluate(() => document.querySelector("video")!.playbackRate)).toBe(1)
  await expect(page.getByRole("button", { name: "Speed" })).toContainText("1×")
  await expect(page.getByRole("button", { name: "Mute", exact: true })).toBeVisible()
  const t = await now(page)
  await page.waitForTimeout(600)
  expect(await now(page)).toBeGreaterThan(t + 0.3)
})

test("an app's button in #actions sits over the picture and works", async ({ page }) => {
  await open(page)
  const remove = page.getByRole("button", { name: "Remove video" })
  const box = (await remove.boundingBox())!
  const frame = (await player(page).boundingBox())!
  expect(box.x + box.width).toBeGreaterThan(frame.x + frame.width - 60)
  expect(box.y).toBeLessThan(frame.y + 60)
  await remove.click()
  await expect(page.locator("[data-test=events]")).toHaveText("removed")
})

test("a fitted player in full screen fills the screen instead of going black", async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 800 })
  await page.goto("/tests/browser/?scenario=video-player&fit")
  const fitted = page.getByRole("region", { name: "Fitted clip" })
  await fitted.hover()
  await fitted.getByRole("button", { name: "Full screen" }).click()
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true)
  await expect
    .poll(() =>
      fitted.locator("video").first().evaluate((video) => {
        const { width, height } = video.getBoundingClientRect()
        return width > 0 && width === innerWidth && height === innerHeight
      }),
    )
    .toBe(true)
})

test("a pause leaves the bar where it was drawn while the picture slows to rest", async ({ page }) => {
  await open(page)
  await page.getByRole("button", { name: "Play", exact: true }).first().click()
  await expect.poll(() => page.evaluate(() => document.querySelector("video")!.playbackRate)).toBe(1)
  await page.waitForTimeout(700)
  // Pressed inside a frame, so the position measured before it is the one on screen when the press lands.
  const moved = await page.evaluate(
    () =>
      new Promise<{ before: number; drift: number; paused: boolean }>((resolve) => {
        const progress = document.querySelector<HTMLElement>("[data-part=progress]")!
        const thumb = document.querySelector<HTMLElement>("[data-part=thumb]")!
        const at = () => [progress.getBoundingClientRect().width, thumb.getBoundingClientRect().x]
        requestAnimationFrame(() => {
          const [width, x] = at()
          document.querySelector<HTMLButtonElement>("button[aria-label=Pause]")!.click()
          let drift = 0
          const start = performance.now()
          const sample = () => {
            const [w, tx] = at()
            drift = Math.max(drift, Math.abs(w - width), Math.abs(tx - x))
            if (performance.now() - start < 500) requestAnimationFrame(sample)
            else resolve({ before: width, drift, paused: document.querySelector("video")!.paused })
          }
          requestAnimationFrame(sample)
        })
      }),
  )
  expect(moved.before).toBeGreaterThan(20)
  expect(moved.paused).toBe(true)
  expect(moved.drift).toBeLessThanOrEqual(1)
})

test("the transport's play glyph turns into pause and back, and the skips say how far they go", async ({ page }) => {
  await open(page)
  const bar = player(page).locator('[data-part="toolbar"]')
  const glyph = bar.locator(".lp-play-glyph").first()
  await expect(glyph).not.toHaveAttribute("data-playing")
  await player(page).focus()
  await page.keyboard.press("k")
  await expect(glyph).toHaveAttribute("data-playing", "true")
  // One shape that changes, not an icon swapped for another: the same element stays.
  const before = await glyph.elementHandle()
  await page.keyboard.press("k")
  await expect(glyph).not.toHaveAttribute("data-playing")
  expect(await before!.evaluate((el) => el.isConnected)).toBe(true)
  // A six-second clip skips two seconds; the buttons show the 2.
  await expect(bar.getByRole("button", { name: /back 2/i })).toHaveText("2")
  await expect(bar.getByRole("button", { name: /forward 2/i })).toHaveText("2")
})

test("a max height on the player caps the picture and keeps the controls on screen", async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 800 })
  await page.goto("/tests/browser/?scenario=video-player&capped")
  const region = page.getByRole("region", { name: "Capped clip" })
  const bar = page.getByRole("slider", { name: "Seek" })
  await expect(bar).toHaveAttribute("aria-valuemax", "6")
  await region.hover()
  const box = await region.boundingBox()
  const seekBox = await bar.boundingBox()
  expect(box!.height).toBeLessThanOrEqual(161)
  expect(seekBox!.y + seekBox!.height).toBeLessThanOrEqual(box!.y + box!.height + 1)
})

/** Runs `start` in the page the moment the eased pause has stopped the video, and says whether it plays half a second on. */
const startRightAfterPause = (page: Page, how: "button" | "space" | "picture" | "nobody") =>
  page.evaluate(async (how) => {
    const video = document.querySelector("video")!
    const stopped = new Promise((done) => video.addEventListener("pause", done, { once: true }))
    document.querySelector<HTMLButtonElement>("button[aria-label=Pause]")!.click()
    await stopped
    if (how === "button") document.querySelector<HTMLButtonElement>("[data-part=button][aria-label=Play]")!.click()
    else if (how === "space") video.dispatchEvent(new KeyboardEvent("keydown", { key: " ", code: "Space", bubbles: true, cancelable: true }))
    else if (how === "picture") video.click()
    else void video.play().catch(() => {})
    await new Promise((done) => setTimeout(done, 500))
    return !video.paused
  }, how)

for (const how of ["button", "space", "picture"] as const) {
  test(`a start asked for right after a pause plays: ${how}`, async ({ page }) => {
    await open(page)
    await page.getByRole("button", { name: "Play", exact: true }).first().click()
    await page.waitForTimeout(700)
    expect(await startRightAfterPause(page, how)).toBe(true)
  })
}

test("a video that starts by itself right after a pause is stopped again", async ({ page }) => {
  await open(page)
  await page.getByRole("button", { name: "Play", exact: true }).first().click()
  await page.waitForTimeout(700)
  expect(await startRightAfterPause(page, "nobody")).toBe(false)
})

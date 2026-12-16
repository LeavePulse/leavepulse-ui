import type { Page } from "@playwright/test"
import { expect, test } from "./fixtures"

const open = async (page: Page, camera: string, extra = "") => {
  await page.setViewportSize({ width: 800, height: 900 })
  await page.goto(`/tests/browser/?scenario=qr-scanner&camera=${camera}${extra}`)
}
const el = (page: Page, name: string) => page.locator(`[data-test=${name}]`)
const scanner = (page: Page) => el(page, "scanner")

test("reads a code from the camera with the kit's decoder, locks onto its corners and emits detect", async ({ page }) => {
  await open(page, "code")
  await expect(el(page, "found")).toHaveText("https://leavepulse.dev/join/qr-scan", { timeout: 15_000 })
  await expect(scanner(page)).toHaveAttribute("data-state", "detected")
  // The rear camera was asked for, without sound.
  const constraints = await page.evaluate(() => (window as unknown as { __constraints: MediaStreamConstraints }).__constraints)
  expect(constraints.audio).toBe(false)
  expect((constraints.video as MediaTrackConstraints).facingMode).toEqual({ ideal: "environment" })
  // The lock lands on the code: four corners inside the viewfinder, a square-ish shape.
  const lock = scanner(page).locator("[data-part=lock]")
  await expect(lock).toBeVisible()
  await page.waitForTimeout(600)
  const corners = JSON.parse((await el(page, "corners").textContent())!) as { x: number; y: number }[]
  expect(corners).toHaveLength(4)
  const vp = (await scanner(page).locator("[data-part=viewport]").boundingBox())!
  for (const p of corners) {
    expect(p.x).toBeGreaterThan(0)
    expect(p.x).toBeLessThan(vp.width)
    expect(p.y).toBeGreaterThan(0)
    expect(p.y).toBeLessThan(vp.height)
  }
  const side = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y)
  const sides = [0, 1, 2, 3].map((i) => side(corners[i]!, corners[(i + 1) % 4]!))
  expect(Math.max(...sides) / Math.min(...sides)).toBeLessThan(1.15)
  // The polygon drawn is the one emitted.
  const points = (await lock.getAttribute("points"))!.split(" ").map((p) => p.split(",").map(Number))
  points.forEach(([x, y], i) => {
    expect(Math.abs(x! - corners[i]!.x)).toBeLessThan(1)
    expect(Math.abs(y! - corners[i]!.y)).toBeLessThan(1)
  })
  // Announced for a screen reader.
  await expect(scanner(page).locator("[aria-live=polite]")).toHaveText("Code found: https://leavepulse.dev/join/qr-scan")
})

test("scans until a code appears, then stops; resume reads again", async ({ page }) => {
  await open(page, "later")
  await expect(scanner(page)).toHaveAttribute("data-state", "scanning")
  await expect(scanner(page).locator("[data-part=line]")).toBeVisible()
  await expect(scanner(page).locator("[data-part=frame]")).toBeVisible()
  await page.waitForTimeout(500)
  await expect(el(page, "found")).toHaveText("")
  await page.evaluate(() => (window as unknown as { __showCode: () => void }).__showCode())
  await expect(el(page, "found")).toHaveText(/qr-scan/, { timeout: 15_000 })
  // Not continuous: one detect, however long the code stays in view.
  await page.waitForTimeout(800)
  await expect(el(page, "found")).toHaveText("https://leavepulse.dev/join/qr-scan")
  await el(page, "resume").click()
  await expect(el(page, "found")).toHaveText("https://leavepulse.dev/join/qr-scan|https://leavepulse.dev/join/qr-scan", { timeout: 15_000 })
})

test("pause holds reading; the torch and camera switch show where the camera has them", async ({ page }) => {
  await open(page, "later")
  await expect(scanner(page)).toHaveAttribute("data-state", "scanning")
  const controls = scanner(page).locator("[data-part=controls]")
  await expect(controls.getByRole("button", { name: "Switch camera" })).toBeVisible()
  await controls.getByRole("button", { name: "Turn the light on" }).click()
  await expect(el(page, "torch")).toHaveText("true")
  await expect(controls.getByRole("button", { name: "Turn the light off" })).toHaveAttribute("aria-pressed", "true")
  await controls.getByRole("button", { name: "Pause" }).click()
  await expect(scanner(page)).toHaveAttribute("data-state", "paused")
  await page.evaluate(() => (window as unknown as { __showCode: () => void }).__showCode())
  await page.waitForTimeout(800)
  await expect(el(page, "found")).toHaveText("")
  await controls.getByRole("button", { name: "Resume" }).click()
  await expect(el(page, "found")).toHaveText(/qr-scan/, { timeout: 15_000 })
})

test("switching the camera asks for the other one", async ({ page }) => {
  await open(page, "later")
  await scanner(page).getByRole("button", { name: "Switch camera" }).click()
  await expect.poll(() => page.evaluate(() => ((window as unknown as { __constraints: MediaStreamConstraints }).__constraints.video as MediaTrackConstraints).facingMode)).toEqual({ ideal: "user" })
  await expect(scanner(page)).toHaveAttribute("data-state", "scanning")
  // The selfie camera is shown mirrored, as a mirror would.
  await expect(scanner(page).locator("video")).toHaveClass(/-scale-x-100/)
})

const problems: [string, string, string, boolean][] = [
  ["denied", "denied", "Camera access is blocked", true],
  ["none", "no-camera", "No camera found", true],
  ["busy", "busy", "The camera is busy", true],
  ["unsupported", "unsupported", "This browser cannot use the camera here", false],
]
for (const [camera, state, title, retry] of problems) {
  test(`${state}: says so, says what to do, and keeps the manual way in`, async ({ page }) => {
    await open(page, camera)
    await expect(scanner(page)).toHaveAttribute("data-state", state)
    const panel = scanner(page).locator("[data-part=state][role=alert]")
    await expect(panel).toContainText(title)
    await expect(panel.locator("p").nth(1)).not.toBeEmpty()
    await expect(panel.getByRole("button", { name: "Try again" })).toHaveCount(retry ? 1 : 0)
    await expect(scanner(page).locator("[data-part=frame]")).toHaveCount(0)
    await el(page, "manual").locator("input").fill("ABC-123")
    await expect(el(page, "manual").locator("input")).toHaveValue("ABC-123")
  })
}

test("asking: while the browser's prompt is up the scanner says so", async ({ page }) => {
  await open(page, "slow")
  await expect(scanner(page)).toHaveAttribute("data-state", "asking")
  await expect(scanner(page).locator("[data-part=state]")).toContainText("Waiting for the camera")
})

test("denied, then allowed: Try again starts the camera", async ({ page }) => {
  await open(page, "denied")
  await expect(scanner(page)).toHaveAttribute("data-state", "denied")
  await page.evaluate(() => {
    const media = navigator.mediaDevices as unknown as { getUserMedia: () => Promise<MediaStream> }
    const canvas = document.createElement("canvas")
    canvas.width = 320
    canvas.height = 240
    canvas.getContext("2d")!.fillRect(0, 0, 320, 240)
    media.getUserMedia = async () => canvas.captureStream(5)
  })
  await scanner(page).getByRole("button", { name: "Try again" }).click()
  await expect(scanner(page)).toHaveAttribute("data-state", "scanning")
})

test("reduced motion: the scan line stands still and the lock lands at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await open(page, "later")
  const line = scanner(page).locator("[data-part=line]")
  await expect(line).toBeVisible()
  expect(await line.evaluate((n) => getComputedStyle(n).animationName)).toBe("none")
  await page.evaluate(() => (window as unknown as { __showCode: () => void }).__showCode())
  await expect(el(page, "found")).toHaveText(/qr-scan/, { timeout: 15_000 })
  const corners = JSON.parse((await el(page, "corners").textContent())!) as { x: number; y: number }[]
  const first = (await scanner(page).locator("[data-part=lock]").getAttribute("points"))!.split(" ")[0]!.split(",").map(Number)
  expect(Math.abs(first[0]! - corners[0]!.x)).toBeLessThan(1)
})

test("unmounting lets go of the camera", async ({ page }) => {
  await open(page, "later")
  await expect(scanner(page)).toHaveAttribute("data-state", "scanning")
  const tracks = await page.evaluate(() => {
    const video = document.querySelector("[data-lp-qr-scanner] video") as HTMLVideoElement
    const stream = video.srcObject as MediaStream
    ;(window as unknown as { __tracks: MediaStreamTrack[] }).__tracks = stream.getTracks()
    return stream.getTracks().map((t) => t.readyState)
  })
  expect(tracks).toEqual(["live"])
  await page.evaluate(() => (document.querySelector("#app") as unknown as { __vue_app__: { unmount(): void } }).__vue_app__.unmount())
  expect(await page.evaluate(() => (window as unknown as { __tracks: MediaStreamTrack[] }).__tracks.map((t) => t.readyState))).toEqual(["ended"])
})

/*
 * What sits over the live picture reads on any frame: its text against its own
 * backdrop laid over the frame (here a white one), backdrops composited from
 * the element up to the viewport.
 */
const contrastOver = (page: Page, selector: string, frame: [number, number, number]) =>
  page.locator(selector).first().evaluate((node, ground) => {
    const rgba = (value: string) => {
      const m = value.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0, 0]
      return [m[0] ?? 0, m[1] ?? 0, m[2] ?? 0, m[3] ?? 1] as [number, number, number, number]
    }
    const layers: [number, number, number, number][] = []
    for (let at: Element | null = node; at && !at.matches("[data-part=viewport]"); at = at.parentElement) layers.push(rgba(getComputedStyle(at).backgroundColor))
    let back = ground
    for (const [r, g, b, a] of layers.reverse()) back = [r * a + back[0] * (1 - a), g * a + back[1] * (1 - a), b * a + back[2] * (1 - a)]
    const [r, g, b, a] = rgba(getComputedStyle(node).color)
    const ink = [r * a + back[0] * (1 - a), g * a + back[1] * (1 - a), b * a + back[2] * (1 - a)]
    const lum = (c: number[]) => {
      const [x, y, z] = c.map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      return 0.2126 * x! + 0.7152 * y! + 0.0722 * z!
    }
    const [hi, lo] = [lum(ink), lum(back)].sort((p, q) => q - p)
    return (hi! + 0.05) / (lo! + 0.05)
  }, frame)

for (const [name, ground, rgb] of [["white", "%23ffffff", [255, 255, 255]], ["black", "%23000000", [0, 0, 0]]] as const) {
  test(`over a ${name} frame the hint and the controls are legible`, async ({ page }) => {
    await open(page, "later", `&ground=${ground}`)
    await expect(scanner(page)).toHaveAttribute("data-state", "scanning")
    const hint = scanner(page).locator("[data-part=hint]")
    await expect(hint).toHaveText("Point the camera at a QR code")
    expect(await contrastOver(page, "[data-test=scanner] [data-part=hint]", [...rgb])).toBeGreaterThanOrEqual(4.5)
    const controls = scanner(page).locator("[data-part=control]")
    await expect(controls.first()).toBeVisible()
    for (let i = 0; i < (await controls.count()); i++) {
      expect(await contrastOver(page, `[data-test=scanner] [data-part=control] >> nth=${i}`, [...rgb])).toBeGreaterThanOrEqual(4.5)
    }
  })
}

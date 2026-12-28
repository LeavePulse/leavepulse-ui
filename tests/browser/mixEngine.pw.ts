import type { Page, Route } from "@playwright/test"
import type { AudioPlayer, MixEngine, PlayerTrack } from "../../src"
import { expect, test } from "./fixtures"

declare const mix: MixEngine
declare const player: AudioPlayer
declare const track: PlayerTrack & { parts: { id: string; title: string; src: string; offset?: number }[] }
declare const place: (id: string) => { at: number; paused: boolean; muted: boolean; rate: number } | null

/** A quiet tone, 8 kHz mono. */
function wav(seconds: number, pitch: number): Buffer {
  const count = seconds * 8000
  const file = Buffer.alloc(44 + count * 2)
  file.write("RIFF", 0)
  file.writeUInt32LE(36 + count * 2, 4)
  file.write("WAVEfmt ", 8)
  file.writeUInt32LE(16, 16)
  file.writeUInt16LE(1, 20)
  file.writeUInt16LE(1, 22)
  file.writeUInt32LE(8000, 24)
  file.writeUInt32LE(16000, 28)
  file.writeUInt16LE(2, 32)
  file.writeUInt16LE(16, 34)
  file.write("data", 36)
  file.writeUInt32LE(count * 2, 40)
  for (let i = 0; i < count; i++) file.writeInt16LE(Math.sin((i / 8000) * Math.PI * 2 * pitch) * 800, 44 + i * 2)
  return file
}
const VOICES: Record<string, Buffer> = { ann: wav(10, 220), bob: wav(10, 330), eve: wav(4, 440), new: wav(12, 550) }

/** Answers with a voice; `hold` names one that waits for its cue. */
async function open(page: Page, hold?: string, query = "") {
  const held: Route[] = []
  let let_go = !hold
  const answer = (route: Route) => {
    const file = VOICES[/voice-(\w+)/.exec(route.request().url())![1]!]
    if (!file) return route.fulfill({ status: 404 })
    const [, from, to] = /bytes=(\d+)-(\d*)/.exec(route.request().headers().range ?? "") ?? []
    if (from === undefined) return route.fulfill({ contentType: "audio/wav", headers: { "accept-ranges": "bytes" }, body: file })
    const end = to ? Math.min(Number(to), file.length - 1) : file.length - 1
    return route.fulfill({ status: 206, contentType: "audio/wav", headers: { "accept-ranges": "bytes", "content-range": `bytes ${from}-${end}/${file.length}` }, body: file.subarray(Number(from), end + 1) })
  }
  await page.route("**/voice-*.wav*", (route) => (!let_go && route.request().url().includes(`voice-${hold}`) ? void held.push(route) : answer(route)))
  // A file held back holds the page's own load event in some browsers.
  await page.goto(`/tests/browser/?scenario=mix-bits${query}`, { waitUntil: "domcontentloaded" })
  await expect(page.getByTestId("toggle")).toBeVisible()
  return () => {
    let_go = true
    return Promise.all(held.map(answer))
  }
}
const status = (page: Page) => page.getByTestId("status")
const at = (page: Page, id: string) => page.evaluate((id) => place(id), id)
/** How far a voice is from where the clock has it, in seconds. */
const off = (page: Page, id: string, offset: number) => page.evaluate(([id, offset]) => Math.abs(place(id as string)!.at + (offset as number) - place("ann")!.at), [id, offset] as const)

test("voices begun at different moments are heard as one recording, through a seek and a change of speed", async ({ page }) => {
  await open(page)
  await page.getByTestId("toggle").click()
  await expect(status(page)).toHaveText("playing")
  expect((await at(page, "bob"))!.paused).toBe(true)
  await expect.poll(async () => (await at(page, "bob"))!.paused).toBe(false)
  await expect.poll(() => off(page, "bob", 1.5)).toBeLessThan(0.12)
  await page.evaluate(() => player.seek(7))
  await expect.poll(async () => (await at(page, "eve"))!.paused).toBe(false)
  await expect.poll(() => off(page, "eve", 6)).toBeLessThan(0.12)
  await page.evaluate(() => player.setRate(1.5))
  await expect.poll(async () => (await at(page, "ann"))!.rate).toBeCloseTo(1.5, 1)
  await expect.poll(() => off(page, "eve", 6)).toBeLessThan(0.12)
  // To the end of the last voice, past the end of the first.
  await page.evaluate(() => player.seek(11))
  await expect(status(page)).toHaveText("paused")
  expect(await page.evaluate(() => player.duration.value)).toBeCloseTo(11.5, 1)
})

test("a voice that does not come holds the rest for a while, then catches up", async ({ page }) => {
  const letGo = await open(page, "ann")
  await page.evaluate(() => player.seek(2))
  await page.getByTestId("toggle").click()
  await expect(page.getByTestId("ann")).toContainText("waiting")
  await expect(status(page)).toHaveText("loading")
  await expect(status(page)).toHaveText("playing")
  expect((await at(page, "bob"))!.paused).toBe(false)
  await letGo()
  await expect(page.getByTestId("ann")).not.toContainText("waiting")
  await expect.poll(() => off(page, "bob", 1.5)).toBeLessThan(0.12)
})

test("a muted voice holds nobody; one let into a pause while waited for stays silent", async ({ page }) => {
  const letGo = await open(page, "ann")
  await page.evaluate(() => (player.seek(2), mix.setMuted("ann", true)))
  await page.getByTestId("toggle").click()
  await expect(status(page)).toHaveText("playing", { timeout: 900 })
  await page.evaluate(() => mix.setSolo("ann", true))
  await expect(status(page)).toHaveText("loading")
  await page.getByTestId("toggle").click()
  await letGo()
  await page.waitForTimeout(400)
  await expect(status(page)).toHaveText("paused")
  expect((await at(page, "ann"))!.paused).toBe(true)
})

test("a file that is not there is marked, and the others play; more voices join as it plays", async ({ page }) => {
  await open(page)
  await page.evaluate(() => mix.setParts(track, [...track.parts, { id: "gone", title: "Gone", src: "/tests/browser/voice-gone.wav" }]))
  await page.getByTestId("toggle").click()
  await expect(page.getByTestId("gone")).toContainText("failed")
  await expect(status(page)).toHaveText("playing")
  const before = (await at(page, "ann"))!.at
  await page.evaluate(() => mix.setParts(track, [...track.parts, { id: "new", title: "New", src: "/tests/browser/voice-new.wav" }]))
  await expect.poll(async () => (await at(page, "new"))?.paused).toBe(false)
  await expect.poll(() => off(page, "new", 0)).toBeLessThan(0.12)
  expect((await at(page, "ann"))!.at).toBeGreaterThan(before)
  expect(await page.evaluate(() => player.duration.value)).toBeCloseTo(12, 1)
})

test("louder than recorded goes on playing, and no error is said", async ({ page }) => {
  const said: string[] = []
  page.on("console", (message) => message.type() === "error" && said.push(message.text()))
  await open(page)
  await page.getByTestId("toggle").click()
  await expect(status(page)).toHaveText("playing")
  const before = (await at(page, "ann"))!.at
  await page.evaluate(() => (mix.setGain("ann", 2), mix.setLeveling(true)))
  await expect.poll(async () => (await at(page, "ann"))!.at).toBeGreaterThan(before + 0.5)
  expect(await page.evaluate(() => mix.parts.value[0]!.gain)).toBe(2)
  expect(said).toEqual([])
})

const voices = (page: Page) => page.locator("[data-lp-player-voices]")
const row = (page: Page, name: string) => voices(page).locator("[data-part=row]", { hasText: name })
const boxes = (page: Page, part: string) => voices(page).locator(`[data-part=${part}]`).evaluateAll((all) => all.map((el) => el.getBoundingClientRect().toJSON() as DOMRect))

for (const width of [360, 860])
  test(`the voices at ${width}px: one place on every wave, a drag seeks, and what goes wrong moves nothing`, async ({ page }) => {
    await page.setViewportSize({ width: Math.max(width, 400), height: 800 })
    await open(page, undefined, `&w=${width}`)
    await page.evaluate(() => player.seek(3))
    const lines = await boxes(page, "line")
    const waves = await boxes(page, "wave")
    expect(lines).toHaveLength(3)
    for (const [i, line] of lines.entries()) {
      expect(line.x).toBeCloseTo(lines[0]!.x, 0)
      const wave = waves[i]!
      expect((line.x + line.width / 2 - wave.x) / wave.width).toBeCloseTo(3 / 11.5, 1)
    }
    // Beside the names the lines meet; under them each wave has its own.
    if (width > 512) expect(lines[1]!.top).toBeLessThanOrEqual(lines[0]!.bottom + 0.5)
    // The seek bar's clocks stand over the edges of the rows.
    const seek = (await page.locator("[data-lp-player-seek]").boundingBox())!
    const rows = await boxes(page, "row")
    expect([seek.x, seek.x + seek.width]).toEqual([rows[0]!.x, rows[0]!.right])

    const bob = waves[1]!
    await page.mouse.move(bob.x + bob.width / 4, bob.y + 10)
    await page.mouse.down()
    await page.mouse.move(bob.x + bob.width / 2, bob.y + 10)
    expect(await page.evaluate(() => player.time.value)).toBe(3)
    await expect.poll(async () => (await boxes(page, "line")).every((line) => Math.abs(line.x - bob.x - bob.width / 2) < 2)).toBe(true)
    await page.mouse.up()
    expect(await page.evaluate(() => player.time.value)).toBeCloseTo(5.75, 0)

    await page.evaluate(() => (mix.setSolo("bob", true), mix.setParts(track, track.parts.map((part) => (part.id === "bob" ? { ...part, src: "/tests/browser/voice-gone.wav" } : part)))))
    await expect(row(page, "Bob").getByText("Did not load")).toBeVisible()
    await expect(row(page, "Bob").getByRole("button", { name: "Listen to Bob alone" })).toBeDisabled()
    await expect(row(page, "Ann")).toHaveAttribute("data-heard", "")
    expect((await boxes(page, "row")).map((box) => [box.y, box.height])).toEqual(rows.map((box) => [box.y, box.height]))
    await page.evaluate(() => mix.setParts(track, track.parts))
    await expect(row(page, "Bob").getByRole("button", { name: "Mute Bob" })).toBeVisible()
  })

test("Tab goes through every button of every voice, each saying whose it is", async ({ page }) => {
  await open(page, undefined, "&w=860")
  await voices(page).getByRole("button").first().focus()
  const said: (string | null)[] = []
  for (let i = 0; i < 6; i++) {
    said.push(await page.evaluate(() => document.activeElement!.getAttribute("aria-label")))
    await page.keyboard.press("Tab")
  }
  expect(said).toEqual(["Ann", "Bob", "Eve"].flatMap((name) => [`Mute ${name}`, `Listen to ${name} alone`]))
  await row(page, "Eve").getByRole("button", { name: "Mute Eve" }).press("Enter")
  await expect(row(page, "Eve").getByRole("button", { name: "Mute Eve" })).toHaveAttribute("aria-pressed", "true")
  await expect(row(page, "Eve")).not.toHaveAttribute("data-heard")
})

test("forty voices play together, and only what the line reaches is drawn again", async ({ page }) => {
  await open(page, undefined, "&many&w=860")
  await expect(voices(page).locator("[data-part=row]")).toHaveCount(40)
  await expect(voices(page).locator("[data-part=bar]").first()).toBeAttached()
  await page.getByTestId("toggle").click()
  await expect(status(page)).toHaveText("playing")
  const seen = await page.evaluate(async () => {
    const root = document.querySelector("[data-lp-player-voices]")!
    let bars = 0
    const watch = new MutationObserver((all) => {
      for (const one of all) if ((one.target as Element).matches("[data-part=bar]")) bars++
    })
    watch.observe(root, { subtree: true, attributes: true })
    const from = player.time.value
    await new Promise((done) => setTimeout(done, 1500))
    watch.disconnect()
    return { bars, drawn: root.querySelectorAll("[data-part=bar]").length, share: (player.time.value - from) / player.duration.value }
  })
  // Fill and class of each bar passed, and no other: the share of the way that was played.
  expect(seen.bars).toBeLessThan(seen.drawn * 2 * (seen.share + 0.1))
  expect(seen.bars).toBeGreaterThan(0)
  // To the end, however many begin at once on the way.
  await expect.poll(() => page.evaluate(() => player.time.value), { timeout: 20_000 }).toBeGreaterThan(8)
  expect(await page.evaluate(() => mix.parts.value.filter((one) => one.failed).length)).toBe(0)
})

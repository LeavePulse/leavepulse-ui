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
async function open(page: Page, hold?: string) {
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
  await page.route("**/voice-*.wav", (route) => (!let_go && route.request().url().includes(`voice-${hold}`) ? void held.push(route) : answer(route)))
  await page.goto("/tests/browser/?scenario=mix-bits")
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
  await expect.poll(() => off(page, "bob", 1.5)).toBeLessThan(0.1)
  await page.evaluate(() => player.seek(7))
  await expect.poll(async () => (await at(page, "eve"))!.paused).toBe(false)
  await expect.poll(() => off(page, "eve", 6)).toBeLessThan(0.1)
  await page.evaluate(() => player.setRate(1.5))
  await expect.poll(async () => (await at(page, "ann"))!.rate).toBeCloseTo(1.5, 1)
  await expect.poll(() => off(page, "eve", 6)).toBeLessThan(0.1)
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
  await expect.poll(() => off(page, "bob", 1.5)).toBeLessThan(0.1)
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
  await expect.poll(() => off(page, "new", 0)).toBeLessThan(0.1)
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

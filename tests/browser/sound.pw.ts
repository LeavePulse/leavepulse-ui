import { expect, test } from "./fixtures"

/* A stand-in AudioContext that counts the voices started, so the test hears without speakers. */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __voices: number; __audio: { state: string } }
    w.__voices = 0
    const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} })
    const node = () => ({ connect() {}, disconnect() {} })
    class FakeContext {
      state = "running"
      currentTime = 0
      constructor() { w.__audio = this }
      suspend() { this.state = "suspended"; return Promise.resolve() }
      sampleRate = 8000
      destination = node()
      resume() { this.state = "running"; return Promise.resolve() }
      createOscillator() { return { ...node(), type: "sine", frequency: param(), setPeriodicWave() {}, start() { w.__voices++ }, stop() {} } }
      createBufferSource() { return { ...node(), buffer: null, start() { w.__voices++ }, stop() {} } }
      createBuffer(_c: number, n: number) { return { sampleRate: 8000, getChannelData: () => new Float32Array(n) } }
      createGain() { return { ...node(), gain: param() } }
      createBiquadFilter() { return { ...node(), type: "lowpass", frequency: param(), Q: param() } }
      createDynamicsCompressor() { return { ...node(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() } }
      createConvolver() { return { ...node(), buffer: null } }
      createStereoPanner() { return { ...node(), pan: param() } }
      createPeriodicWave() { return {} }
    }
    ;(window as unknown as { AudioContext: unknown }).AudioContext = FakeContext
  })
  await page.goto("/tests/browser/?scenario=sound-bits")
})

const voices = (page: import("@playwright/test").Page) => page.evaluate(() => (window as unknown as { __voices: number }).__voices)

test("sounds are off until turned on, then a switch and a toast are heard", async ({ page }) => {
  await page.getByRole("switch", { name: "Wi-Fi" }).click()
  await page.getByRole("button", { name: "Toast" }).click()
  await page.waitForTimeout(100)
  expect(await voices(page)).toBe(0)

  await page.getByRole("switch", { name: "Interface sounds" }).click()
  // The switch that turned them on is the first one heard (once the synthesiser has loaded).
  await expect.poll(() => voices(page)).toBeGreaterThan(0)
  const afterOn = await voices(page)

  // A human pace: the same sound repeats at most every 100 ms.
  await page.waitForTimeout(150)
  await page.getByRole("switch", { name: "Wi-Fi" }).click()
  await expect.poll(() => voices(page)).toBeGreaterThan(afterOn)
  const afterToggle = await voices(page)
  await page.getByRole("button", { name: "Toast" }).click()
  await expect.poll(() => voices(page)).toBeGreaterThan(afterToggle)
})

test("the choice is remembered across a reload", async ({ page }) => {
  await page.getByRole("switch", { name: "Interface sounds" }).click()
  await page.reload()
  await expect(page.getByRole("switch", { name: "Interface sounds" })).toBeChecked()
  const before = await voices(page)
  await page.getByRole("switch", { name: "Wi-Fi" }).click()
  await expect.poll(() => voices(page)).toBeGreaterThan(before)
})

test("a preview plays even with sound off", async ({ page }) => {
  await page.getByRole("button", { name: "Preview" }).click()
  // The synthesiser loads on first use, so the voices start a moment after the click.
  await expect.poll(() => voices(page)).toBe(3)
})

test("the sound toggle flips sound, and its panel sets volume and pack, remembered", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=sound-toggle")
  const speaker = page.getByRole("button", { name: "Interface sounds" })
  await expect(speaker).toHaveAttribute("aria-pressed", "false")
  await speaker.click()
  await expect(speaker).toHaveAttribute("aria-pressed", "true")
  await expect.poll(() => voices(page)).toBeGreaterThan(0)
  await page.getByRole("button", { name: "Sound settings" }).click()
  await page.getByRole("radio", { name: /Glass/ }).click()
  await expect(page.getByRole("radio", { name: /Glass/ })).toHaveAttribute("aria-checked", "true")
  await page.reload()
  await page.getByRole("button", { name: "Sound settings" }).click()
  await expect(page.getByRole("radio", { name: /Glass/ })).toHaveAttribute("aria-checked", "true")
  await expect(page.getByRole("button", { name: "Interface sounds" })).toHaveAttribute("aria-pressed", "true")
})

test("a right-click on the speaker is a menu: sound on/off, packs, volume steps, and the panel", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=sound-toggle")
  const speaker = page.getByRole("button", { name: "Interface sounds" })
  await speaker.click({ button: "right" })
  // A tick-box item keeps the menu open, to set more than one thing.
  await page.getByRole("menuitemcheckbox", { name: "Interface sounds" }).click()
  await expect(page.getByRole("menuitemcheckbox", { name: "Interface sounds" })).toHaveAttribute("aria-checked", "true")
  await page.keyboard.press("Escape")
  await expect(speaker).toHaveAttribute("aria-pressed", "true")

  await speaker.click({ button: "right" })
  await page.getByRole("menuitemradio", { name: "Wood" }).click()
  await speaker.click({ button: "right" })
  await expect(page.getByRole("menuitemradio", { name: "Wood" })).toHaveAttribute("aria-checked", "true")
  await page.getByRole("menuitem", { name: "Volume" }).hover()
  await page.getByRole("menuitemradio", { name: "25%" }).click()

  await speaker.click({ button: "right" })
  await page.getByRole("menuitem", { name: "Sound settings…" }).click()
  await expect(page.getByRole("radio", { name: /Wood/ })).toHaveAttribute("aria-checked", "true")
  await expect(page.getByRole("slider", { name: "Volume" })).toHaveAttribute("aria-valuenow", "25")
})

test("previewing a pack plays it without storing it as the person's choice", async ({ page }) => {
  await page.goto("/tests/browser/?scenario=sound-toggle")
  await page.evaluate(() => localStorage.removeItem("lp-sound"))
  await page.reload()
  await page.getByRole("button", { name: "Sound settings" }).click()
  await page.getByRole("button", { name: "Play Wood" }).click()
  await expect.poll(() => voices(page)).toBeGreaterThan(0)
  const stored = await page.evaluate(() => localStorage.getItem("lp-sound"))
  expect(stored === null || !JSON.parse(stored).pack).toBe(true)
})

test("one action makes one sound: the same sound twice within 100 ms plays once", async ({ page }) => {
  await page.getByRole("switch", { name: "Interface sounds" }).click()
  await page.waitForTimeout(150)
  const before = await voices(page)
  await page.evaluate(() => {
    const wifi = document.querySelector<HTMLElement>('[role="switch"][aria-label="Wi-Fi"]') ?? [...document.querySelectorAll<HTMLElement>('[role="switch"]')].find((e) => e.textContent?.includes("Wi-Fi") || e.closest("label")?.textContent?.includes("Wi-Fi"))
    wifi?.click()
    wifi?.click()
  })
  await page.waitForTimeout(100)
  const one = (await voices(page)) - before
  expect(one).toBeGreaterThan(0)
  await page.waitForTimeout(150)
  const mid = await voices(page)
  await page.getByRole("switch", { name: "Wi-Fi" }).click()
  await expect.poll(() => voices(page)).toBe(mid + one)
})

const audioState = (page: import("@playwright/test").Page) => page.evaluate(() => (window as unknown as { __audio?: { state: string } }).__audio?.state)

test("the audio context sleeps a few seconds after the last sound, and the next sound wakes it and plays", async ({ page }) => {
  await page.getByRole("button", { name: "Preview" }).click()
  await expect.poll(() => voices(page)).toBeGreaterThan(0)
  expect(await audioState(page)).toBe("running")
  await page.waitForTimeout(1500)
  expect(await audioState(page)).toBe("running")
  await expect.poll(() => audioState(page), { timeout: 6000 }).toBe("suspended")
  const before = await voices(page)
  await page.getByRole("button", { name: "Preview" }).click()
  await expect.poll(() => voices(page)).toBeGreaterThan(before)
  expect(await audioState(page)).toBe("running")
})

test("the audio context sleeps at once when the window goes idle", async ({ page }) => {
  await page.getByRole("button", { name: "Preview" }).click()
  await expect.poll(() => voices(page)).toBeGreaterThan(0)
  await page.getByRole("button", { name: "Save power" }).click()
  await expect.poll(() => audioState(page), { timeout: 500 }).toBe("suspended")
})

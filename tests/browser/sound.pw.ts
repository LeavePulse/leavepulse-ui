import { expect, test } from "./fixtures"

/* A stand-in AudioContext that counts the voices started, so the test hears without speakers. */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __voices: number }
    w.__voices = 0
    const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} })
    const node = () => ({ connect() {}, disconnect() {} })
    class FakeContext {
      state = "running"
      currentTime = 0
      sampleRate = 8000
      destination = node()
      resume() { return Promise.resolve() }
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
  const afterOn = await voices(page)
  expect(afterOn).toBeGreaterThan(0) // the switch that turned them on is the first one heard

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
  expect(await voices(page)).toBe(3)
})

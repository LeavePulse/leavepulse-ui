import { describe, expect, test } from "bun:test"
import { bindTauriIdle, LP_IDLE_BLUR_DELAY_MS, lpIdle, lpUnseen, setLpIdle, useLpIdle, type TauriIdleWindow } from "../src/composables/idle"

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function fakeWindow(minimized = false) {
  let focusHandler: ((event: { payload: boolean }) => void) | undefined
  let resizeHandler: ((event: unknown) => void) | undefined
  const unlistened: string[] = []
  const state = { minimized }
  const win: TauriIdleWindow = {
    onFocusChanged: async (handler) => {
      focusHandler = handler
      return () => unlistened.push("focus")
    },
    onResized: async (handler) => {
      resizeHandler = handler
      return () => unlistened.push("resize")
    },
    isMinimized: async () => state.minimized,
    isFocused: async () => true,
  }
  return { win, state, unlistened, focus: (on: boolean) => focusHandler?.({ payload: on }), resize: () => resizeHandler?.({}) }
}

describe("idle reasons", () => {
  test("idle is any reason on; reasons stack", () => {
    const { idle, reasons } = useLpIdle()
    expect(idle.value).toBe(false)
    setLpIdle("user", true)
    setLpIdle("blur", true)
    expect(lpIdle()).toBe(true)
    expect([...reasons.value].sort()).toEqual(["blur", "user"])
    setLpIdle("user", false)
    expect(idle.value).toBe(true)
    setLpIdle("blur", false)
    expect(idle.value).toBe(false)
  })

  test("only hidden and minimised count as unseen", () => {
    setLpIdle("blur", true)
    expect(lpUnseen()).toBe(false)
    setLpIdle("minimized", true)
    expect(lpUnseen()).toBe(true)
    setLpIdle("blur", false)
    setLpIdle("minimized", false)
    expect(lpUnseen()).toBe(false)
  })
})

describe("bindTauriIdle", () => {
  test("focus lost goes idle after the delay, focus back wakes at once", async () => {
    const fake = fakeWindow()
    const stop = bindTauriIdle(fake.win)
    await wait(5)
    fake.focus(false)
    await wait(LP_IDLE_BLUR_DELAY_MS / 2)
    expect(lpIdle()).toBe(false)
    await wait(LP_IDLE_BLUR_DELAY_MS / 2 + 50)
    expect(useLpIdle().reasons.value.has("blur")).toBe(true)
    fake.focus(true)
    expect(lpIdle()).toBe(false)
    stop()
    expect(fake.unlistened.sort()).toEqual(["focus", "resize"])
  })

  test("a minimised window is idle and unseen at once, restored it wakes", async () => {
    const fake = fakeWindow(true)
    const stop = bindTauriIdle(fake.win)
    await wait(5)
    expect(lpUnseen()).toBe(true)
    fake.state.minimized = false
    fake.resize()
    await wait(5)
    expect(lpIdle()).toBe(false)
    fake.state.minimized = true
    fake.resize()
    await wait(5)
    stop()
    expect(lpIdle()).toBe(false)
  })

  test("a window with only onFocusChanged is enough", async () => {
    let handler: ((event: { payload: boolean }) => void) | undefined
    const stop = bindTauriIdle({ onFocusChanged: async (h) => ((handler = h), () => {}) })
    await wait(5)
    handler?.({ payload: false })
    await wait(LP_IDLE_BLUR_DELAY_MS + 50)
    expect(lpIdle()).toBe(true)
    stop()
    expect(lpIdle()).toBe(false)
  })
})

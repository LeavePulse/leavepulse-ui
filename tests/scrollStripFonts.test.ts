import { afterAll, beforeAll, describe, expect, spyOn, test } from "bun:test"
import { effectScope } from "vue"
import { useScrollStrip } from "../src/composables/useScrollStrip"

/* A row 100px wide whose picked item is its last: the web font moves it and widens it. */
function scene() {
  const listeners = new Map<string, Set<(e: unknown) => void>>()
  const events = {
    addEventListener: (name: string, fn: (e: unknown) => void) => void (listeners.get(name) ?? listeners.set(name, new Set()).get(name)!).add(fn),
    removeEventListener: (name: string, fn: (e: unknown) => void) => void listeners.get(name)?.delete(fn),
  }
  const fire = (name: string, event: unknown = {}) => [...(listeners.get(name) ?? [])].forEach((fn) => fn(event))
  const frames: (() => void)[] = []
  class Observer {
    observe() {}
    disconnect() {}
  }
  const win = {
    ...events,
    ResizeObserver: Observer,
    MutationObserver: Observer,
    requestAnimationFrame: (fn: () => void) => frames.push(fn),
    cancelAnimationFrame: () => frames.splice(0),
    getComputedStyle: () => ({ scrollSnapType: "none" }),
    matchMedia: () => ({ matches: true }),
    document: { fonts: events },
  }
  const doc = { defaultView: win, nodeType: 9, scrollingElement: null }
  const place = { left: 40, width: 50 }
  const row = {
    ...events,
    nodeType: 1,
    style: {} as Record<string, string>,
    ownerDocument: doc,
    children: [],
    clientWidth: 100,
    scrollLeft: 0,
    get scrollWidth() {
      return Math.max(100, place.left + place.width)
    },
    contains: () => true,
    getBoundingClientRect: () => ({ left: 0, right: 100, top: 0, bottom: 20 }),
    scrollTo: ({ left }: { left: number }) => void (row.scrollLeft = Math.max(0, Math.min(left, row.scrollWidth - 100))),
  }
  const item = {
    ownerDocument: doc,
    getBoundingClientRect: () => ({ left: place.left - row.scrollLeft, right: place.left - row.scrollLeft + place.width, width: place.width, height: 20, top: 0, bottom: 20 }),
  } as unknown as Element
  const scope = effectScope()
  const strip = scope.run(() => useScrollStrip(() => row as unknown as HTMLElement))!
  return {
    strip,
    row,
    item,
    fire,
    stop: () => scope.stop(),
    listening: () => listeners.get("loadingdone")?.size ?? 0,
    fontsArrive() {
      Object.assign(place, { left: 110, width: 60 })
      fire("loadingdone")
      frames.splice(0).forEach((fn) => fn())
    },
  }
}

/* The composable runs in a bare scope here, and Vue says so for each of its unmount hooks. */
let warned: ReturnType<typeof spyOn>
beforeAll(() => void (warned = spyOn(console, "warn").mockImplementation(() => {})))
afterAll(() => warned.mockRestore())

describe("a web font that arrives after the row was measured", () => {
  test("keeps in view what was brought there, though the row used to fit", () => {
    const { strip, row, item, fontsArrive } = scene()
    strip.reveal(item, { smooth: false })
    expect(strip.overflowing.value).toBe(false)
    expect(row.scrollLeft).toBe(0)
    fontsArrive()
    expect(strip.overflowing.value).toBe(true)
    expect(row.scrollLeft).toBe(70)
  })

  test("leaves the row where the person scrolled it", () => {
    for (const [name, event] of [["pointerdown", {}], ["wheel", { deltaX: 20, deltaY: 0 }]] as const) {
      const { strip, row, item, fire, fontsArrive } = scene()
      strip.reveal(item, { smooth: false })
      fire(name, event)
      fontsArrive()
      expect(row.scrollLeft).toBe(0)
    }
  })

  test("stops listening with its component", () => {
    const { listening, stop } = scene()
    expect(listening()).toBe(1)
    stop()
    expect(listening()).toBe(0)
  })
})

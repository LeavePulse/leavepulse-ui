import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from "bun:test"
// Vue looks for a document as it loads, and has to load before the one below stands in for it.
import "vue"

type Listener = () => void
const listeners = new Map<string, Listener[]>()
const on = (type: string, fn: Listener) => listeners.set(type, [...(listeners.get(type) ?? []), fn])
const fire = (type: string) => listeners.get(type)?.forEach((fn) => fn())
const doc = { title: "Console", hidden: false, focused: true, hasFocus: () => doc.focused, addEventListener: on }
const sent: Array<{ title: string; options: NotificationOptions; closed: boolean; onclick: (() => void) | null }> = []
class FakeNotification {
  static permission: NotificationPermission = "default"
  static answer: NotificationPermission = "granted"
  static requestPermission = async () => (FakeNotification.permission = FakeNotification.answer)
  onclick: (() => void) | null = null
  record: (typeof sent)[number]
  constructor(title: string, options: NotificationOptions) {
    this.record = { title, options, closed: false, onclick: null }
    sent.push(this.record)
    queueMicrotask(() => (this.record.onclick = this.onclick))
  }
  close() {
    this.record.closed = true
  }
}

let mod: typeof import("../src/composables/useAttention")

beforeAll(async () => {
  Object.assign(globalThis, { document: doc, window: { addEventListener: on, focus: () => {} }, Notification: FakeNotification })
  mod = await import("../src/composables/useAttention")
})

afterAll(() => {
  for (const key of ["document", "window", "Notification"]) Reflect.deleteProperty(globalThis, key)
})

// What the composable remembers is one for the page: it is put back through the composable itself.
const forget = async () => {
  FakeNotification.answer = "default"
  await mod.useAttention().requestPermission()
  FakeNotification.answer = "granted"
}
beforeEach(forget)

afterEach(() => {
  mod.useAttention().clear()
  doc.title = "Console"
  doc.hidden = false
  doc.focused = true
  sent.length = 0
})

const away = () => {
  doc.hidden = true
  doc.focused = false
}
const back = () => {
  doc.hidden = false
  doc.focused = true
  fire("visibilitychange")
}

test("a call does nothing while the tab is focused", () => {
  const attention = mod.useAttention()
  expect(attention.call("Server ready")).toBe(false)
  expect(doc.title).toBe("Console")
  expect(attention.calling.value).toBe(false)
})

test("a call from a hidden tab flashes the title until the tab is back", async () => {
  const attention = mod.useAttention({ interval: 250 })
  away()
  expect(attention.call("Server ready")).toBe(true)
  expect(doc.title).toBe("Server ready")
  expect(attention.calling.value).toBe(true)
  await new Promise((r) => setTimeout(r, 300))
  expect(doc.title).toBe("Console")
  expect(sent).toHaveLength(0)
  back()
  expect(attention.calling.value).toBe(false)
  expect(doc.title).toBe("Console")
})

test("with permission a call also sends a notification, closed when the tab is back", () => {
  FakeNotification.permission = "granted"
  const attention = mod.useAttention()
  away()
  attention.call({ title: "Server ready", body: "survival-01 is up", tag: "server", flash: "(1) Console" })
  expect(doc.title).toBe("(1) Console")
  expect(sent).toEqual([{ title: "Server ready", options: { body: "survival-01 is up", icon: undefined, tag: "server" }, closed: false, onclick: null }])
  back()
  expect(sent[0]!.closed).toBe(true)
})

test("a title the app changes while flashing is the one put back", async () => {
  const attention = mod.useAttention({ interval: 250 })
  away()
  attention.call("Done")
  doc.title = "Console (2)"
  await new Promise((r) => setTimeout(r, 300))
  expect(doc.title).toBe("Done")
  back()
  expect(doc.title).toBe("Console (2)")
})

test("requestPermission reports what the browser answered", async () => {
  const attention = mod.useAttention()
  expect(attention.permission.value).toBe("default")
  expect(await attention.requestPermission()).toBe("granted")
  expect(attention.permission.value).toBe("granted")
})

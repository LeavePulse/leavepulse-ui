import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test"
import { effectScope, ref, type EffectScope } from "vue"
import { useFormDraft, type UseFormDraft, type UseFormDraftOptions } from "../src/composables/useFormDraft"

const store = new Map<string, string>()
const fake = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
}
const g = globalThis as { window?: { localStorage?: unknown } }
const hadWindow = "window" in globalThis
let saved: unknown

beforeAll(() => {
  g.window ??= {}
  saved = g.window.localStorage
  Object.defineProperty(g.window, "localStorage", { value: fake, configurable: true, writable: true })
})

afterAll(() => {
  if (!hadWindow) delete g.window
  else Object.defineProperty(g.window!, "localStorage", { value: saved, configurable: true, writable: true })
})

beforeEach(() => store.clear())

// A form left mounted goes on writing under its key, into the next test's draft.
const mounted: EffectScope[] = []
const mount = () => {
  const scope = effectScope()
  mounted.push(scope)
  return scope
}
afterEach(() => mounted.splice(0).forEach((scope) => scope.stop()))

const DAY_MS = 24 * 60 * 60 * 1000
const stamp = (msAgo = 0) => new Date(Date.now() - msAgo).toISOString()
const envelope = (fields: object) => JSON.stringify({ version: 1, ...fields })

function draftOf<T>(options: Partial<UseFormDraftOptions<T>> & { key: UseFormDraftOptions<T>["key"] }): UseFormDraft<T> {
  return mount().run(() => useFormDraft<T>({ value: () => null as T, disabled: true, ...options }))!
}

describe("useFormDraft", () => {
  test("a sound envelope is offered and read back", () => {
    store.set("k", envelope({ savedAt: stamp(), value: { name: "a" } }))
    const draft = draftOf<{ name: string }>({ key: "k" })
    expect(draft.hasDraft.value).toBe(true)
    expect(draft.read()).toEqual({ name: "a" })
  })

  for (const [name, savedAt] of [["missing", undefined], ["not a string", 5], ["not a date", "soon"]] as const) {
    test(`a ${name} stamp is damage, with or without an age limit`, () => {
      for (const maxAgeMs of [DAY_MS, 0]) {
        store.set("k", envelope({ savedAt, value: 1 }))
        const draft = draftOf<number>({ key: "k", maxAgeMs })
        expect(draft.hasDraft.value).toBe(false)
        expect(draft.read()).toBeNull()
        expect(store.has("k")).toBe(false)
      }
    })
  }

  test("a stamp from the future is held to the age limit, a small skew is not", () => {
    store.set("k", envelope({ savedAt: stamp(-2 * DAY_MS), value: 1 }))
    expect(draftOf<number>({ key: "k", maxAgeMs: DAY_MS }).hasDraft.value).toBe(false)
    store.set("k", envelope({ savedAt: stamp(-1000), value: 1 }))
    expect(draftOf<number>({ key: "k", maxAgeMs: DAY_MS }).hasDraft.value).toBe(true)
  })

  test("an envelope without a value reads as null, never undefined", () => {
    store.set("k", envelope({ savedAt: stamp() }))
    const draft = draftOf<number>({ key: "k" })
    expect(draft.hasDraft.value).toBe(false)
    expect(draft.read()).toBeNull()
  })

  test("a stored null is a value", () => {
    store.set("k", envelope({ savedAt: stamp(), value: null }))
    expect(draftOf<null>({ key: "k" }).hasDraft.value).toBe(true)
  })

  test("validate turns away a draft of an older form shape", () => {
    const validate = (value: unknown): value is { name: string } => typeof (value as { name?: unknown })?.name === "string"
    store.set("k", envelope({ savedAt: stamp(), value: { title: "old" } }))
    const draft = draftOf<{ name: string }>({ key: "k", validate })
    expect(draft.hasDraft.value).toBe(false)
    expect(draft.read()).toBeNull()
    expect(store.has("k")).toBe(false)
  })

  test("discard with the key an action started under leaves the new subject's draft", () => {
    store.set("a", envelope({ savedAt: stamp(), value: 1 }))
    store.set("b", envelope({ savedAt: stamp(), value: 2 }))
    const key = ref("a")
    const draft = draftOf<number>({ key })
    key.value = "b"
    draft.discard("a")
    expect(store.has("a")).toBe(false)
    expect(store.has("b")).toBe(true)
  })

  test("discard with no key acts on the current one, also when bound to an event", () => {
    store.set("k", envelope({ savedAt: stamp(), value: 1 }))
    const draft = draftOf<number>({ key: "k" })
    ;(draft.discard as (arg: unknown) => void)({ type: "click" })
    expect(draft.hasDraft.value).toBe(false)
    expect(store.has("k")).toBe(false)
  })
})

import { nextTick } from "vue"
import { hasFormDraft, listFormDrafts } from "../src/composables/useFormDraft"
import type { DraftMeta, DraftRecord, DraftStorage } from "../src/composables/draftStorage"

const tick = async () => {
  await nextTick()
  await nextTick()
  await new Promise((r) => setTimeout(r, 0))
}

// Sending outlives the form on purpose, so a test's remote store goes down with it:
// still up, it would take the next test's draft from the store they share and call it sent.
const remotes: { down: boolean }[] = []
afterEach(() => remotes.splice(0).forEach((remote) => (remote.down = true)))

function memoryRemote() {
  const items = new Map<string, DraftRecord>()
  const remote = {
    items,
    down: false,
    sets: 0,
    async get(key: string) {
      if (remote.down) throw new Error("offline")
      return items.get(key) ?? null
    },
    async set(key: string, value: unknown, meta: DraftMeta) {
      if (remote.down) throw new Error("offline")
      remote.sets++
      items.set(key, { value: JSON.parse(JSON.stringify(value)), meta: { ...meta } })
    },
    async delete(key: string) {
      if (remote.down) throw new Error("offline")
      items.delete(key)
    },
    async list(prefix?: string) {
      return [...items].filter(([k]) => !prefix || k.startsWith(prefix)).map(([key, r]) => ({ key, meta: r.meta }))
    },
  }
  remotes.push(remote)
  return remote satisfies DraftStorage
}

function session<T extends object>(form: ReturnType<typeof ref<T>>, extra: Record<string, unknown> = {}) {
  return mount().run(() => useFormDraft({ key: "s", source: form as never, ...extra }))! as unknown as {
    state: { value: string }
    savedAt: { value: string | null }
    start: (v?: unknown) => void
    restore: () => void
    drop: () => void
    clear: (v?: unknown) => void
  }
}

describe("useFormDraft session", () => {
  test("a draft from the same version is put back by itself; drop returns to the start", async () => {
    const form = ref({ name: "", note: "" })
    const a = session(form)
    a.start(1)
    await tick()
    form.value.name = "Ada"
    await tick()
    expect(store.has("s")).toBe(true)

    const again = ref({ name: "", note: "" })
    const b = session(again)
    b.start(1)
    await tick()
    expect(b.state.value).toBe("restored")
    expect(again.value.name).toBe("Ada")
    b.drop()
    await tick()
    expect(again.value.name).toBe("")
    expect(store.has("s")).toBe(false)
  })

  test("a draft from another version is offered and held until answered", async () => {
    const form = ref({ name: "" })
    const a = session(form)
    a.start("v1")
    await tick()
    form.value.name = "Old"
    await tick()

    const again = ref({ name: "Loaded" })
    const b = session(again)
    b.start("v2")
    await tick()
    expect(b.state.value).toBe("offered")
    expect(again.value.name).toBe("Loaded")
    again.value.name = "Typed past it"
    await tick()
    expect(JSON.parse(store.get("s")!).value.name).toBe("Old")
    b.restore()
    await tick()
    expect(again.value.name).toBe("Old")
    expect(b.state.value).toBe("restored")
  })

  test("omitted fields are never written and survive a restore", async () => {
    const form = ref({ name: "", password: "" })
    const a = session(form, { omit: ["password"] })
    a.start()
    await tick()
    form.value = { name: "Ada", password: "secret" }
    await tick()
    expect(store.get("s")).not.toContain("secret")
    const again = ref({ name: "", password: "kept" })
    session(again, { omit: ["password"] }).start()
    await tick()
    expect(again.value).toEqual({ name: "Ada", password: "kept" })
  })

  test("a form back at its start leaves no draft; clear takes the saved form as the new start", async () => {
    const form = ref({ name: "" })
    const a = session(form)
    a.start()
    await tick()
    form.value.name = "x"
    await tick()
    expect(store.has("s")).toBe(true)
    form.value.name = ""
    await tick()
    expect(store.has("s")).toBe(false)
    form.value.name = "saved"
    await tick()
    a.clear()
    await tick()
    expect(store.has("s")).toBe(false)
    form.value.name = "saved"
    await tick()
    expect(store.has("s")).toBe(false)
  })

  test("a { value, apply } source and an empty key", async () => {
    let held = { n: 0 }
    const source = { value: () => held, apply: (v: { n: number }) => void (held = { ...v }) }
    const off = mount().run(() => useFormDraft({ key: () => false, source }))!
    off.start()
    await tick()
    held = { n: 5 }
    await tick()
    expect(store.size).toBe(0)
  })

  test("the remote store gets the draft after the pause, and a fresher remote copy wins on opening", async () => {
    const remote = memoryRemote()
    const form = ref({ name: "" })
    const a = session(form, { storage: remote, debounceMs: 5 })
    a.start()
    await tick()
    form.value.name = "here"
    await tick()
    await new Promise((r) => setTimeout(r, 30))
    expect((remote.items.get("s")?.value as { name: string }).name).toBe("here")
    expect(JSON.parse(store.get("s")!).pending).toBe(false)

    remote.items.set("s", { value: { name: "from the phone" }, meta: { savedAt: new Date(Date.now() + 1000).toISOString(), base: null } })
    const again = ref({ name: "" })
    const b = session(again, { storage: remote, debounceMs: 5 })
    b.start()
    await tick()
    await tick()
    expect(again.value.name).toBe("from the phone")
    expect(b.state.value).toBe("restored")
    await new Promise((r) => setTimeout(r, 40))
  })

  test("a remote store that is down keeps the local draft and sends it later", async () => {
    const remote = memoryRemote()
    remote.down = true
    const form = ref({ name: "" })
    const a = session(form, { storage: remote, debounceMs: 5 })
    a.start()
    await tick()
    form.value.name = "offline"
    await tick()
    await new Promise((r) => setTimeout(r, 30))
    expect(JSON.parse(store.get("s")!).pending).toBe(true)
    expect(JSON.parse(store.get("lp.drafts.outbox")!)).toContain("s")
    remote.down = false
    globalThis.dispatchEvent?.(new Event("online"))
    const listed = await listFormDrafts("", { storage: remote })
    expect(listed.map((d) => d.key)).toContain("s")
    expect(await hasFormDraft("s", { storage: remote })).toBe(true)
    await new Promise((r) => setTimeout(r, 40))
  })

  test("a draft changed on another device while the form is open is offered, not overwritten", async () => {
    const remote = memoryRemote()
    const form = ref({ name: "" })
    const a = session(form, { storage: remote, debounceMs: 5 })
    a.start()
    await tick()
    await tick()
    form.value.name = "mine"
    await tick()
    await new Promise((r) => setTimeout(r, 30))
    remote.items.set("s", { value: { name: "theirs" }, meta: { savedAt: new Date(Date.now() + 5000).toISOString(), base: null } })
    form.value.name = "mine again"
    await tick()
    await new Promise((r) => setTimeout(r, 30))
    expect(a.state.value).toBe("offered")
    expect((remote.items.get("s")!.value as { name: string }).name).toBe("theirs")
    a.restore()
    await tick()
    expect(form.value.name).toBe("theirs")
  })
})

import { discardFormDraft, useDraftPeek } from "../src/composables/useFormDraft"

describe("draft data and discarding without the form", () => {
  test("data rides in the meta: the local index, the peek, the list and the remote store", async () => {
    const remote = memoryRemote()
    const form = ref({ name: "" })
    const a = session(form, { storage: remote, debounceMs: 5, label: "Ban for @ada", data: () => ({ route: "ban", params: { id: 7 } }) })
    a.start()
    await tick()
    form.value.name = "spam"
    await tick()
    await new Promise((r) => setTimeout(r, 30))
    expect(JSON.parse(store.get("lp.drafts.index")!).s.data).toEqual({ route: "ban", params: { id: 7 } })
    expect(remote.items.get("s")!.meta.data).toEqual({ route: "ban", params: { id: 7 } })
    const listed = await listFormDrafts("", { storage: remote })
    expect(listed.find((d) => d.key === "s")!.meta).toMatchObject({ label: "Ban for @ada", data: { route: "ban", params: { id: 7 } } })
    const peek = mount().run(() => useDraftPeek("s"))!
    expect(peek.meta.value?.data).toEqual({ route: "ban", params: { id: 7 } })
  })

  test("empty or non-object data is left out", async () => {
    for (const data of [{}, [], null]) {
      store.clear()
      const form = ref({ name: "" })
      const a = session(form, { data: () => data })
      a.start()
      await tick()
      form.value.name = "x"
      await tick()
      expect("data" in JSON.parse(store.get("s")!)).toBe(false)
    }
  })

  test("discardFormDraft forgets a draft here and in the remote store, and a peek sees it go", async () => {
    const remote = memoryRemote()
    const form = ref({ name: "" })
    const a = session(form, { storage: remote, debounceMs: 5 })
    a.start()
    await tick()
    form.value.name = "keep me?"
    await tick()
    await new Promise((r) => setTimeout(r, 30))
    expect(remote.items.has("s")).toBe(true)
    const peek = mount().run(() => useDraftPeek("s"))!
    expect(peek.exists.value).toBe(true)
    discardFormDraft("s", { storage: remote })
    expect(store.has("s")).toBe(false)
    expect(peek.exists.value).toBe(false)
    expect(JSON.parse(store.get("lp.drafts.index")!).s).toBeUndefined()
    await new Promise((r) => setTimeout(r, 30))
    expect(remote.items.has("s")).toBe(false)
    discardFormDraft("")
    discardFormDraft(null)
  })
})

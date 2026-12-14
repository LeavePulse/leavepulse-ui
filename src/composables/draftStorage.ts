import { ref } from "vue"
import type { KitStorage } from "./useLpConfig"

/*
 * Where unfinished forms are kept, and how a draft gets from this tab to the
 * app's own store and back.
 *
 * Every draft is written to the kit's local storage first, synchronously: that
 * copy is what a reload finds on its first frame, and what survives a network
 * that is down. An app that wants drafts to follow a person across devices
 * hands in a `DraftStorage` (its API); changes then go there too, a moment
 * later (debounced, so typing is one request rather than one per key), and a
 * request that fails is kept in an outbox and sent again later. Nothing is
 * lost when the remote store is away: the local copy stays, marked as not yet
 * sent.
 *
 * On opening, the fresher of the two copies wins, by the time in its meta. A
 * draft that changed elsewhere while a form is open (another tab, another
 * device) is not merged or overwritten in silence: the session in
 * useFormDraft offers it, and the person picks.
 */

/** What is known about a draft besides its value: enough to list it. */
export interface DraftMeta {
  /** When it was last written, ISO-8601. Decides which copy is fresher. */
  savedAt: string
  /**
   * The version of the record the draft was begun from, as `useFormDraft`'s
   * session encodes it, or `null`. A draft whose base still matches the
   * record is put back by itself; one whose base moved is offered.
   */
  base: string | null
  /** What the form is, in the app's words ("Ban for @ada"), for a list of unfinished work. */
  label?: string
  /**
   * The app's own facts about the draft, as plain JSON: where the form lives
   * (a route name and its params), whose record it edits. Enough for a list
   * of unfinished work to open the form again without a table of key patterns.
   */
  data?: Record<string, unknown>
}

export interface DraftRecord<T = unknown> {
  value: T
  meta: DraftMeta
}

/**
 * An app's own store for drafts: a server, IndexedDB, a desktop shell.
 * Asynchronous; every method may reject, and a rejection only means "try
 * again later" (the kit keeps the local copy and retries).
 */
export interface DraftStorage {
  /** The draft under `key`, or `null` when there is none. */
  get(key: string): Promise<DraftRecord | null>
  set(key: string, value: unknown, meta: DraftMeta): Promise<void>
  delete(key: string): Promise<void>
  /** Every draft, or those whose key starts with `prefix`. Only meta is needed. */
  list(prefix?: string): Promise<{ key: string; meta: DraftMeta }[]>
}

/** `lpConfig({ drafts })`. */
export interface DraftsConfig {
  /** The app's store. Unset, drafts stay on this device. */
  storage?: DraftStorage
  /** How long typing has to pause before the remote store is written, ms. Default 800. */
  debounceMs?: number
}

/** Bumped when the envelope changes shape. A draft written by an older kit is
 *  dropped rather than half-read: a partially-applied draft is worse than none,
 *  because it looks like something a person typed. */
export const ENVELOPE_VERSION = 1

export interface DraftEnvelope<T = unknown> {
  version: number
  savedAt: string
  value: T
  /** Present on drafts written by a session (`useFormDraft` with `source`). */
  base?: string | null
  label?: string
  data?: Record<string, unknown>
  /** `true` written locally and not yet accepted by the remote store, `false` accepted; absent where there is no remote store. */
  pending?: boolean
}

const INDEX_KEY = "lp.drafts.index"
const OUTBOX_KEY = "lp.drafts.outbox"
const DEFAULT_DEBOUNCE_MS = 800
const RETRY_MIN_MS = 5_000
const RETRY_MAX_MS = 5 * 60_000

/** The window, when there is one that takes listeners (not SSR, not a test's partial stand-in). */
const eventWindow = () => (typeof window !== "undefined" && typeof window.addEventListener === "function" ? window : null)

export function normalizeDraftKey(key: unknown): string {
  return key === null || key === undefined || key === false ? "" : String(key).trim()
}

/*
 * Bumped on every write and removal this module makes, and on the `storage`
 * event (another tab), so peeks re-read without polling. Storage itself is
 * not reactive; this is the one place that knows it changed.
 */
export const draftRevision = ref(0)
const tabListeners = new Set<(key: string) => void>()
let listening = false
function bump() {
  draftRevision.value++
}
export function onOtherTab(listener: (key: string) => void): () => void {
  const win = eventWindow()
  if (!listening && win) {
    listening = true
    win.addEventListener("storage", (event) => {
      bump()
      if (event.key) for (const each of tabListeners) each(event.key)
    })
  }
  tabListeners.add(listener)
  return () => tabListeners.delete(listener)
}

/*
 * Whether an envelope is still worth offering. No side effects.
 *
 * Only this module writes these, so a missing value or an unreadable stamp is
 * damage rather than a draft of unknown age: offering it would make it
 * immortal, since its age could never pass `maxAge`. A stamp from the future
 * is measured the same way as one from the past, so a clock corrected by
 * minutes keeps the draft and a stamp years ahead cannot outlive `maxAge`.
 */
export function freshEnvelope<T>(
  parsed: DraftEnvelope<T> | null,
  maxAge: number,
  validate?: (value: unknown) => value is T,
): boolean {
  if (!parsed || typeof parsed !== "object" || parsed.version !== ENVELOPE_VERSION || !("value" in parsed)) return false
  const stamp = typeof parsed.savedAt === "string" ? Date.parse(parsed.savedAt) : Number.NaN
  if (Number.isNaN(stamp)) return false
  if (validate && !validate(parsed.value)) return false
  return maxAge <= 0 || Math.abs(Date.now() - stamp) <= maxAge
}

/** The raw envelope under `key`: `undefined` when there is nothing, `null` when it is unreadable. */
export function readLocal<T>(store: KitStorage, key: string): DraftEnvelope<T> | null | undefined {
  if (!key) return undefined
  const raw = store.get(key)
  if (!raw) return undefined
  try {
    return JSON.parse(raw) as DraftEnvelope<T>
  } catch {
    return null
  }
}

function readJson<T>(store: KitStorage, key: string, fallback: T): T {
  try {
    const raw = store.get(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

/*
 * The local index of drafts (key → meta), so the drafts on this device can be
 * listed without walking storage, which KitStorage cannot do. Drafts written
 * by kits older than 0.122 are not in it until they are written again.
 */
function indexOf(store: KitStorage): Record<string, DraftMeta> {
  const index = readJson<Record<string, DraftMeta>>(store, INDEX_KEY, {})
  return index && typeof index === "object" ? index : {}
}

export function writeLocal(store: KitStorage, key: string, envelope: DraftEnvelope): void {
  // A quota or storage turned off leaves the form unharmed; it simply has no safety net.
  store.set(key, JSON.stringify(envelope))
  const index = indexOf(store)
  index[key] = metaOf(envelope)
  store.set(INDEX_KEY, JSON.stringify(index))
  bump()
}

export function removeLocal(store: KitStorage, key: string): void {
  store.remove(key)
  const index = indexOf(store)
  if (key in index) {
    delete index[key]
    store.set(INDEX_KEY, JSON.stringify(index))
  }
  bump()
}

export function metaOf(envelope: DraftEnvelope): DraftMeta {
  return {
    savedAt: envelope.savedAt,
    base: envelope.base ?? null,
    ...(envelope.label ? { label: envelope.label } : {}),
    ...(isData(envelope.data) ? { data: envelope.data } : {}),
  }
}

export function envelopeOf(record: DraftRecord): DraftEnvelope {
  return {
    version: ENVELOPE_VERSION,
    savedAt: record.meta.savedAt,
    value: record.value,
    base: record.meta.base ?? null,
    ...(record.meta.label ? { label: record.meta.label } : {}),
    ...(isData(record.meta.data) ? { data: record.meta.data } : {}),
  }
}

/** A plain object with at least one field: what `data` must be to be kept. */
export function isData(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length > 0
}

const stampOf = (savedAt: string | undefined) => (savedAt ? Date.parse(savedAt) || 0 : 0)

/** Values compared as stored: JSON, so key order from one serializer is stable. */
export const sameValue = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** What a reconcile settled on for one key. */
export interface Reconciled {
  /** The fresher copy is now the local one; `null` when there is no draft any more. */
  envelope: DraftEnvelope | null
  /** The remote copy won over what this device had (it is newer, or this one was gone). */
  fromRemote: boolean
}

/*
 * The remote half, one per (remote store, local store) pair. Module-level and
 * not tied to a component: a debounced write still lands after the dialog
 * that typed it has closed, and the outbox is retried by whichever form mounts
 * next.
 */
export class DraftSync {
  private timers = new Map<string, ReturnType<typeof setTimeout>>()
  /** The remote copy's `savedAt` as last seen or written by this tab, per key: what "changed elsewhere" is measured against. */
  private known = new Map<string, string | null>()
  private conflictListeners = new Map<string, Set<(record: DraftRecord) => void>>()
  private retryTimer: ReturnType<typeof setTimeout> | undefined
  private retryDelay = RETRY_MIN_MS

  constructor(
    readonly remote: DraftStorage,
    readonly local: KitStorage,
    public debounceMs = DEFAULT_DEBOUNCE_MS,
  ) {
    eventWindow()?.addEventListener("online", () => this.retryNow())
    if (this.outbox().length) this.scheduleRetry(0)
  }

  private outbox(): string[] {
    const keys = readJson<string[]>(this.local, OUTBOX_KEY, [])
    return Array.isArray(keys) ? keys.filter((key) => typeof key === "string") : []
  }

  private setOutbox(keys: string[]) {
    if (keys.length) this.local.set(OUTBOX_KEY, JSON.stringify([...new Set(keys)]))
    else this.local.remove(OUTBOX_KEY)
  }

  /** Send this key's local state (a draft, or its absence) after the debounce. */
  schedule(key: string, immediate = false): void {
    clearTimeout(this.timers.get(key))
    this.setOutbox([...this.outbox(), key])
    this.timers.set(
      key,
      setTimeout(() => {
        this.timers.delete(key)
        void this.push(key)
      }, immediate ? 0 : this.debounceMs),
    )
  }

  /** Listen for a draft under `key` written elsewhere while this tab holds it open. */
  onConflict(key: string, listener: (record: DraftRecord) => void): () => void {
    let set = this.conflictListeners.get(key)
    if (!set) this.conflictListeners.set(key, (set = new Set()))
    set.add(listener)
    return () => set!.delete(listener)
  }

  /** The person kept their own copy over one from elsewhere: that one no longer counts as news. */
  acknowledge(key: string, savedAt: string | null): void {
    this.known.set(key, savedAt)
  }

  /** The remote copy, `null` for none, `undefined` when the store could not be asked. */
  async fetch(key: string): Promise<DraftRecord | null | undefined> {
    try {
      const record = await this.remote.get(key)
      return record && record.meta && typeof record.meta.savedAt === "string" ? record : null
    } catch {
      return undefined
    }
  }

  /*
   * Bring the two copies of one key in step and report what is current.
   * Fresher wins. A local copy that was sent before and is gone remotely was
   * finished elsewhere (saved or discarded on another device), and goes too;
   * one not yet sent is sent.
   */
  async reconcile(
    key: string,
    maxAge: number,
    validate?: (value: unknown) => value is unknown,
  ): Promise<Reconciled | undefined> {
    const remote = await this.fetch(key)
    if (remote === undefined) return undefined
    const raw = readLocal(this.local, key)
    const local = raw && freshEnvelope(raw, maxAge, validate) ? raw : null
    const remoteEnvelope = remote ? envelopeOf(remote) : null
    const remoteFresh = remoteEnvelope && freshEnvelope(remoteEnvelope, maxAge, validate) ? remoteEnvelope : null
    this.known.set(key, remote ? remote.meta.savedAt : null)
    if (!remoteFresh) {
      // `pending: false` is set only once the remote store took it; a draft
      // from before a remote store was configured has no flag and is sent.
      if (local && local.pending === false) {
        removeLocal(this.local, key)
        return { envelope: null, fromRemote: true }
      }
      if (local) this.schedule(key, true)
      return { envelope: local, fromRemote: false }
    }
    if (!local || stampOf(remoteFresh.savedAt) > stampOf(local.savedAt)) {
      writeLocal(this.local, key, remoteFresh)
      return { envelope: remoteFresh, fromRemote: !local || !sameValue(local.value, remoteFresh.value) }
    }
    if (local.pending !== false && stampOf(local.savedAt) > stampOf(remoteFresh.savedAt)) this.schedule(key, true)
    return { envelope: local, fromRemote: false }
  }

  private async push(key: string): Promise<void> {
    const raw = readLocal(this.local, key)
    const envelope = raw ?? null
    try {
      if (envelope && this.conflictListeners.get(key)?.size) {
        const remote = await this.remote.get(key)
        const known = this.known.get(key)
        const changedElsewhere =
          remote && (known === undefined ? false : remote.meta.savedAt !== known) && !sameValue(remote.value, envelope.value)
        if (remote && changedElsewhere) {
          this.known.set(key, remote.meta.savedAt)
          if (stampOf(remote.meta.savedAt) > stampOf(envelope.savedAt)) {
            // Theirs is newer: offered, and ours is not sent over it until the person picks.
            this.dropFromOutbox(key)
            for (const listener of this.conflictListeners.get(key) ?? []) listener(remote)
            return
          }
        }
      }
      if (envelope) {
        await this.remote.set(key, envelope.value, metaOf(envelope))
        this.known.set(key, envelope.savedAt)
        const now = readLocal(this.local, key)
        if (now && now.savedAt === envelope.savedAt && now.pending) writeLocal(this.local, key, { ...now, pending: false })
      } else {
        await this.remote.delete(key)
        this.known.set(key, null)
      }
      this.dropFromOutbox(key)
      this.retryDelay = RETRY_MIN_MS
    } catch {
      this.scheduleRetry()
    }
  }

  private dropFromOutbox(key: string) {
    if (this.timers.has(key)) return
    this.setOutbox(this.outbox().filter((each) => each !== key))
  }

  private scheduleRetry(delay = this.retryDelay) {
    if (this.retryTimer !== undefined) return
    this.retryTimer = setTimeout(() => {
      this.retryTimer = undefined
      this.retryDelay = Math.min(this.retryDelay * 2, RETRY_MAX_MS)
      this.retryNow()
    }, delay)
  }

  retryNow(): void {
    clearTimeout(this.retryTimer)
    this.retryTimer = undefined
    for (const key of this.outbox()) if (!this.timers.has(key)) void this.push(key)
  }
}

const syncs = new WeakMap<DraftStorage, WeakMap<KitStorage, DraftSync>>()

/** The one sync for this pair of stores, made on first use. */
export function draftSync(remote: DraftStorage | undefined, local: KitStorage, debounceMs?: number): DraftSync | null {
  if (!remote) return null
  let byLocal = syncs.get(remote)
  if (!byLocal) syncs.set(remote, (byLocal = new WeakMap()))
  let sync = byLocal.get(local)
  if (!sync) byLocal.set(local, (sync = new DraftSync(remote, local, debounceMs)))
  else if (debounceMs !== undefined) sync.debounceMs = debounceMs
  return sync
}

/** The drafts on this device and in the remote store, fresher meta per key. */
export async function listDrafts(local: KitStorage, remote: DraftStorage | undefined, prefix = ""): Promise<{ key: string; meta: DraftMeta }[]> {
  const merged = new Map<string, DraftMeta>()
  for (const [key, meta] of Object.entries(indexOf(local))) {
    if (key.startsWith(prefix) && meta && typeof meta.savedAt === "string") merged.set(key, meta)
  }
  if (remote) {
    try {
      for (const { key, meta } of await remote.list(prefix || undefined)) {
        if (!key.startsWith(prefix) || !meta || typeof meta.savedAt !== "string") continue
        const here = merged.get(key)
        if (!here || stampOf(meta.savedAt) > stampOf(here.savedAt)) merged.set(key, meta)
      }
    } catch {
      // The remote list is a bonus over what this device knows; without it the list is local.
    }
  }
  return [...merged].map(([key, meta]) => ({ key, meta })).sort((a, b) => stampOf(b.meta.savedAt) - stampOf(a.meta.savedAt))
}

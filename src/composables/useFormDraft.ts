import { useKitStorage } from "./usePersisted"
import { useLpConfig, type KitStorage } from "./useLpConfig"
import {
  draftRevision,
  draftSync,
  freshEnvelope,
  isData,
  listDrafts,
  metaOf,
  normalizeDraftKey,
  onOtherTab,
  readLocal,
  removeLocal,
  writeLocal,
  ENVELOPE_VERSION,
  type DraftEnvelope,
  type DraftMeta,
  type DraftStorage,
  type DraftSync,
} from "./draftStorage"
import {
  computed,
  hasInjectionContext,
  isRef,
  nextTick,
  onMounted,
  onScopeDispose,
  ref,
  shallowRef,
  toValue,
  watch,
  type ComputedRef,
  type MaybeRefOrGetter,
  type Ref,
} from "vue"

/*
 * "The form I had filled in is still here."
 *
 * Long forms get abandoned mid-way by things that have nothing to do with the
 * person filling them in: a session that ages out, a reload, a tab closed by
 * accident, a laptop that sleeps. What was typed is held in component state,
 * so all of those end the same way: an empty form and a person who has to
 * remember what they had already read off the thing in their hand.
 *
 * Consumers were writing this by hand, field by field, and then writing the
 * session around it by hand too: which version of the record a draft was
 * begun from, whether to put it back or ask, how to undo a restore, when to
 * forget it. This owns all of that; what to keep is the caller's business,
 * keeping it is not.
 *
 * Two ways to use it. Given `value`, it is the bare mechanism: it reports a
 * draft and hands back the value, and showing it, asking and applying are the
 * caller's. Given `source` instead, it runs the whole session a dialog needs:
 * it knows the form's starting point and the version of the record the draft
 * was begun from, puts a draft back by itself when that record has not moved,
 * offers it when it has (or when it changed in another tab or on another
 * device), forgets it once the form is back where it started, and can undo a
 * restore. LpDraftNotice, and the `draft` prop of LpModal and LpDrawer, show
 * that session.
 *
 * Where drafts are kept: see draftStorage.ts. Local storage always, an app's
 * own store as well when `lpConfig({ drafts: { storage } })` or `storage`
 * names one.
 */

/**
 * A draft's storage key. Empty (`""`, `null`, `undefined`, `false`) turns
 * drafts off, so `() => open.value && \`draft:${id}\`` is the whole switch.
 */
export type FormDraftKey = string | number | null | false | undefined

interface StoreOptions {
  /**
   * How long a draft stays offerable, in milliseconds. Older ones are dropped
   * on read: a fortnight-old draft of a record that has been edited twice since
   * is not a rescue, it is a way to overwrite current facts with stale ones.
   * Defaults to a week. `0` keeps them indefinitely.
   */
  maxAgeMs?: number
  /**
   * The app's own store for drafts, over `lpConfig({ drafts: { storage } })`.
   * Changes still land locally at once and reach it after `debounceMs`.
   */
  storage?: DraftStorage
  /** Pause before the remote store is written, ms. Over the config's; default 800. */
  debounceMs?: number
  /** What this form is, in the app's words ("Ban for @ada"): kept in the draft's meta for a list of unfinished work. */
  label?: MaybeRefOrGetter<string | undefined>
  /**
   * The app's facts about this form, kept in the draft's meta as `data` (plain
   * JSON): where it lives, so a list of unfinished work can open it again.
   * `() => ({ route: "ban", params: { id } })`. Read on every write.
   */
  data?: MaybeRefOrGetter<Record<string, unknown> | undefined>
}

export interface UseFormDraftOptions<T> extends StoreOptions {
  /**
   * Where this draft lives. Include whatever identifies the subject: a draft
   * for device A must not surface while editing device B. Empty keeps nothing.
   */
  key: MaybeRefOrGetter<FormDraftKey>
  /** The form's current value. Watched deeply; every change rewrites the draft. */
  value: MaybeRefOrGetter<T>
  /**
   * Whether there is anything worth keeping. Return false while the form still
   * matches what was loaded, so an untouched form leaves nothing behind and no
   * later visit is offered its own starting state back as a "draft".
   */
  dirty?: MaybeRefOrGetter<boolean>
  /** Skip the write without tearing the composable out of the component. */
  disabled?: MaybeRefOrGetter<boolean>
  /**
   * Accept a stored value or reject it. The envelope's version follows the
   * kit, not this form: a draft written before the form changed shape needs
   * this to be turned away. A rejected draft reads as no draft.
   */
  validate?: (value: unknown) => value is T
  source?: never
}

export interface UseFormDraft<T> {
  /**
   * A draft was found for this key, and has not been restored or discarded.
   * Only a draft found on reading counts: the writes this composable makes as
   * the user types never raise it. While it is up, automatic writes are held
   * back, so the draft on offer cannot be overwritten by the form's own state
   * (an async load of the record, or typing past the banner) before the user
   * has answered. With a remote store it can also rise a moment after mount,
   * when a fresher draft arrives from there.
   */
  hasDraft: Ref<boolean>
  /** When the found draft was written, ISO-8601, or `null` when there is none. */
  savedAt: Ref<string | null>
  /**
   * The stored value, or `null`. Reading does not apply it: the caller decides
   * what to do with each field, because only it knows the form's shape.
   */
  read: () => T | null
  /**
   * Forget the draft, here and in the remote store. Call after applying it,
   * and after a successful save. With no argument it acts on the key as it is
   * now; a callback that may outlive the subject (an awaited save) passes the
   * key it started under, so it cannot delete the draft of whatever the form
   * moved on to.
   */
  discard: (key?: string) => void
  /** Write now, ignoring `dirty` and a pending draft. For "save and come back to this later". */
  save: () => void
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000

const encode = (value: unknown): string => JSON.stringify(value) ?? ""
function copy<T>(value: T): T {
  const text = encode(value)
  return (text ? JSON.parse(text) : value) as T
}

/** The remote store and the local one this component sees. */
function useStores(options: StoreOptions): { local: KitStorage; sync: DraftSync | null } {
  const local = useKitStorage()
  const config = hasInjectionContext() ? useLpConfig().value.drafts : undefined
  const remote = options.storage ?? config?.storage
  return { local, sync: draftSync(remote, local, options.debounceMs ?? config?.debounceMs) }
}

interface CoreOptions<T> extends StoreOptions {
  key: () => string
  validate?: (value: unknown) => value is T
  /** Only drafts a session wrote (they carry `base`). */
  session?: boolean
}

/*
 * Storage for one form: look, read, write, forget, with the remote copy kept
 * in step. Shared by the bare mechanism and the session.
 */
function useDraftCore<T>(options: CoreOptions<T>) {
  const { local, sync } = useStores(options)
  const hasDraft = ref(false)
  const savedAt = ref<string | null>(null)
  const maxAge = options.maxAgeMs ?? WEEK_MS

  const accepts = (envelope: DraftEnvelope | null | undefined): envelope is DraftEnvelope<T> =>
    !!envelope && freshEnvelope(envelope as DraftEnvelope<T>, maxAge, options.validate) && (!options.session || "base" in envelope)

  function envelope(): DraftEnvelope<T> | null {
    const found = readLocal<T>(local, options.key())
    return accepts(found) ? found : null
  }

  /** The current draft, clearing a damaged or stale one: nothing to rescue, and left alone it would be asked about forever. */
  function readEnvelope(): DraftEnvelope<T> | null {
    const key = options.key()
    const found = readLocal<T>(local, key)
    if (found === undefined) return null
    if (accepts(found)) return found
    discard()
    return null
  }

  /** Write the draft; its stamp, or `null` with no key. */
  function write(value: T, base?: string | null): string | null {
    const key = options.key()
    if (!key) return null
    const label = toValue(options.label)
    const data = toValue(options.data)
    const savedAt = new Date().toISOString()
    writeLocal(local, key, {
      version: ENVELOPE_VERSION,
      savedAt,
      value,
      ...(base !== undefined ? { base } : {}),
      ...(label ? { label } : {}),
      ...(isData(data) ? { data: copy(data) } : {}),
      ...(sync ? { pending: true } : {}),
    })
    sync?.schedule(key)
    return savedAt
  }

  function discard(key?: string) {
    const current = options.key()
    // Not a string when bound straight to an event: `@click="draft.discard"`.
    const target = typeof key === "string" ? normalizeDraftKey(key) : current
    if (target === current) {
      hasDraft.value = false
      savedAt.value = null
    }
    if (!target) return
    removeLocal(local, target)
    sync?.schedule(target, true)
  }

  /*
   * Look for a draft: locally at once, then in the remote store. `onRemote`
   * hears what the remote store changed, if anything, for the key still
   * current. A damaged local draft is left for `read` to clear: reporting it
   * here would mean writing to storage from what is meant to be a look.
   */
  function look(onRemote?: (found: DraftEnvelope<T> | null) => void) {
    const key = options.key()
    const found = envelope()
    hasDraft.value = !!found
    savedAt.value = found ? found.savedAt : null
    if (!sync || !key) return
    void sync.reconcile(key, maxAge, options.validate as (value: unknown) => value is unknown).then((settled) => {
      if (!settled || options.key() !== key || !settled.fromRemote) return
      const now = accepts(settled.envelope) ? settled.envelope : null
      onRemote ? onRemote(now) : ((hasDraft.value = !!now), (savedAt.value = now ? now.savedAt : null))
    })
  }

  return { local, sync, hasDraft, savedAt, envelope, readEnvelope, write, discard, look, accepts }
}

function useBareDraft<T>(options: UseFormDraftOptions<T>): UseFormDraft<T> {
  const core = useDraftCore<T>({ ...options, key: () => normalizeDraftKey(toValue(options.key)) })
  const { hasDraft, savedAt } = core

  // Look again when the subject changes.
  watch(() => normalizeDraftKey(toValue(options.key)), () => core.look(), { immediate: true })

  watch(
    () => [toValue(options.value), toValue(options.dirty), toValue(options.disabled)],
    ([value, dirty, disabled]) => {
      if (disabled || hasDraft.value) return
      // `dirty` unset means "every change is worth keeping"; the option exists
      // so a form that knows it is untouched leaves no trace.
      if (options.dirty !== undefined && !dirty) return
      core.write(value as T)
    },
    { deep: true },
  )

  onScopeDispose(() => {
    // The draft outlives the component on purpose (that is the whole point),
    // so there is nothing to clean up but the local flags.
    hasDraft.value = false
  })

  return {
    hasDraft,
    savedAt,
    read: () => core.readEnvelope()?.value ?? null,
    discard: core.discard,
    save: () => core.write(toValue(options.value)),
  }
}

/** Where a session stands: no draft in play, one put back into the form, or one waiting for an answer. */
export type DraftState = "none" | "restored" | "offered"

/** A form that is not a single ref: how to read it, and how to put a draft back into it. */
export interface DraftSource<T> {
  value: () => T
  apply: (value: T) => void
}

export interface FormDraftSessionOptions<T, K extends keyof T = never> extends StoreOptions {
  /** Where this draft lives, as for the bare form. Empty turns the session off. */
  key: MaybeRefOrGetter<FormDraftKey>
  /**
   * The form: a ref (an object is merged back field by field), or a
   * `{ value, apply }` pair for state that lives elsewhere.
   */
  source: Ref<T> | { value: () => T; apply: (value: Omit<T, K>) => void }
  /**
   * Fields never written to storage: a password, a token, a file. They are
   * left out of every draft, and left as they are when one is put back.
   */
  omit?: readonly K[]
  /**
   * The version of the record being edited (its `updated_at`, a revision
   * number): what `start()` uses when it is given none. A draft begun from
   * the same version is put back by itself; from another, it is offered.
   */
  version?: MaybeRefOrGetter<unknown>
  /**
   * Start by itself whenever the key becomes non-empty (after the render that
   * filled the form). Off, call `start()` once the form holds its starting
   * values, which is what a dialog that loads its record does.
   */
  auto?: boolean
  /** Stop writing without ending the session. */
  disabled?: MaybeRefOrGetter<boolean>
  /** Accept a stored form or reject it (a draft of an older form shape). */
  validate?: (value: unknown) => value is Omit<T, K>
  value?: never
}

export interface FormDraftSession<T> {
  /**
   * `none`: no draft in play. `restored`: one was put back into the form
   * (its version matched). `offered`: one is waiting for `restore()` or
   * `drop()`; new edits are not written over it meanwhile.
   */
  state: Ref<DraftState>
  /** When the restored or offered draft was written, ISO-8601. */
  savedAt: Ref<string | null>
  /** `state` is `offered`: the bare form's flag, for code written against it. */
  hasDraft: Ref<boolean>
  /**
   * Begin: the form holds its starting values now. Takes the snapshot `drop()`
   * returns to and that "back where it started" is measured against, and
   * looks for a draft a tick later (so fields that settle their own defaults
   * on mount do not overwrite what is put back). Call again on every opening.
   */
  start: (version?: unknown) => void
  /** Put the offered draft into the form. */
  restore: () => void
  /**
   * Say no to the draft. An offered one is forgotten and the form keeps what
   * it holds (written as the draft, if it was edited). A restored one is
   * forgotten and the form goes back to its snapshot from `start()`: the
   * empty starting value in a create dialog, the record as loaded in an edit.
   */
  drop: () => void
  /**
   * After a successful save: forget the draft and take the form as it is now
   * as the new starting point. Pass the record's new version if it has one.
   */
  clear: (version?: unknown) => void
  /** The offered or stored form, without applying it. */
  read: () => T | null
  /** Forget the draft, keeping the form and the session as they are. */
  discard: (key?: string) => void
  /** Write now, even an untouched form. */
  save: () => void
}

/** What LpDraftNotice needs from a session. Refs or plain values (a session kept inside `reactive`). */
export interface DraftNoticeModel {
  state: DraftState | Ref<DraftState>
  savedAt: string | null | Ref<string | null>
  restore: () => void
  drop: () => void
}

const isPlain = (value: unknown): value is Record<PropertyKey, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

function sourceOf<T>(
  source: Ref<T> | { value: () => T; apply: (value: never) => void },
  omit: readonly PropertyKey[],
): DraftSource<unknown> {
  const strip = (value: unknown) => {
    if (!omit.length || !isPlain(value)) return value
    const out = { ...value }
    for (const name of omit) delete out[name]
    return out
  }
  if (isRef(source)) {
    return {
      value: () => strip(source.value),
      apply: (value) => {
        source.value = (isPlain(source.value) && isPlain(value) ? { ...source.value, ...(strip(value) as object) } : value) as T
      },
    }
  }
  return { value: () => strip(source.value()), apply: (value) => (source.apply as (value: unknown) => void)(strip(value)) }
}

function useDraftSession<T>(options: FormDraftSessionOptions<T, keyof T>): FormDraftSession<unknown> {
  const source = sourceOf(options.source, options.omit ?? [])
  const name = () => normalizeDraftKey(toValue(options.key))
  const started = ref(false)
  const startKey = ref("")
  const activeKey = () => (started.value && name() === startKey.value ? startKey.value : "")
  const core = useDraftCore<unknown>({
    ...options,
    key: activeKey,
    session: true,
    validate: options.validate as ((value: unknown) => value is unknown) | undefined,
  })

  const state = ref<DraftState>("none")
  const savedAt = ref<string | null>(null)
  const hasDraft = ref(false)
  let checked = false
  let base: string | null = null
  let pristine = ""
  let snapshot: unknown = null
  let offered: DraftEnvelope | null = null
  let lastWritten: string | null = null
  let restoredValue: string | null = null
  let stopConflicts: (() => void) | undefined

  function set(next: DraftState, envelope: DraftEnvelope | null) {
    state.value = next
    offered = next === "offered" ? envelope : null
    hasDraft.value = next === "offered"
    savedAt.value = next === "none" ? null : (envelope?.savedAt ?? null)
  }

  function apply(envelope: DraftEnvelope) {
    source.apply(copy(envelope.value))
    restoredValue = encode(source.value())
    set("restored", envelope)
  }

  /*
   * A draft turned up: on opening (locally, or a moment later from the remote
   * store), or written elsewhere while the form is open. Put back by itself
   * only on opening, into an untouched form, from the same version; anything
   * else is offered, never applied over what the person has in front of them.
   */
  function settle(envelope: DraftEnvelope | null, elsewhere: boolean) {
    if (!envelope) {
      if (state.value === "offered") set("none", null)
      return
    }
    const current = encode(source.value())
    const value = encode(envelope.value)
    if (value === current) return
    if (value === pristine && !elsewhere) {
      core.discard(startKey.value)
      return
    }
    // Untouched: as it started, or as a draft put back by itself left it (a
    // fresher copy from the remote store then simply replaces that one).
    const untouched = state.value === "none" ? current === pristine : state.value === "restored" && current === restoredValue
    if (!elsewhere && untouched && (envelope.base ?? null) === base) apply(envelope)
    else set("offered", envelope)
  }

  function start(version: unknown = toValue(options.version)) {
    const current = name()
    checked = false
    set("none", null)
    base = version === undefined ? null : encode(version)
    snapshot = copy(source.value())
    pristine = encode(snapshot)
    startKey.value = current
    started.value = !!current
    stopConflicts?.()
    stopConflicts = undefined
    if (!current) return
    const offTab = onOtherTab((key) => {
      if (key !== startKey.value || !checked) return
      const envelope = core.envelope()
      if (envelope && envelope.savedAt !== lastWritten) settle(envelope, true)
    })
    const offRemote = core.sync?.onConflict(current, (record) => {
      if (startKey.value === current && checked) settle({ version: ENVELOPE_VERSION, savedAt: record.meta.savedAt, value: record.value, base: record.meta.base }, true)
    })
    stopConflicts = () => {
      offTab()
      offRemote?.()
    }
    void nextTick(() => {
      if (startKey.value !== current) return
      checked = true
      settle(core.readEnvelope(), false)
      core.look((envelope) => {
        if (startKey.value === current) settle(envelope, false)
      })
    })
  }

  if (options.auto) watch(name, (now) => now && start(), { immediate: true, flush: "post" })

  watch(
    () => (started.value ? encode(source.value()) : null),
    (now) => {
      if (!checked || now === null || state.value === "offered") return
      if (now === pristine) {
        // Back where it started: nothing is left to rescue.
        core.discard(startKey.value)
        set("none", null)
        return
      }
      if (!toValue(options.disabled)) lastWritten = core.write(source.value(), base)
    },
  )

  onScopeDispose(() => stopConflicts?.())

  return {
    state,
    savedAt,
    hasDraft,
    start,
    restore: () => {
      const envelope = offered ?? core.readEnvelope()
      if (envelope) apply(envelope)
    },
    drop: () => {
      const was = state.value
      set("none", null)
      if (was === "restored") {
        core.discard(startKey.value)
        source.apply(copy(snapshot))
        return
      }
      // The person keeps what the form holds: that is the draft now.
      if (encode(source.value()) === pristine) core.discard(startKey.value)
      else lastWritten = core.write(source.value(), base)
    },
    clear: (version?: unknown) => {
      core.discard(startKey.value)
      set("none", null)
      if (version !== undefined) base = encode(version)
      snapshot = copy(source.value())
      pristine = encode(snapshot)
    },
    read: () => (offered ?? core.readEnvelope())?.value ?? null,
    discard: (key?: string) => {
      const target = typeof key === "string" ? key : startKey.value
      core.discard(target)
      if (normalizeDraftKey(target) === startKey.value) set("none", null)
    },
    save: () => {
      lastWritten = core.write(source.value(), base)
    },
  }
}

/**
 * Keeps an unsaved form in storage, so losing the page does not lose what was
 * typed into it.
 *
 * The session (a dialog that edits a record):
 * ```ts
 * const draft = useFormDraft({
 *   key: () => open.value && `draft:ban:${userId.value}`,
 *   source: form,                       // a ref; or { value, apply }
 *   omit: ["password"],                 // never written
 *   label: () => `Ban for ${name.value}`,
 * })
 * function onOpen(record) { form.value = toForm(record); draft.start(record.updated_at) }
 * async function save() { await api.save(form.value); draft.clear() }
 * ```
 * ```vue
 * <LpModal v-model:open="open" :draft="draft">…</LpModal>
 * ```
 *
 * The bare mechanism, for a caller that shows and applies a draft itself:
 * ```ts
 * const draft = useFormDraft({
 *   key: () => `lp.draft.device-power:${deviceId.value}`,
 *   value: () => interfaces.value,
 *   dirty: () => hasUnsavedChanges.value,
 * })
 * ```
 *
 * `hasDraft` answers for the key as it is now, so a form that switches subject
 * re-reads rather than carrying the previous subject's answer.
 *
 * Call `discard()` (bare) or `clear()` (session) once the record is saved. A
 * draft that outlives the save it describes is offered back on the next visit
 * as though it were newer than the record, which is how a form helpfully
 * undoes somebody's work.
 */
export function useFormDraft<T, K extends keyof T = never>(options: FormDraftSessionOptions<T, K>): FormDraftSession<Omit<T, K>>
export function useFormDraft<T>(options: UseFormDraftOptions<T>): UseFormDraft<T>
export function useFormDraft<T>(
  options: UseFormDraftOptions<T> | FormDraftSessionOptions<T, keyof T>,
): UseFormDraft<T> | FormDraftSession<unknown> {
  return "source" in options && options.source !== undefined
    ? useDraftSession(options as FormDraftSessionOptions<T, keyof T>)
    : useBareDraft(options as UseFormDraftOptions<T>)
}

export interface DraftPeekOptions {
  storage?: DraftStorage
  /** As `useFormDraft`'s: older drafts do not count. Default a week. */
  maxAgeMs?: number
}

export interface DraftPeek {
  /** A draft is waiting under the key: here, or in the remote store. */
  exists: ComputedRef<boolean>
  savedAt: ComputedRef<string | null>
  /** Its meta (time, base version, label, data), the fresher copy's. */
  meta: ComputedRef<DraftMeta | null>
}

/**
 * Whether a form has a draft waiting, without mounting the form: a dot on the
 * "Edit" button, a "Continue" in a list. Reactive: it follows the key, writes
 * in this tab and in others, and asks the remote store once per key.
 */
export function useDraftPeek(key: MaybeRefOrGetter<FormDraftKey>, options: DraftPeekOptions = {}): DraftPeek {
  const { local, sync } = useStores(options)
  const maxAge = options.maxAgeMs ?? WEEK_MS
  const name = () => normalizeDraftKey(toValue(key))
  onScopeDispose(onOtherTab(() => undefined))
  const remote = shallowRef<{ key: string; meta: DraftMeta } | null>(null)
  watch(
    name,
    async (now) => {
      remote.value = null
      if (!now || !sync) return
      const record = await sync.fetch(now)
      if (record && name() === now && freshEnvelope({ version: ENVELOPE_VERSION, savedAt: record.meta.savedAt, value: record.value }, maxAge)) {
        remote.value = { key: now, meta: record.meta }
      }
    },
    { immediate: true },
  )
  const meta = computed<DraftMeta | null>(() => {
    void draftRevision.value
    const now = name()
    if (!now) return null
    const found = readLocal(local, now)
    const here = found && freshEnvelope(found, maxAge) ? metaOf(found) : null
    const there = remote.value?.key === now ? remote.value.meta : null
    if (!here || !there) return here ?? there
    return Date.parse(there.savedAt) > Date.parse(here.savedAt) ? there : here
  })
  return { exists: computed(() => !!meta.value), savedAt: computed(() => meta.value?.savedAt ?? null), meta }
}

/**
 * The same answer once, as a promise: for a guard, a menu built on demand.
 * Inside a component it sees the configured stores; outside, pass `storage`.
 */
export async function hasFormDraft(key: FormDraftKey, options: DraftPeekOptions = {}): Promise<boolean> {
  const { local, sync } = useStores(options)
  const maxAge = options.maxAgeMs ?? WEEK_MS
  const name = normalizeDraftKey(key)
  if (!name) return false
  const found = readLocal(local, name)
  if (found && freshEnvelope(found, maxAge)) return true
  const record = sync ? await sync.fetch(name) : null
  return !!record && freshEnvelope({ version: ENVELOPE_VERSION, savedAt: record.meta.savedAt, value: record.value }, maxAge)
}

/**
 * Every unfinished form (or those whose key starts with `prefix`), newest
 * first, with each draft's meta: the list behind an "Unfinished" page. Drafts
 * on this device and in the remote store are merged, the fresher meta per key.
 */
export function listFormDrafts(prefix = "", options: Pick<DraftPeekOptions, "storage"> = {}): Promise<{ key: string; meta: DraftMeta }[]> {
  const { local, sync } = useStores(options)
  return listDrafts(local, sync?.remote, prefix)
}

/**
 * Forget a draft without its form: "Discard" on a row of an "Unfinished"
 * list. Gone from this device at once, from the remote store a moment later
 * (retried like any write), and a peek on the key sees it go.
 * Inside a component it sees the configured stores; outside, pass `storage`.
 */
export function discardFormDraft(key: FormDraftKey, options: Pick<DraftPeekOptions, "storage"> = {}): void {
  const name = normalizeDraftKey(key)
  if (!name) return
  const { local, sync } = useStores(options)
  removeLocal(local, name)
  sync?.schedule(name, true)
}



export function useFieldDraft(options: {
  key: MaybeRefOrGetter<string | undefined>
  value: () => string | null | undefined
  restore: (text: string) => void
}) {
  const key = () => toValue(options.key)
  const draft = useFormDraft<string>({
    key: () => key() ?? "",
    value: () => options.value() ?? "",
    dirty: () => !!key() && !!options.value(),
    disabled: () => !key(),
    validate: (value): value is string => typeof value === "string",
  })
  let restored = false
  onMounted(() => {
    restored = true
    if (!key()) return
    const text = options.value() ? null : draft.read()
    // The field holds its text now (the draft or its own), so what is typed from here on is the draft:
    // left set, `hasDraft` would keep every later keystroke out of storage.
    draft.hasDraft.value = false
    if (text) options.restore(text)
  })
  // Emptied after it was typed in (sent, cleared): nothing is left to come back.
  watch(options.value, (now, before) => {
    if (restored && key() && !now && before) draft.discard()
  })
  return draft
}

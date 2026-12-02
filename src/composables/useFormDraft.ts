import { useKitStorage } from "./usePersisted"
import {
  onMounted,
  onScopeDispose,
  ref,
  toValue,
  watch,
  type MaybeRefOrGetter,
  type Ref,
} from "vue"

/*
 * "The form I had filled in is still here."
 *
 * Long forms get abandoned mid-way by things that have nothing to do with the
 * person filling them in: a session that ages out, a reload, a tab closed by
 * accident, a laptop that sleeps. What was typed is held in component state,
 * so all of those end the same way — an empty form and a person who has to
 * remember what they had already read off the thing in their hand.
 *
 * The panel's own inventory forms are the case that prompted this: an operator
 * standing at a shelf, copying figures off a label, is exactly the person who
 * cannot retype them from memory.
 *
 * Consumers were writing this by hand, field by field: one object literal to
 * save thirty values and thirty typed branches to read them back, which has to
 * be kept in step with the form forever and silently stops covering whatever
 * field was added last. This owns the mechanism instead — what to keep is the
 * caller's business, keeping it is not.
 *
 * What this deliberately does NOT do: decide that a draft is worth restoring.
 * It reports one and hands back the value; showing it, and asking, is the
 * caller's, because only the caller knows whether the record moved underneath
 * it in the meantime.
 */

/** Bumped when the envelope changes shape. A draft written by an older kit is
 *  dropped rather than half-read: a partially-applied draft is worse than none,
 *  because it looks like something a person typed. */
const ENVELOPE_VERSION = 1

interface DraftEnvelope<T> {
  version: number
  savedAt: string
  value: T
}

export interface UseFormDraftOptions<T> {
  /**
   * Where this draft lives. Include whatever identifies the subject — a draft
   * for device A must not surface while editing device B.
   */
  key: MaybeRefOrGetter<string>
  /** The form's current value. Watched deeply; every change rewrites the draft. */
  value: MaybeRefOrGetter<T>
  /**
   * Whether there is anything worth keeping. Return false while the form still
   * matches what was loaded, so an untouched form leaves nothing behind and no
   * later visit is offered its own starting state back as a "draft".
   */
  dirty?: MaybeRefOrGetter<boolean>
  /**
   * How long a draft stays offerable, in milliseconds. Older ones are dropped
   * on read: a fortnight-old draft of a record that has been edited twice since
   * is not a rescue, it is a way to overwrite current facts with stale ones.
   * Defaults to a week. `0` keeps them indefinitely.
   */
  maxAgeMs?: number
  /** Skip the write without tearing the composable out of the component. */
  disabled?: MaybeRefOrGetter<boolean>
  /**
   * Accept a stored value or reject it. The envelope's version follows the
   * kit, not this form: a draft written before the form changed shape needs
   * this to be turned away. A rejected draft reads as no draft.
   */
  validate?: (value: unknown) => value is T
}

export interface UseFormDraft<T> {
  /**
   * A draft was found for this key, and has not been restored or discarded.
   * Only a draft found on reading counts: the writes this composable makes as
   * the user types never raise it. While it is up, automatic writes are held
   * back, so the draft on offer cannot be overwritten by the form's own state
   * (an async load of the record, or typing past the banner) before the user
   * has answered.
   */
  hasDraft: Ref<boolean>
  /** When the found draft was written, ISO-8601, or `null` when there is none. */
  savedAt: Ref<string | null>
  /**
   * The stored value, or `null`. Reading does not apply it — the caller decides
   * what to do with each field, because only it knows the form's shape.
   */
  read: () => T | null
  /**
   * Forget the draft. Call after applying it, and after a successful save.
   * With no argument it acts on the key as it is now; a callback that may
   * outlive the subject (an awaited save) passes the key it started under, so
   * it cannot delete the draft of whatever the form moved on to.
   */
  discard: (key?: string) => void
  /** Write now, ignoring `dirty` and a pending draft. For "save and come back to this later". */
  save: () => void
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000

/**
 * Keeps an unsaved form in browser storage, so losing the page does not lose
 * what was typed into it.
 *
 * ```ts
 * const draft = useFormDraft({
 *   key: () => `lp.draft.device-power:${deviceId.value}`,
 *   value: () => interfaces.value,
 *   dirty: () => hasUnsavedChanges.value,
 * })
 * ```
 * ```vue
 * <LpAlert v-if="draft.hasDraft.value" variant="info">
 *   {{ t("draft.found", { when: draft.savedAt.value }) }}
 *   <LpButton @click="applyDraft">Restore</LpButton>
 *   <LpButton variant="ghost" @click="draft.discard()">Discard</LpButton>
 * </LpAlert>
 * ```
 *
 * `hasDraft` answers for the key as it is now, so a form that switches subject
 * re-reads rather than carrying the previous subject's answer.
 *
 * Call `discard()` once the record is saved. A draft that outlives the save it
 * describes is offered back on the next visit as though it were newer than the
 * record, which is how a form helpfully undoes somebody's work.
 */
export function useFormDraft<T>(options: UseFormDraftOptions<T>): UseFormDraft<T> {
  // The kit's store (the app's, or the browser's made safe): it already
  // swallows private windows, quotas and SSR, so the reads below cannot throw.
  const store = useKitStorage()
  const hasDraft = ref(false)
  const savedAt = ref<string | null>(null)
  const maxAge = options.maxAgeMs ?? WEEK_MS

  function normalizeKey(key: unknown): string {
    return String(key || "").trim()
  }

  function currentKey(): string {
    return normalizeKey(toValue(options.key))
  }

  // An envelope still worth offering, or null. No side effects: the key watcher
  // only looks, and `read` decides what to clear.
  //
  // Only this composable writes these, so a missing value or an unreadable
  // stamp is damage rather than a draft of unknown age: offering it would make
  // it immortal, since its age could never pass `maxAge`. A stamp from the
  // future is measured the same way as one from the past, so a clock corrected
  // by minutes keeps the draft and a stamp years ahead cannot outlive `maxAge`.
  function fresh(parsed: DraftEnvelope<T> | null): boolean {
    if (!parsed || parsed.version !== ENVELOPE_VERSION || !("value" in Object(parsed))) return false
    const stamp = typeof parsed.savedAt === "string" ? Date.parse(parsed.savedAt) : Number.NaN
    if (Number.isNaN(stamp)) return false
    if (options.validate && !options.validate(parsed.value)) return false
    return maxAge <= 0 || Math.abs(Date.now() - stamp) <= maxAge
  }

  function read(): T | null {
    const key = currentKey()
    if (!key) return null
    const raw = store.get(key)
    if (!raw) return null
    try {
      const parsed = JSON.parse(raw) as DraftEnvelope<T>
      if (!fresh(parsed)) {
        discard()
        return null
      }
      return parsed.value
    } catch {
      // Corrupt or hand-edited. Nothing to rescue, and leaving it means asking
      // about it on every visit forever.
      discard()
      return null
    }
  }

  function write(value: T) {
    const key = currentKey()
    if (!key) return
    // A quota or storage turned off between the read and now leaves the form
    // unharmed; it simply has no safety net.
    store.set(
      key,
      JSON.stringify({
        version: ENVELOPE_VERSION,
        savedAt: new Date().toISOString(),
        value,
      } satisfies DraftEnvelope<T>),
    )
  }

  function discard(key?: string) {
    const current = currentKey()
    // Not a string when bound straight to an event: `@click="draft.discard"`.
    const target = typeof key === "string" ? normalizeKey(key) : current
    if (target === current) {
      hasDraft.value = false
      savedAt.value = null
    }
    if (target) store.remove(target)
  }

  function save() {
    write(toValue(options.value))
  }

  // Look for an existing draft, and look again when the subject changes.
  watch(
    () => currentKey(),
    () => {
      hasDraft.value = false
      savedAt.value = null
      const key = currentKey()
      if (!key) return
      const raw = store.get(key)
      if (!raw) return
      try {
        const parsed = JSON.parse(raw) as DraftEnvelope<T>
        if (!fresh(parsed)) return
        hasDraft.value = true
        savedAt.value = parsed.savedAt
      } catch {
        // Left for `read` to clear: reporting it here would mean writing to
        // storage from what is meant to be a look.
      }
    },
    { immediate: true },
  )

  watch(
    () => [toValue(options.value), toValue(options.dirty), toValue(options.disabled)],
    ([value, dirty, disabled]) => {
      if (disabled || hasDraft.value) return
      // `dirty` unset means "every change is worth keeping"; the option exists
      // so a form that knows it is untouched leaves no trace.
      if (options.dirty !== undefined && !dirty) return
      write(value as T)
    },
    { deep: true },
  )

  onScopeDispose(() => {
    // The draft outlives the component on purpose — that is the whole point —
    // so there is nothing to clean up but the local flags.
    hasDraft.value = false
  })

  return { hasDraft, savedAt, read, discard, save }
}

/*
 * One field's text, kept across a reload: LpInput's and LpTextarea's
 * `draftKey`. What was typed is written as it changes and handed back when the
 * field mounts empty; once the field is empty again (sent, cleared) the draft
 * goes with it.
 */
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

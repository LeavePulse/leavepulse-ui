import { paced } from "../composables/motionLevel"
import { markRaw, ref, shallowReactive, type Component, type Ref } from "vue"
import { durationToken } from "../composables/easing"

/*
 * Open a modal, a drawer or any overlay component from code and await what it
 * answers, the way `confirm()` works for a yes/no:
 *
 *   const editor = useOverlay().create(EditServerModal)
 *   const saved = await editor.open({ serverId })      // what the modal emitted as `close`
 *
 * The component is the app's own (usually an LpModal or LpDrawer inside). It
 * gets an `open` prop and should emit `update:open` when it closes itself
 * (LpModal's v-model:open does), and may emit `close` with a value to resolve
 * the promise with; closing without one resolves `undefined`. Everything goes
 * through the overlay's own history and stacking as if it sat in a template.
 *
 * One <LpOverlayHost /> near the app root renders them (LpApp mounts one).
 */
export interface OverlayEntry {
  id: number
  component: Component
  props: Record<string, unknown>
  open: Ref<boolean>
  destroyOnClose: boolean
  settle: (value: unknown) => void
}

export interface OverlayInstance<P extends Record<string, unknown>, R = unknown> {
  /** Open it (props merged over the ones given to `create`); resolves when it closes. */
  open: (props?: Partial<P>) => Promise<R | undefined>
  /** Close it, resolving the pending `open()` with `value`. */
  close: (value?: R) => void
  /** Change its props while it is open. */
  patch: (props: Partial<P>) => void
  readonly isOpen: Readonly<Ref<boolean>>
}

export interface OverlayOptions<P> {
  props?: Partial<P>
  /** Unmount once closed (default) instead of keeping its state for the next open. */
  destroyOnClose?: boolean
}

/*
 * Pinned to a global symbol, as the toast queue is: a barrel import and a deep
 * import can resolve to two copies of this module, and LpOverlayHost would not
 * see overlays opened through the other one.
 */
const STATE_KEY = Symbol.for("@leavepulse/ui:overlay-stack")
type GlobalWithStack = typeof globalThis & { [STATE_KEY]?: { stack: OverlayEntry[]; nextId: number } }
const state = ((globalThis as GlobalWithStack)[STATE_KEY] ??= { stack: shallowReactive<OverlayEntry[]>([]), nextId: 0 })
/** The overlays opened from code, in stacking order. */
export const overlayStack = state.stack

function remove(entry: OverlayEntry) {
  const i = overlayStack.indexOf(entry)
  if (i >= 0) overlayStack.splice(i, 1)
}

function create<P extends Record<string, unknown> = Record<string, unknown>, R = unknown>(
  component: Component,
  options: OverlayOptions<P> = {},
): OverlayInstance<P, R> {
  const base = { ...(options.props ?? {}) } as Record<string, unknown>
  const destroyOnClose = options.destroyOnClose !== false
  const isOpen = ref(false)
  let entry: OverlayEntry | null = null
  let pending: ((value: R | undefined) => void) | null = null
  let removal: ReturnType<typeof setTimeout> | undefined

  const finish = (value: unknown) => {
    const resolve = pending
    pending = null
    resolve?.(value as R | undefined)
  }

  function close(value?: R) {
    if (!entry || !isOpen.value) return
    isOpen.value = false
    finish(value)
    const closing = entry
    // Unmount after the leave animation, so it closes as it would in a template.
    // The longest the kit has is a drawer's (vaul's half second), whatever the
    // motion tokens say; a reopen cancels the pending removal.
    clearTimeout(removal)
    if (destroyOnClose)
      removal = setTimeout(() => {
        if (!isOpen.value) {
          remove(closing)
          if (entry === closing) entry = null
        }
      }, Math.max(durationToken("duration-slow", 320), paced(500)) + 150)
  }

  function open(props: Partial<P> = {}) {
    clearTimeout(removal)
    if (pending) finish(undefined)
    if (!entry) {
      entry = { id: ++state.nextId, component: markRaw(component), props: shallowReactive({ ...base }), open: isOpen, destroyOnClose, settle: (v) => close(v as R) }
      overlayStack.push(entry)
    }
    Object.assign(entry.props, props)
    isOpen.value = true
    return new Promise<R | undefined>((resolve) => (pending = resolve))
  }

  function patch(props: Partial<P>) {
    if (entry) Object.assign(entry.props, props)
    else Object.assign(base, props)
  }

  return { open, close, patch, isOpen }
}

/** Close every overlay opened from code. */
function closeAll() {
  for (const entry of [...overlayStack]) entry.settle(undefined)
}

/** Programmatic overlays: `create(Component)` → `open(props)` → the answer. */
export function useOverlay() {
  return { create, closeAll }
}

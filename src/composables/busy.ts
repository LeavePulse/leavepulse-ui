import { h, render, type AppContext, type Directive } from "vue"
import LpLoader from "../components/LpLoader.vue"
import { isHTMLElement, nodeWindow } from "./realm"

/*
 * A region that is busy keeps its content and its size: a server card while it
 * restarts, a form while it saves. `v-busy` dims it, puts a spinner over it and
 * makes it inert (no clicks, no focus, `aria-busy` for a screen reader) until
 * the value goes false. A skeleton is for content not there yet; this is for
 * content that is there and must not be touched for a moment.
 *
 *   <div v-busy="restarting">…the card…</div>
 *   <form v-busy="{ busy: saving, label: 'Saving' }">…</form>
 *
 * The overlay comes in after a short wait, so a quick action does not flash
 * it; the region is inert at once.
 */
export type BusyValue = boolean | { busy: boolean; label?: string }

interface BusyState {
  overlay: HTMLElement | null
  timer: ReturnType<typeof setTimeout> | undefined
  madeRelative: boolean
  /** Where focus was inside the region: inert drops it to the body, and it goes back after. */
  focused: HTMLElement | null
  /** A screen reader's line for the label: the overlay is hidden and the region inert. */
  status: HTMLElement | null
}

const states = new WeakMap<HTMLElement, BusyState>()
const read = (value: BusyValue) => (typeof value === "boolean" ? { busy: value, label: undefined } : value)

function say(el: HTMLElement, state: BusyState, label: string | undefined) {
  if (!label) return
  if (!state.status) {
    const status = el.ownerDocument.createElement("span")
    status.setAttribute("role", "status")
    status.className = "sr-only"
    el.ownerDocument.body.append(status)
    state.status = status
  }
  state.status.textContent = label
}

function on(el: HTMLElement, label: string | undefined, context: AppContext | null) {
  const state = states.get(el) ?? { overlay: null, timer: undefined, madeRelative: false, focused: null, status: null }
  states.set(el, state)
  el.setAttribute("aria-busy", "true")
  const active = el.ownerDocument.activeElement
  if (isHTMLElement(active) && el.contains(active)) state.focused = active
  el.inert = true
  say(el, state, label)
  if (state.overlay || state.timer) return
  state.timer = setTimeout(() => {
    state.timer = undefined
    const doc = el.ownerDocument
    if (nodeWindow(el).getComputedStyle(el).position === "static") {
      el.style.position = "relative"
      state.madeRelative = true
    }
    const overlay = doc.createElement("div")
    overlay.dataset.lpBusy = ""
    overlay.setAttribute("aria-hidden", "true")
    overlay.className =
      "absolute inset-0 z-10 grid place-items-center rounded-[inherit] bg-surface/55 backdrop-blur-[1px] animate-[fade-in_var(--duration-medium)_var(--ease-emphasized)] motion-reduce:animate-none"
    // In the app's context, so the spinner follows its look and labels.
    const vnode = h(LpLoader, { delay: 0, label })
    vnode.appContext = context
    render(vnode, overlay)
    el.append(overlay)
    state.overlay = overlay
  }, 120)
}

function off(el: HTMLElement) {
  const state = states.get(el)
  el.removeAttribute("aria-busy")
  el.inert = false
  if (!state) return
  const doc = el.ownerDocument
  if (state.focused?.isConnected && (!doc.activeElement || doc.activeElement === doc.body)) state.focused.focus({ preventScroll: true })
  state.focused = null
  state.status?.remove()
  state.status = null
  clearTimeout(state.timer)
  state.timer = undefined
  if (state.overlay) {
    render(null, state.overlay)
    state.overlay.remove()
    state.overlay = null
  }
  if (state.madeRelative) {
    el.style.position = ""
    state.madeRelative = false
  }
}

export const vBusy: Directive<HTMLElement, BusyValue> = {
  mounted(el, { value, instance }) {
    const v = read(value)
    if (v.busy) on(el, v.label, instance?.$.appContext ?? null)
  },
  updated(el, { value, oldValue, instance }) {
    const v = read(value)
    const was = oldValue == null ? false : read(oldValue).busy
    if (v.busy && !was) on(el, v.label, instance?.$.appContext ?? null)
    else if (v.busy && was) {
      const state = states.get(el)
      if (state) say(el, state, v.label)
    }
    else if (!v.busy && was) off(el)
  },
  beforeUnmount(el) {
    off(el)
  },
}

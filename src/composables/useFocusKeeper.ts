import { onBeforeUnmount, onMounted, toValue, watch, type MaybeRefOrGetter } from "vue"
import { nodeWindow } from "./realm"
import { focusableIn } from "./spatialNav"

/*
 * Focus that would fall to <body> stays in the component.
 *
 * A control that goes away while it has focus (a row's Remove, a Cancel that
 * turns into Retry, Next that disables on the last slide, a toast's action)
 * leaves the keyboard user on <body>: the next Tab starts from the top of the
 * page. One rule for every such component: when the focused element inside
 * `root` is removed, disabled or hidden, focus goes to the control now at its
 * place (the same position among the focusable ones, or the last), else to
 * `fallback`, else to the first focusable element after the component.
 *
 * Focus the user moved away on purpose is left alone: only a loss to <body>
 * whose element is gone or unusable is caught.
 */
export interface FocusKeeperOptions {
  /** Where focus goes when nothing in the component can take it. */
  fallback?: () => HTMLElement | null | undefined
}

/** The first focusable element after `el` in the page, for when `el` itself is going away. */
export function focusAfter(el: Element, skipInside: Element = el): HTMLElement | null {
  const doc = el.ownerDocument
  const all = focusableIn(doc.body).filter((e) => e.tabIndex >= 0 && !skipInside.contains(e))
  const after = all.find((e) => el.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING)
  return after ?? all[all.length - 1] ?? null
}

function usable(el: HTMLElement) {
  if (!el.isConnected || el.matches(":disabled") || el.closest("[inert],[aria-hidden='true']")) return false
  const rect = el.getBoundingClientRect()
  return rect.width > 0 || rect.height > 0
}

export function useFocusKeeper(root: MaybeRefOrGetter<HTMLElement | null | undefined>, options: FocusKeeperOptions = {}) {
  let last: HTMLElement | null = null
  let lastIndex = 0
  let observer: MutationObserver | null = null
  let queued = false

  function remember(event: FocusEvent) {
    const host = toValue(root)
    const target = event.target as HTMLElement
    if (!host || !host.contains(target)) return
    last = target
    const list = focusableIn(host)
    lastIndex = Math.max(0, list.indexOf(target))
  }

  function check() {
    queued = false
    const host = toValue(root)
    if (!host || !last) return
    const doc = host.ownerDocument
    const active = doc.activeElement as HTMLElement | null
    const lost = !active || active === doc.body || (active === last && !usable(last))
    if (!lost || usable(last)) return
    const list = focusableIn(host).filter((e) => e.tabIndex >= 0)
    const target = list[Math.min(lastIndex, list.length - 1)] ?? options.fallback?.() ?? focusAfter(host)
    last = null
    target?.focus({ preventScroll: false })
  }

  function queue() {
    if (queued || !last) return
    queued = true
    // After the frame: a leave transition removes the element at its end, and a re-render may put a new control in its place first.
    setTimeout(check, 0)
  }

  function attach(host: HTMLElement | null | undefined, previous?: HTMLElement | null) {
    previous?.removeEventListener("focusin", remember)
    previous?.removeEventListener("focusout", queue)
    observer?.disconnect()
    if (!host) return
    host.addEventListener("focusin", remember)
    host.addEventListener("focusout", queue)
    const Observer = nodeWindow(host).MutationObserver
    observer = new Observer(queue)
    observer.observe(host, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled", "hidden", "inert", "aria-hidden", "style", "class"] })
  }

  onMounted(() => {
    watch(() => toValue(root), (host, previous) => attach(host, previous), { immediate: true })
  })
  onBeforeUnmount(() => attach(null, toValue(root)))
}

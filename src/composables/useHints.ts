import { shallowReactive, type Directive } from "vue"
import { setHintUseReporter } from "./hintSignals"

/*
 * Which parts of the interface the user can see right now, and which ones they
 * actually use — the ground truth a tour, a "new" badge or a nudge needs.
 *
 * The element carries its own id (`v-hint="'branches.remind'"`), so a tour is
 * built from what is on screen, in whatever order the app wants: a button the
 * user has no right to is not rendered, therefore not hinted, and nobody keeps
 * a second list of steps that drifts away from the page.
 *
 * Three signals, all per id:
 *   mounted — the element is in the DOM (reactive, for "is it here at all");
 *   seen    — it stayed at least half on screen for SEEN_MS, once per mount,
 *             so scrolling past a row of buttons does not count as seeing them;
 *   used    — the user clicked it. Non-click use (a shortcut, a saved view) is
 *             reported with `hints.use(id)`.
 *
 * The kit decides nothing beyond that. Whether to badge, explain or nudge is
 * the app's call, made from these events.
 */

export type HintEvent = "seen" | "used" | "hover"
type Listener = (id: string, el: HTMLElement) => void

const SEEN_MS = 800
const SEEN_RATIO = 0.5

const mounted = shallowReactive(new Map<string, Set<HTMLElement>>())
// Samples (LpHintExample) are kept apart from `mounted`: a sample is not the
// real control, so it must never count as present, seen or used.
const examples = shallowReactive(new Map<string, number>())
const showing = shallowReactive(new Set<string>())
const listeners: Record<HintEvent, Set<Listener>> = { seen: new Set(), used: new Set(), hover: new Set() }
const idOf = new WeakMap<HTMLElement, string>()
const timers = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>()
const seenOnce = new WeakSet<HTMLElement>()

function emit(event: HintEvent, id: string, el: HTMLElement) {
  for (const listener of listeners[event]) listener(id, el)
}

let observer: IntersectionObserver | null = null

function watchSight(el: HTMLElement) {
  if (typeof IntersectionObserver === "undefined") {
    seenOnce.add(el)
    emit("seen", idOf.get(el)!, el)
    return
  }
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const target = entry.target as HTMLElement
        const id = idOf.get(target)
        if (!id || seenOnce.has(target)) continue
        clearTimeout(timers.get(target))
        if (entry.intersectionRatio >= SEEN_RATIO) {
          timers.set(
            target,
            setTimeout(() => {
              seenOnce.add(target)
              observer?.unobserve(target)
              emit("seen", id, target)
            }, SEEN_MS),
          )
        }
      }
    },
    { threshold: [0, SEEN_RATIO] },
  )
  observer.observe(el)
}

function onClick(event: Event) {
  const el = event.currentTarget as HTMLElement
  const id = idOf.get(el)
  if (id) emit("used", id, el)
}

function onHover(event: Event) {
  const el = event.currentTarget as HTMLElement
  const id = idOf.get(el)
  if (id) emit("hover", id, el)
}

function attach(el: HTMLElement, id: string) {
  idOf.set(el, id)
  el.dataset.hint = id
  const set = mounted.get(id) ?? new Set<HTMLElement>()
  set.add(el)
  mounted.set(id, new Set(set))
  el.addEventListener("click", onClick, { capture: true })
  el.addEventListener("pointerenter", onHover)
  el.addEventListener("focusin", onHover)
  watchSight(el)
}

function detach(el: HTMLElement) {
  const id = idOf.get(el)
  if (!id) return
  clearTimeout(timers.get(el))
  observer?.unobserve(el)
  el.removeEventListener("click", onClick, { capture: true })
  el.removeEventListener("pointerenter", onHover)
  el.removeEventListener("focusin", onHover)
  const set = new Set(mounted.get(id))
  set.delete(el)
  if (set.size) mounted.set(id, set)
  else mounted.delete(id)
  idOf.delete(el)
}

// Inside an LpHintExample the mark names a part of the sample instead: the
// app drops its real component with made-up data into the sample, and the
// component's own marks tell the tour where each step points, without
// counting the sample as the real thing.
function mark(el: HTMLElement, id: string | null | undefined) {
  if (!id) return
  if (el.closest("[data-lp-hint-example]")) el.dataset.lpHintPart = id
  else attach(el, id)
}

/*
 * On a component whose root is several nodes (an LpAvatar or LpCard with a
 * menu: the menu's trigger and its portal), Vue hands the directive the
 * fragment's start anchor, an empty text node. The element it stands for is
 * the first one after it, as reka resolves its own as-child triggers.
 */
export function directiveElement(node: Node): HTMLElement | null {
  if (node.nodeType === 1) return node as HTMLElement
  return (node as CharacterData).nextElementSibling as HTMLElement | null
}

/** `v-hint="'page.feature'"` on the element that represents a feature. */
export const vHint: Directive<HTMLElement, string | null | undefined> = {
  mounted(node, binding) {
    const el = directiveElement(node)
    if (el) mark(el, binding.value)
  },
  updated(node, binding) {
    const el = directiveElement(node)
    if (!el || binding.value === (idOf.get(el) ?? el.dataset.lpHintPart)) return
    detach(el)
    delete el.dataset.lpHintPart
    mark(el, binding.value)
  },
  beforeUnmount(node) {
    const el = directiveElement(node)
    if (el) detach(el)
  },
}

export const hints = {
  /** Ids of everything hinted that is in the DOM now. Reactive. */
  ids(): string[] {
    return [...mounted.keys()]
  },
  /** Whether an element with this id is in the DOM. Reactive. */
  present(id: string): boolean {
    return mounted.has(id)
  },
  /** The first connected element with this id that has a box, or null. */
  element(id: string): HTMLElement | null {
    for (const el of mounted.get(id) ?? []) {
      if (el.isConnected && el.getClientRects().length) return el
    }
    return null
  },
  /** Subscribe to a signal; returns the unsubscribe. */
  on(event: HintEvent, listener: Listener): () => void {
    listeners[event].add(listener)
    return () => listeners[event].delete(listener)
  },
  /**
   * Whether the page can show a sample of this id right now: an LpHintExample
   * standing in for an absent element, or a data component (LpChart,
   * LpSparkline) inside that element with nothing to draw. Reactive.
   */
  hasExample(id: string): boolean {
    return (examples.get(id) ?? 0) > 0
  },
  /** Whether a sample of this id is asked to show right now. Reactive. */
  showingExample(id: string): boolean {
    return showing.has(id)
  },
  /** Ask the samples of this id to show; returns the way to hide them again. */
  showExample(id: string): () => void {
    showing.add(id)
    return () => {
      showing.delete(id)
    }
  },
  /** The shown sample's element, the tour's target while it stands in: its part for this id, or all of it. */
  exampleElement(id: string): HTMLElement | null {
    const quoted = JSON.stringify(id)
    const sample = document.querySelector<HTMLElement>(`[data-lp-hint-example~=${quoted}]`)
    return sample?.querySelector<HTMLElement>(`[data-lp-hint-part=${quoted}]`) ?? sample
  },
  /** Called by LpHintExample: count a sample in while it is mounted. */
  registerExample(id: string): () => void {
    examples.set(id, (examples.get(id) ?? 0) + 1)
    return () => {
      const left = (examples.get(id) ?? 1) - 1
      if (left > 0) examples.set(id, left)
      else examples.delete(id)
    }
  },
  /** Report use that is not a click on the element. */
  use(id: string): void {
    const el = hints.element(id)
    for (const listener of listeners.used) listener(id, el ?? document.body)
  },
}

// Controls that only report usage (LpButton's hotkey) go through hintSignals,
// so they need not import this module; their reports arrive here once it is loaded.
setHintUseReporter((id) => hints.use(id))

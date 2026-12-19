/*
 * The browser history engine behind `useOverlayHistory`: one stack of entries
 * the kit pushed for open overlays and for tab switches inside them, shared by
 * every component and pinned to a global symbol like the modal stack, so a
 * barrel import and a deep import never keep two stacks.
 *
 * Only `history.pushState`, `history.go` and `popstate` are used. The
 * Navigation API would make this simpler but WebKit (Safari, WebKitGTK in a
 * Tauri shell) does not have it.
 *
 * How it stays out of a router's way:
 *
 *  - An entry copies the state object of the entry under it (vue-router keeps
 *    `back`, `current`, `forward`, `position`, `replaced` and `scroll` there)
 *    and adds one key, so a router reading it finds its own data unchanged.
 *  - The URL never changes. A `popstate` between two entries of the same
 *    address is the kit's own and is stopped where the kit sees it first. A
 *    router registers its listener when it is created, earlier than the kit,
 *    and engines differ on whether a capture listener on `window` runs before
 *    it (WebKit) or not (Chromium), so the router is also handed over as an
 *    adapter and its `listening` switch is off while the page sits on a kit
 *    entry: it neither navigates nor re-renders nor restores its scroll. A
 *    `popstate` that changes the address is always left to the router; when
 *    it was muted for it (a jump of several entries from the Back menu), the
 *    pop is dispatched to it again, after the state of the entry it left, so
 *    it steps and keys its scroll from that entry rather than from the target.
 *  - The page's own entry under the first overlay is flagged too, and the
 *    router is muted there as well: Forward from it onto a kit entry is the
 *    kit's alone, and Back from it to an earlier page is handed over as above.
 *  - Someone else's `pushState` to another path (a link, `router.push`) is a
 *    real navigation: the open overlays close and their entries, now buried
 *    under the new page, are skipped when Back or Forward lands on them.
 *    Someone else's `pushState` on the same path (a query or hash, as an app
 *    does when an overlay lives in the route query) leaves them open and the
 *    entries keep working once Back returns past it.
 *  - Someone else's `replaceState` on a kit entry keeps the kit's key, so a
 *    router saving its scroll position does not orphan the entry.
 *  - Someone else's `pushState` or `replaceState` while a step the kit started
 *    is on its way (closing an overlay and following a link in it in one tick)
 *    is held until the step lands, then applied there: the address changes a
 *    traversal later than the router's own route does.
 *  - An app that keeps an overlay in its query through `replace` rewrites the
 *    address of the kit's entry when the overlay closes, and the entry under it
 *    still holds the old one. Taking the entry out lands there, so the address
 *    the app left is put back on it and the step never reaches the router:
 *    handed over, it would navigate to the old query and open the overlay again.
 */

const KEY = "__lpOverlay"
const BASE = "__lpOverlayBase"
const SETTLE_MS = 300
/* Far longer than a traversal takes: past it, the step the kit asked for is not coming. */
const STEP_TIMEOUT_MS = 1500

export interface HistoryEntry {
  /** Back left this entry: undo what it recorded (close the overlay, restore the tab). */
  back: () => void
  /** Forward came back to it: redo it, and say whether that happened. */
  forward?: () => boolean
  /** The page moved on to another path while this entry was live. */
  navigated?: () => void
  /** The component that pushed it is still mounted. */
  alive: boolean
}

interface Mark {
  token: string
  depth: number
}

interface Tracked {
  entry: HistoryEntry
  token: string
  depth: number
}

/**
 * What the kit needs of a router: vue-router's `listening` switch, or the same
 * flag on any router that skips its popstate handling while it is false.
 */
export interface HistoryRouter {
  listening: boolean
}

interface EngineState {
  router: HistoryRouter | null
  replaying: boolean
  /** The pop being dispatched: whether the router was muted for it, and the address before it. */
  popping: { muted: boolean; before: string; left: unknown } | null
  installed: boolean
  live: Tracked[]
  /** Entries Back closed, by token, for Forward to reopen. */
  closed: Map<string, Tracked>
  /** Entries whose owner closed or left while the page sat elsewhere. */
  dead: Map<string, Tracked>
  /** Pops the kit started itself and swallows on arrival. */
  silent: number
  /** What the page showed before the kit took entries out, to be kept where the step lands. */
  keep: { href: string; state: unknown } | null
  waiting: Array<() => void>
  href: string
  /** The state of the entry the page sits on, as last seen. */
  state: unknown
  serial: number
  internal: boolean
  settle: number
  /** Timer that gives up on `silent` pops the browser never delivers. */
  stalled: number
}

const STATE_KEY = Symbol.for("@leavepulse/ui:overlay-history")
type GlobalWithEngine = typeof globalThis & { [STATE_KEY]?: EngineState }
const g = globalThis as GlobalWithEngine
const fresh: EngineState = {
  router: null,
  replaying: false,
  popping: null,
  installed: false,
  live: [],
  closed: new Map(),
  dead: new Map(),
  silent: 0,
  keep: null,
  waiting: [],
  href: "",
  state: null,
  serial: 0,
  internal: false,
  settle: 0,
  stalled: 0,
}
const s = (g[STATE_KEY] ??= fresh)

function markOf(state: unknown): Mark | null {
  if (!state || typeof state !== "object") return null
  const mark = (state as Record<string, unknown>)[KEY]
  if (!mark || typeof mark !== "object") return null
  const { token, depth } = mark as Partial<Mark>
  return typeof token === "string" && typeof depth === "number" ? { token, depth } : null
}

function based(state: unknown): boolean {
  return !!state && typeof state === "object" && (state as Record<string, unknown>)[BASE] === true
}

function seen() {
  s.href = location.href
  s.state = history.state
}

function pathOf(href: string): string {
  try {
    return new URL(href, location.href).pathname
  } catch {
    return href
  }
}

function own<T>(run: () => T): T {
  s.internal = true
  try {
    return run()
  } finally {
    s.internal = false
  }
}

function silentGo(delta: number) {
  if (delta === 0) return
  s.silent++
  window.clearTimeout(s.stalled)
  s.stalled = window.setTimeout(abandonSteps, STEP_TIMEOUT_MS)
  mute()
  own(() => history.go(delta))
}

/*
 * `go` reports nothing: with no entry to go to, or a traversal the browser
 * dropped, no pop ever comes. Left waiting, the engine would swallow the user's
 * next Back, hold every push in `waiting` and keep the router muted for good.
 */
function abandonSteps() {
  s.silent = 0
  s.keep = null
  seen()
  flushWaiting()
  mute()
}

/* Pushes wait for a pop the kit started: a push between `go` and its arrival would land on the wrong entry. */
function whenSettled(run: () => void) {
  if (s.silent > 0) s.waiting.push(run)
  else run()
}

function flushWaiting() {
  if (s.silent > 0) return
  const queued = s.waiting.splice(0)
  for (const run of queued) run()
}

function current(): Mark | null {
  return markOf(history.state)
}

function onTop(): boolean {
  const top = s.live[s.live.length - 1]
  return !!top && current()?.token === top.token
}

/** Everything live closes because the page went elsewhere. */
function leavePage() {
  const gone = s.live.splice(0)
  for (const item of gone.reverse()) {
    bury(item)
    item.entry.navigated?.()
  }
  s.closed.clear()
}

function handlePop(event: PopStateEvent) {
  const before = s.href
  seen()
  if (s.silent > 0) {
    s.silent--
    if (s.silent === 0) window.clearTimeout(s.stalled)
    const keep = s.silent === 0 ? s.keep : null
    if (s.silent === 0) s.keep = null
    if (keep && keep.href !== location.href) restore(keep, event)
    if (before === location.href) event.stopImmediatePropagation()
    flushWaiting()
    return
  }
  window.clearTimeout(s.settle)
  const sameAddress = before === location.href
  const mark = markOf(event.state)
  const at = mark ? s.live.findIndex((item) => item.token === mark.token) : -1

  if (at >= 0) {
    closeAbove(at)
    if (sameAddress) event.stopImmediatePropagation()
    return
  }

  const reopen = mark ? s.closed.get(mark.token) : undefined
  if (reopen && sameAddress) {
    event.stopImmediatePropagation()
    if (reopen.entry.alive && reopen.entry.forward?.()) {
      s.closed.delete(reopen.token)
      s.live.push(reopen)
      return
    }
    // Not something that can come back: undo the step so the entry is not left dead.
    silentGo(-1)
    return
  }

  if (mark && (s.dead.has(mark.token) || reopen)) {
    if (sameAddress) event.stopImmediatePropagation()
    if (!sameAddress) {
      // Back from a later page onto entries buried under it: step past them to the page itself.
      silentGo(-mark.depth)
      return
    }
    // Forward onto a buried entry: carry on to whatever comes after it, or return if nothing does.
    const depth = mark.depth
    own(() => history.forward())
    s.settle = window.setTimeout(() => {
      if (markOf(history.state)?.token === mark.token) silentGo(-depth)
      else mute()
    }, SETTLE_MS)
    return
  }

  if (s.live.length === 0) return
  if (sameAddress) {
    // The entry under the first overlay: close them all.
    closeAbove(-1)
    event.stopImmediatePropagation()
  } else if (pathOf(before) !== pathOf(location.href)) {
    leavePage()
  }
}

/* The address the app left on the entry the kit took out, put back where the step landed. */
function restore(keep: { href: string; state: unknown }, event: PopStateEvent) {
  const mark = markOf(event.state)
  const base = keep.state && typeof keep.state === "object" ? { ...(keep.state as Record<string, unknown>) } : {}
  delete base[KEY]
  own(() => history.replaceState(mark ? { ...base, [KEY]: mark } : base, "", keep.href))
  seen()
  event.stopImmediatePropagation()
}

/* Buried entries are kept by token; the oldest go first, history this deep is never walked back. */
const DEAD_LIMIT = 200
function bury(item: Tracked) {
  s.dead.set(item.token, item)
  if (s.dead.size > DEAD_LIMIT) s.dead.delete(s.dead.keys().next().value as string)
}

function closeAbove(index: number) {
  const popped = s.live.splice(index + 1)
  for (const item of popped.reverse()) {
    s.closed.set(item.token, item)
    if (item.entry.alive) item.entry.back()
  }
}

function onPop(event: PopStateEvent) {
  if (s.replaying) return
  s.popping = { muted: !!s.router && !s.router.listening, before: s.href, left: s.state }
  handlePop(event)
  // A pop the kit stopped never reaches `afterPop`; it stayed on one address, so there is nothing to replay.
  if (event.cancelBubble) {
    s.popping = null
    mute()
  }
}

/*
 * Runs after every other listener of the same pop, whichever order the engine
 * calls capture and bubble listeners on `window` in (Chromium by registration,
 * WebKit capture first): the router has seen the pop by now, with the switch
 * as it stood before it, and only now is the switch set for the next one.
 */
function afterPop(event: PopStateEvent) {
  if (s.replaying || !s.popping) return
  const { muted, before, left } = s.popping
  s.popping = null
  if (muted && before !== location.href && isObject(event.state)) replay(event.state, left)
  mute()
}

/*
 * The router was told to look away (the page sat on a kit entry) and the
 * step left the address after all, a jump of several entries from the Back
 * menu: hand it the same pop again, now listening, so it navigates.
 */
function replay(state: unknown, left: unknown) {
  if (!s.router) return
  s.replaying = true
  try {
    if (isObject(left)) {
      s.router.listening = false
      window.dispatchEvent(new PopStateEvent("popstate", { state: left }))
    }
    s.router.listening = true
    window.dispatchEvent(new PopStateEvent("popstate", { state }))
  } finally {
    s.replaying = false
  }
}

/*
 * A router registers its popstate listener when it is created, before the kit
 * is asked to do anything, so stopping the event cannot reach it. Its own
 * switch can: while the page sits on a kit entry, or a step the kit started is
 * on its way, the router does not listen.
 */
function mute() {
  if (s.popping) return
  if (s.router) s.router.listening = !(current() || based(history.state) || s.silent > 0)
}

/** The router given to useOverlayHistory / provideOverlayHistory, if any. */
export function historyRouter(): HistoryRouter | null {
  return s.router
}

/** The app's router, told not to listen while a step only concerns the kit. */
export function setHistoryRouter(router: HistoryRouter | null): void {
  if (s.router && s.router !== router) s.router.listening = true
  s.router = router
  if (typeof window === "undefined") return
  // Now, not at the first overlay: a page reloaded on a kit entry mutes the
  // router below, and only the engine's listeners ever switch it back on.
  install()
  // After the router's own listener, which it added when it was created.
  window.removeEventListener("popstate", afterPop)
  window.addEventListener("popstate", afterPop)
  mute()
}

function install() {
  if (s.installed || typeof window === "undefined") return
  s.installed = true
  seen()
  window.addEventListener("popstate", onPop, { capture: true })
  window.removeEventListener("popstate", afterPop)
  window.addEventListener("popstate", afterPop)

  const push = history.pushState.bind(history)
  const replace = history.replaceState.bind(history)
  const pushed = (data: unknown, unused: string, url?: string | URL | null) => {
    const before = location.href
    push(data, unused, url)
    seen()
    if (s.internal) return
    s.closed.clear()
    if (pathOf(before) !== pathOf(location.href)) leavePage()
    mute()
  }
  const replaced = (data: unknown, unused: string, url?: string | URL | null) => {
    replace(s.internal ? data : kept(data), unused, url)
    seen()
  }
  history.pushState = function (data: unknown, unused: string, url?: string | URL | null) {
    if (!s.internal && s.silent > 0) s.waiting.push(() => pushed(unmarked(data), unused, url))
    else pushed(data, unused, url)
  }
  history.replaceState = function (data: unknown, unused: string, url?: string | URL | null) {
    if (!s.internal && s.silent > 0) s.waiting.push(() => replaced(unmarked(data), unused, url))
    else replaced(data, unused, url)
  }
}

/*
 * A change written while a step the kit started is on its way (an overlay
 * closed and a link inside it navigated in the same tick) waits for the step to
 * land. Applied at once, the step would then go back from the new entry, and
 * the page would end on the old path. A router builds its state from the entry
 * it sat on, the kit's, so the kit's key is taken off: the entry it lands on is
 * not the kit's any more.
 */
function kept(data: unknown): unknown {
  if (!isObject(data)) return data
  const mark = current()
  const keep: Record<string, unknown> = { ...data }
  if (mark && !markOf(data)) keep[KEY] = mark
  if (based(history.state) && !based(data)) keep[BASE] = true
  return keep
}

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object"
}

function unmarked(data: unknown): unknown {
  if (!markOf(data)) return data
  const copy = { ...(data as Record<string, unknown>) }
  delete copy[KEY]
  return copy
}

/** Record an entry on top of the history, under the current address. */
export function pushEntry(entry: HistoryEntry): void {
  if (typeof window === "undefined") return
  install()
  whenSettled(() => {
    if (!entry.alive) return
    const token = `${Date.now().toString(36)}-${(s.serial++).toString(36)}`
    const depth = (current()?.depth ?? 0) + 1
    const base = isObject(history.state) ? history.state : {}
    if (depth === 1 && !based(base)) own(() => history.replaceState({ ...base, [BASE]: true }, "", location.href))
    own(() => history.pushState({ ...base, [KEY]: { token, depth } }, "", location.href))
    seen()
    s.closed.clear()
    s.live.push({ entry, token, depth })
    mute()
  })
}

/**
 * The thing behind an entry ended without Back (a close button, Escape, the
 * app setting `open` to false, an unmount): take the entry and everything
 * pushed above it out of history, so Back is never spent on a dead step.
 * When the page is not sitting on the kit's entries (another push came on top),
 * the entry stays in place and is skipped when Back or Forward lands on it.
 */
export function dropEntry(entry: HistoryEntry): void {
  const at = s.live.findIndex((item) => item.entry === entry)
  if (at === -1) return
  const positioned = onTop()
  const removed = s.live.splice(at)
  if (positioned) {
    s.keep = { href: location.href, state: history.state }
    silentGo(-removed.length)
    return
  }
  for (const item of removed) bury(item)
}

/** Whether the entry is live: pushed and not yet popped or dropped. */
export function isLive(entry: HistoryEntry): boolean {
  return s.live.some((item) => item.entry === entry)
}

/** Live entries, bottom first. For tests and devtools. */
export function liveEntries(): number {
  return s.live.length
}

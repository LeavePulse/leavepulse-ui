import type { MotionState } from "./motionLevel"

/*
 * The app's motion level and pace, on the page's stylesheets as they are.
 *
 * `(prefers-reduced-motion: reduce)` in a media rule is swapped for a query
 * that is always, or never, true. That reaches every rule at once: the kit's,
 * the app's, Tailwind's `motion-reduce:`, a teleported layer's, and no rule has
 * to be written twice. Times are multiplied in the declarations themselves,
 * the duration tokens included, so script that reads a token gets the new one.
 * What a rule said first is kept, and put back.
 */
const QUERY = /\(\s*prefers-reduced-motion\s*(?::\s*(reduce|no-preference)\s*)?\)/g
const ALWAYS = "(min-width: 0px)"
const NEVER = "(max-width: 0px)"
const TIMED = ["transition", "transition-duration", "transition-delay", "animation", "animation-duration", "animation-delay"]
const TIME = /(?<![\w.#-])(\d*\.?\d+)(ms|s)\b/g
/* The kit's duration tokens, and the variables Tailwind passes a duration through. */
const TOKEN = /^--(?:(?:transition-)?duration-|tw-duration$|default-transition-duration$)/

const queries = new WeakMap<MediaList, string>()
const times = new WeakMap<CSSStyleDeclaration, [name: string, value: string, priority: string][]>()
const watched = new Map<Document, () => void>()

function swapQuery(media: MediaList, level: MotionState["level"]) {
  const text = queries.get(media) ?? media.mediaText
  if (!text.includes("prefers-reduced-motion")) return
  queries.set(media, text)
  const reduced = level !== "full"
  const next = level === "system" ? text : text.replace(QUERY, (_, want) => ((want !== "no-preference") === reduced ? ALWAYS : NEVER))
  if (media.mediaText !== next) media.mediaText = next
}

const endless = (style: CSSStyleDeclaration) =>
  /infinite/.test(style.getPropertyValue("animation") + style.getPropertyValue("animation-iteration-count"))

/** Every time in a value at another pace. Under a millisecond is a "none" in disguise and stays. */
export const atPace = (value: string, speed: number): string =>
  value.replace(TIME, (all, n, unit) => {
    const ms = Number(n) * (unit === "s" ? 1000 : 1)
    return ms < 1 ? all : `${Math.round((ms / speed) * 100) / 100}ms`
  })

function swapTimes(style: CSSStyleDeclaration, speed: number) {
  let first = times.get(style)
  if (!first) {
    if (speed === 1) return
    const loop = endless(style)
    const names = Array.from(style).filter((name) => TOKEN.test(name))
    // A shorthand that says a var() has empty longhands, and the other way round.
    for (const name of TIMED) if (!(loop && name.startsWith("animation")) && style.getPropertyValue(name)) names.push(name)
    first = names.map((name) => [name, style.getPropertyValue(name), style.getPropertyPriority(name)])
    times.set(style, first)
  }
  for (const [name, value, priority] of first) style.setProperty(name, atPace(value, speed), priority)
}

function walk(sheet: CSSStyleSheet | CSSGroupingRule, state: MotionState) {
  let rules: CSSRuleList
  try {
    rules = sheet.cssRules
  } catch {
    return // another origin's, not ours to read
  }
  for (const rule of rules) {
    // By shape, not instanceof: a frame's rules are of its own classes.
    const { media, style, styleSheet, cssRules } = rule as CSSMediaRule & CSSStyleRule & CSSImportRule
    if (media) swapQuery(media, state.level)
    if (style) swapTimes(style, state.speed)
    if (styleSheet) walk(styleSheet, state)
    else if (cssRules?.length && !("name" in rule && "appendRule" in rule)) walk(rule as CSSGroupingRule, state)
  }
}

/* `off`: what a calm page still does (short fades, a loader's breathing) lands at once too. */
const STILL = `*:not(#lp#lp),*:not(#lp#lp)::before,*:not(#lp#lp)::after{animation-duration:.01ms!important;animation-delay:0s!important;animation-iteration-count:1!important;transition-duration:.01ms!important;transition-delay:0s!important;scroll-behavior:auto!important}`

function apply(doc: Document, state: MotionState) {
  for (const sheet of doc.styleSheets) walk(sheet, state)
  for (const sheet of doc.adoptedStyleSheets ?? []) walk(sheet, state)
  const own = doc.head.querySelector("style[data-lp-motion-off]")
  if (state.level !== "off") own?.remove()
  else if (!own) {
    const style = doc.createElement("style")
    style.dataset.lpMotionOff = ""
    style.textContent = STILL
    doc.head.append(style)
  }
}

/* Sheets that come later: a lazy chunk's, a hot reload's. A link's rules are there once it has loaded. */
function watchSheets(doc: Document, run: () => void): () => void {
  const View = (doc.defaultView ?? window) as Window & typeof globalThis
  const observer = new View.MutationObserver((records) => {
    const sheets = (node: Node) => /^(STYLE|LINK)$/.test(node.nodeName) || (node.nodeType === 3 && node.parentNode?.nodeName === "STYLE")
    if (records.some((r) => sheets(r.target) || [...r.addedNodes].some(sheets))) run()
  })
  observer.observe(doc.head, { childList: true, subtree: true, characterData: true })
  const loaded = (event: Event) => (event.target as Node).nodeName === "LINK" && run()
  doc.addEventListener("load", loaded, true)
  return () => {
    observer.disconnect()
    doc.removeEventListener("load", loaded, true)
  }
}

export function syncSheets(state: MotionState, documents: Set<Document>): void {
  const idle = state.level === "system" && state.speed === 1
  for (const [doc, stop] of watched)
    if (idle || !documents.has(doc)) {
      stop()
      watched.delete(doc)
    }
  for (const doc of documents) {
    if (state.level === "system") delete doc.documentElement.dataset.lpMotionLevel
    else doc.documentElement.dataset.lpMotionLevel = state.level
    apply(doc, state)
    if (!idle && !watched.has(doc)) watched.set(doc, watchSheets(doc, () => apply(doc, state)))
  }
}

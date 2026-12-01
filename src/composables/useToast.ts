import { reactive } from "vue"

export type ToastVariant = "info" | "success" | "warning" | "error"

export interface ToastAction {
  label: string
  /** Optional leading icon (any name LpIcon accepts, e.g. "lucide:copy"). */
  icon?: string
  onClick: () => void | Promise<void>
}

export interface ToastItem {
  id: number
  /** Bumped when a toast with the same `key` replaces this one in place. */
  rev: number
  key?: string
  title?: string
  message: string
  variant: ToastVariant
  duration: number
  /** Epoch ms when this toast auto-dismisses, or null if it never does. */
  dismissAt: number | null
  actions?: ToastAction[]
  /** Whole-toast click handler (UAProject-style clickable toast). */
  onClick?: () => void | Promise<void>
  /** Copied with the message, not shown: what a bug report needs (request, status, ids). */
  details?: string
  /** Page and moment an error toast came up, copied last: "it broke" rarely says where or when. */
  context?: string
  /** Comes up without a sound (a promise's "loading", a progress update). */
  quiet?: boolean
}

export interface ToastOptions {
  /**
   * A toast with the same key replaces the one on screen instead of stacking
   * beside it: "Saved" ten times is one toast, and a progress toast can turn
   * into its result.
   */
  key?: string
  title?: string
  duration?: number
  actions?: ToastAction[]
  onClick?: () => void | Promise<void>
  /** Copied with the message, not shown. An Error passed to `error()` brings its own `details`. */
  details?: string
  /** The error behind a hand-written message ("Not saved: " + e.message): its `details` ride along. */
  cause?: unknown
  /** No sound for this toast: a step of something under way, not an outcome. */
  quiet?: boolean
}

/*
 * What a toast can be made from. An Error shows its message; a `details`
 * string on it (an API error's request, status and ids) rides along to the
 * copy button, so "copy" yields something worth pasting into a bug report
 * instead of the same one line the user already sees.
 */
export type ToastMessage = string | (Error & { details?: string })

// Follows the native `Error.cause` chain too: an app that wraps an API error
// in its own ("Not saved", { cause }) keeps the request details on copy.
function detailsOf(source: unknown, depth = 0): string | undefined {
  if (!source || typeof source !== "object" || depth > 4) return undefined
  const { details, cause } = source as { details?: unknown; cause?: unknown }
  if (typeof details === "string" && details) return details
  return detailsOf(cause, depth + 1)
}

// A code fault (TypeError and the like) has no request behind it, and its
// message alone ("x is undefined") says nothing about where it happened: the
// copy gets its type and stack instead. Firefox and Safari leave the message
// out of `stack`, Chromium starts with it; the head is written once either way.
function traceOf(source: unknown): string | undefined {
  if (!(source instanceof Error)) return undefined
  const head = `${source.name}: ${source.message}`
  const frames = (source.stack ?? "").split("\n").filter((line) => line.trim() && line.trim() !== head)
  const own = [head, ...frames].join("\n")
  const inner = traceOf(source.cause)
  return inner ? `${own}\nCaused by ${inner}` : own
}

function split(message: ToastMessage, options: ToastOptions): [string, ToastOptions] {
  const text = typeof message === "string" ? message : message.message
  const details =
    options.details ??
    (typeof message === "string" ? undefined : detailsOf(message)) ??
    detailsOf(options.cause) ??
    traceOf(typeof message === "string" ? options.cause : message)
  return [text, { ...options, details }]
}

const DEFAULT_DURATION = 4500

/** How much a toast must be seen: an error above a warning above the rest. Drives eviction and the stack's order. */
export function toastUrgency(variant: ToastVariant): number {
  return variant === "error" ? 2 : variant === "warning" ? 1 : 0
}
const MAX_ACTIVE = 4

// Pin the queue to a global symbol so the singleton survives module
// duplication (a barrel import and a deep import can otherwise resolve to two
// module instances, each with its own state — the toasts-never-show footgun).
const STATE_KEY = Symbol.for("@leavepulse/ui:toast-queue")
type GlobalWithQueue = typeof globalThis & {
  [STATE_KEY]?: { queue: ToastItem[]; nextId: number }
}
const g = globalThis as GlobalWithQueue
const state = (g[STATE_KEY] ??= { queue: reactive<ToastItem[]>([]), nextId: 0 })
const queue = state.queue

function push(
  variant: ToastVariant,
  input: ToastMessage,
  given: ToastOptions = {},
): number {
  const [message, options] = split(input, given)
  // A server render has no one to show it to, and the queue would outlive the
  // request and surface in the next visitor's page.
  if (typeof window === "undefined") return -1
  const duration = options.duration ?? DEFAULT_DURATION
  const fields = {
    key: options.key,
    title: options.title,
    message,
    variant,
    duration,
    dismissAt: duration > 0 ? Date.now() + duration : null,
    actions: options.actions,
    onClick: options.onClick,
    details: options.details,
    quiet: options.quiet,
    context: variant === "error" ? [globalThis.location?.href, new Date().toISOString()].filter(Boolean).join(" · ") : undefined,
  }

  const same = options.key === undefined ? -1 : queue.findIndex((t) => t.key === options.key)
  const existing = queue[same]
  if (existing) {
    queue.splice(same, 1, { ...fields, id: existing.id, rev: existing.rev + 1 })
    return existing.id
  }

  const id = state.nextId++
  // Cap the active count. What goes is the oldest of the least urgent, never
  // the one that matters: four "read your mail" in a row must not push out
  // "the deploy failed". A new toast less urgent than everything queued still
  // shows; the oldest of the queue goes then.
  while (queue.length >= MAX_ACTIVE) {
    const floor = Math.min(...queue.map((t) => toastUrgency(t.variant)))
    queue.splice(queue.findIndex((t) => toastUrgency(t.variant) === floor), 1)
  }
  queue.push({ ...fields, id, rev: 0 })

  return id
}

export interface ToastPromiseMessages<T> {
  loading: string
  success: string | ((value: T) => string)
  error: string | ((error: unknown) => ToastMessage)
}

let promiseKey = 0

/**
 * One toast that follows a promise: a persistent "loading" toast that turns
 * into the success or error toast when it settles. Returns the promise itself.
 */
function promise<T>(
  task: Promise<T>,
  messages: ToastPromiseMessages<T>,
  options: ToastOptions = {},
): Promise<T> {
  const key = options.key ?? `@leavepulse/ui:promise-${promiseKey++}`
  // The loading toast is silent: the sound is for how it ends.
  push("info", messages.loading, { ...options, key, duration: 0, actions: undefined, quiet: true })
  task.then(
    (value) => {
      const text = typeof messages.success === "function" ? messages.success(value) : messages.success
      push("success", text, { ...options, key })
    },
    (error: unknown) => {
      const text = typeof messages.error === "function" ? messages.error(error) : messages.error
      push("error", text, { ...options, key, cause: options.cause ?? error })
    },
  )
  return task
}

function dismiss(id: number): void {
  const i = queue.findIndex((t) => t.id === id)
  if (i !== -1) queue.splice(i, 1)
}

function clear(): void {
  queue.splice(0, queue.length)
}

export function useToast() {
  return {
    queue,
    toast: (message: string, o?: ToastOptions) => push("info", message, o),
    info: (message: string, o?: ToastOptions) => push("info", message, o),
    success: (message: string, o?: ToastOptions) => push("success", message, o),
    warning: (message: ToastMessage, o?: ToastOptions) => push("warning", message, o),
    error: (message: ToastMessage, o?: ToastOptions) => push("error", message, o),
    promise,
    /** Low-level push for bridges (e.g. @leavepulse/ui-sdk apiError). */
    push,
    dismiss,
    clear,
  }
}

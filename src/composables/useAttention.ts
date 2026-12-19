import { getCurrentScope, onScopeDispose, readonly, ref, type Ref } from "vue"

export type AttentionPermission = NotificationPermission | "unsupported"

export interface AttentionCall {
  /** What happened, in a few words: the notification's title and the text the tab title flashes to. */
  title: string
  /** The notification's second line. */
  body?: string
  /** The notification's icon URL. */
  icon?: string
  /** Notifications with one tag replace each other instead of piling up. */
  tag?: string
  /** The text the tab title flashes to, when it should differ from `title` ("(1) Server ready"). */
  flash?: string
  /** Send a system notification when permission is granted. Default: the composable's `notify`. */
  notify?: boolean
}

export interface AttentionOptions {
  /** Ms between the two titles while flashing. Default 1000. */
  interval?: number
  /** Send system notifications when permission is granted. Default true. */
  notify?: boolean
}

export interface Attention {
  /**
   * Call the viewer back: flashes the tab title and, with permission, sends a
   * system notification, until the tab has focus again. Does nothing while the
   * tab is focused and returns false then.
   */
  call: (message: string | AttentionCall) => boolean
  /** Stop flashing, put the title back and close the notification. Focus does this by itself. */
  clear: () => void
  /** A call is under way: the title is flashing. */
  calling: Readonly<Ref<boolean>>
  /** Whether notifications may be sent: `granted`, `denied`, `default` (not asked yet) or `unsupported`. */
  permission: Readonly<Ref<AttentionPermission>>
  /** Ask for notification permission. Browsers only allow it from a click or a key press. */
  requestPermission: () => Promise<AttentionPermission>
}

const DEFAULT_INTERVAL = 1000

const calling = ref(false)
const permission = ref<AttentionPermission>(readPermission())
let owner: object | null = null
let timer: ReturnType<typeof setInterval> | undefined
let base = ""
let flashText = ""
let notice: Notification | null = null
let listening = false

function readPermission(): AttentionPermission {
  return typeof Notification === "undefined" ? "unsupported" : Notification.permission
}

/** The viewer is looking at this tab: it is visible and has focus. */
export function tabFocused(): boolean {
  if (typeof document === "undefined") return true
  return !document.hidden && document.hasFocus()
}

function stop() {
  if (timer !== undefined) clearInterval(timer)
  timer = undefined
  if (calling.value && typeof document !== "undefined" && document.title === flashText) document.title = base
  calling.value = false
  owner = null
  notice?.close()
  notice = null
}

function onReturn() {
  permission.value = readPermission()
  if (calling.value && tabFocused()) stop()
}

function listen() {
  if (listening || typeof window === "undefined") return
  listening = true
  window.addEventListener("focus", onReturn)
  document.addEventListener("visibilitychange", onReturn)
}

function flash(text: string, interval: number) {
  if (timer !== undefined) clearInterval(timer)
  if (!calling.value) base = document.title
  else if (document.title !== flashText) base = document.title
  flashText = text
  document.title = flashText
  calling.value = true
  timer = setInterval(() => {
    if (document.title !== flashText && document.title !== base) base = document.title
    document.title = document.title === flashText ? base : flashText
  }, Math.max(250, interval))
}

function notify(message: AttentionCall) {
  if (readPermission() !== "granted") return
  notice?.close()
  try {
    notice = new Notification(message.title, { body: message.body, icon: message.icon, tag: message.tag })
  } catch {
    notice = null
    return
  }
  notice.onclick = () => {
    window.focus()
    stop()
  }
}

export function useAttention(options: AttentionOptions = {}): Attention {
  const self = {}

  function call(input: string | AttentionCall) {
    if (typeof document === "undefined" || tabFocused()) return false
    const message = typeof input === "string" ? { title: input } : input
    listen()
    flash(message.flash ?? message.title, options.interval ?? DEFAULT_INTERVAL)
    owner = self
    if (message.notify ?? options.notify ?? true) notify(message)
    return true
  }

  async function requestPermission() {
    if (typeof Notification === "undefined") return (permission.value = "unsupported")
    try {
      permission.value = await Notification.requestPermission()
    } catch {
      permission.value = readPermission()
    }
    return permission.value
  }

  if (getCurrentScope()) onScopeDispose(() => owner === self && stop())

  return { call, clear: stop, calling: readonly(calling), permission: readonly(permission), requestPermission }
}

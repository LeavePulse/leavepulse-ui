import { computed, onBeforeUnmount, watch, type ComputedRef, type Ref } from "vue"
import { useLpConfig } from "./useLpConfig"

/*
 * Where sound and picture come from, said the same way to every part of the
 * kit that plays something. An address is the usual one; a file still on the
 * device, a camera or a call, and anything the browser needs help with (HLS,
 * DASH, a protected stream, a decoder of the app's own feeding MediaSource)
 * go through the same prop:
 *
 *   <LpVideoPlayer :src="url" />
 *   <LpVideoPlayer :src="file" />
 *   <LpVideoPlayer :src="stream" />
 *   const hls: MediaOpener = (el, { fail }) => {
 *     const it = new Hls()
 *     it.on(Hls.Events.ERROR, (_, e) => e.fatal && fail("load"))
 *     it.loadSource(url)
 *     it.attachMedia(el)
 *     return () => it.destroy()
 *   }
 *   <LpVideoPlayer :src="hls" />
 *
 * For a whole app, `lpConfig({ media: { open } })` looks at every address once.
 */

/**
 * Why there is nothing to play:
 * - "load": the address did not answer (network, 404, an expired session);
 * - "decode": it arrived but is damaged;
 * - "unsupported": a format or codec this browser cannot play.
 */
export type MediaErrorCause = "load" | "decode" | "unsupported"

/**
 * Gives an element its media by the app's own means. Runs once for every
 * element that shows it (a player's stills come from a second one), answers
 * how to let go. Keep the function itself the same between renders: another
 * function is another source, and the player starts over.
 */
export type MediaOpener = (el: HTMLMediaElement, report: { fail: (cause?: MediaErrorCause) => void }) => void | (() => void)

/** An address, a file, a live stream, or the app's own way to open it. */
export type MediaInput = string | Blob | MediaStream | MediaOpener

/* By what they can do, not by class: one from an LpFrame's window has another class. */
export const isStream = (input: unknown): input is MediaStream => typeof (input as MediaStream | null | undefined)?.getTracks === "function"

/** Gives the element its media and answers how to take it away again. */
export function openMedia(el: HTMLMediaElement, input: MediaInput, fail: (cause: MediaErrorCause) => void = () => {}): () => void {
  let open = true
  let undo: (() => void) | void
  if (typeof input === "function") undo = input(el, { fail: (cause = "load") => open && fail(cause) })
  else if (typeof input === "string") el.src = input
  else if (isStream(input)) el.srcObject = input
  else {
    const url = URL.createObjectURL(input)
    el.src = url
    undo = () => URL.revokeObjectURL(url)
  }
  return () => {
    if (!open) return
    open = false
    undo?.()
    clearMedia(el)
  }
}

/** Empties the element: one merely detached keeps its connection open. */
export function clearMedia(el: HTMLMediaElement): void {
  if (el.srcObject) el.srcObject = null
  if (!el.getAttribute("src")) return
  el.removeAttribute("src")
  el.load()
}

/**
 * An input on an element of a template. A plain address is answered as
 * `address`, for `:src`, so a page drawn on the server has it from the start;
 * everything else is opened once the element is there.
 */
export function useMediaInput(
  el: Readonly<Ref<HTMLMediaElement | null>>,
  input: () => MediaInput | undefined,
  fail?: (cause: MediaErrorCause) => void,
): { address: ComputedRef<string | undefined>; input: ComputedRef<MediaInput | undefined> } {
  const config = useLpConfig()
  const chosen = computed(() => {
    const given = input()
    return typeof given === "string" ? (config.value.media?.open?.(given) ?? given) : given
  })
  const address = computed(() => (typeof chosen.value === "string" ? chosen.value : undefined))
  let close: (() => void) | undefined
  const shut = () => {
    close?.()
    close = undefined
  }
  // Let go before the template writes the next address, which it would take away again.
  watch(chosen, shut, { flush: "sync" })
  watch(
    [el, chosen],
    ([now, what], [was]) => {
      if (now !== was) shut()
      if (now && what !== undefined && typeof what !== "string" && !close) close = openMedia(now, what, fail)
    },
    { flush: "post", immediate: true },
  )
  onBeforeUnmount(shut)
  return { address, input: chosen }
}

/**
 * What the kit's players need of whatever shows the picture. A <video> is one,
 * and so is an element that behaves like it (`<hls-video>`, `<youtube-video>`)
 * or an object of the app's over a canvas, a native decoder, a remote player.
 * It says what happens with the events of a <video>: `loadedmetadata`,
 * `durationchange`, `play`, `pause`, `ended`, `seeking`, `seeked`,
 * `timeupdate`, and, when it can, `waiting`, `playing`, `progress`,
 * `volumechange`, `ratechange`, `error`.
 */
export interface VideoSurface extends EventTarget {
  currentTime: number
  /** Seconds; Infinity for a live one. */
  readonly duration: number
  readonly paused: boolean
  volume: number
  muted: boolean
  playbackRate: number
  play(): Promise<void> | void
  pause(): void
  readonly buffered?: TimeRanges
  readonly error?: MediaError | null
  readonly videoWidth?: number
  readonly videoHeight?: number
  readonly textTracks?: TextTrackList
  /** The frame on screen, for "copy frame", where the kit cannot draw it from the element. */
  captureFrame?(): Promise<Blob | null>
}

/*
 * What makes the sound for useAudioPlayer, behind one small contract, so an
 * app that plays by itself (a Tauri app with a native decoder, a remote
 * speaker) hands the kit its own engine and keeps the queue, the bar and the
 * keys. The player never touches an <audio> element: it tells the engine what
 * to do and believes only what the engine reports back.
 *
 * `createHtmlEngine` is the one used without a choice: two <audio> elements,
 * one playing and one holding the next track, which swap places at the seam.
 * `htmlEngine({ element })` is the same over elements of the app's making.
 */
import { clearMedia, openMedia, type MediaErrorCause, type MediaInput } from "./mediaInput"
import type { PlayerTrack } from "./playerQueue"

/** Why a track does not play: no answer from its address, a damaged file, a format this browser has no decoder for. */
export type PlayerErrorCause = MediaErrorCause

/** What an engine tells the player. All times in seconds. */
export interface PlayerEngineEvents {
  /** Sound is coming out. */
  playing(): void
  /** It stopped, by the player's asking or not (another app took the output). */
  paused(): void
  /** Wants to play and has nothing to play yet. */
  waiting(): void
  /** Where the sound is; a few times a second is enough, the bar runs between reports. */
  time(seconds: number): void
  /** The length once known; Infinity for a stream. */
  duration(seconds: number): void
  /** How far ahead is loaded. */
  buffered(seconds: number): void
  ended(): void
  /** The browser refused to start sound without a press. */
  blocked(): void
  error(cause: PlayerErrorCause): void
}

export interface PlayerSource {
  track: PlayerTrack
  /** What to play: `track.src`, or what `resolve` answered; an empty string when neither says. */
  src: MediaInput
}

export interface PlayerEngine {
  /** Take this track, from `at` seconds, and start it when `play` is true. */
  load(source: PlayerSource, options: { play: boolean; at: number }): void
  /** The track likely to come next, or null. An engine that cannot prepare one leaves this out. */
  prepare?(source: PlayerSource | null): void
  play(): void
  pause(): void
  seek(seconds: number): void
  /** 0 to 1, already 0 while muted. */
  setVolume(volume: number): void
  setRate?(rate: number): void
  /** Nothing is chosen: let the sound go. */
  unload(): void
  destroy(): void
}

export type PlayerEngineFactory = (events: PlayerEngineEvents) => PlayerEngine

export interface HtmlEngineOptions {
  /**
   * Makes the elements that sound (two: one for the next track). Here the app
   * sets what it needs on them: `crossOrigin`, the output (`setSinkId`), a way
   * through its own Web Audio graph.
   */
  element?: () => HTMLAudioElement
}

/** Plays through the browser's own <audio>, told how: `createAudioPlayer({ engine: htmlEngine({ element }) })`. */
export function htmlEngine(options: HtmlEngineOptions = {}): PlayerEngineFactory {
  return (events) => htmlEngineOver(options.element ?? (() => new Audio()), events)
}

/** Plays through the browser's own <audio>. */
export const createHtmlEngine: PlayerEngineFactory = htmlEngine()

/** An element and what it was given. */
interface Deck {
  el: HTMLAudioElement
  src: MediaInput | null
  close: () => void
}

function htmlEngineOver(element: () => HTMLAudioElement, events: PlayerEngineEvents): PlayerEngine {
  let volume = 1
  let rate = 1
  let wants = false
  let startAt = 0

  function make(): Deck {
    const el = element()
    const deck: Deck = { el, src: null, close: () => {} }
    el.preload = "auto"
    const mine = () => deck === active
    const on = (name: string, run: () => void) => el.addEventListener(name, () => mine() && run())
    on("playing", events.playing)
    on("pause", () => !el.ended && events.paused())
    on("waiting", () => wants && events.waiting())
    on("timeupdate", () => events.time(el.currentTime))
    on("seeked", () => events.time(el.currentTime))
    on("durationchange", () => Number.isNaN(el.duration) || events.duration(el.duration))
    on("loadedmetadata", () => {
      if (startAt) el.currentTime = startAt
      startAt = 0
    })
    on("progress", () => {
      for (let i = 0; i < el.buffered.length; i++) {
        if (el.buffered.start(i) <= el.currentTime && el.buffered.end(i) >= el.currentTime) events.buffered(el.buffered.end(i))
      }
    })
    on("ended", events.ended)
    on("error", () => {
      if (!deck.src) return
      const code = el.error?.code
      events.error(code === 3 ? "decode" : code === 4 ? "unsupported" : "load")
    })
    return deck
  }

  let active!: Deck
  active = make()
  let spare = make()

  function start() {
    wants = true
    const deck = active
    // A load that replaced this one aborts the promise; only a refusal means anything.
    deck.el.play().catch((error: DOMException) => deck === active && error.name === "NotAllowedError" && events.blocked())
  }
  function empty(deck: Deck) {
    deck.src = null
    deck.el.pause()
    deck.close()
    deck.close = () => {}
    clearMedia(deck.el)
  }
  function fill(deck: Deck, src: MediaInput) {
    // An address over an address goes straight in: emptied first, a phone would forget the press that let it play.
    if (typeof deck.src !== "string") empty(deck)
    deck.src = src
    if (typeof src === "string") deck.el.src = src
    else {
      clearMedia(deck.el)
      deck.close = openMedia(deck.el, src, (cause) => deck === active && deck.src === src && events.error(cause))
    }
  }

  return {
    load(source, { play, at }) {
      wants = play
      startAt = 0
      if (source.src && spare.src === source.src) {
        const old = active
        active = spare
        spare = old
        empty(old)
        if (!Number.isNaN(active.el.duration)) events.duration(active.el.duration)
        if (at || active.el.currentTime) active.el.currentTime = at
      } else {
        fill(active, source.src)
        startAt = at
      }
      active.el.volume = volume
      active.el.playbackRate = rate
      if (play) start()
    },
    prepare(source) {
      if (!source) return empty(spare)
      if (spare.src !== source.src) fill(spare, source.src)
    },
    play: start,
    pause() {
      wants = false
      active.el.pause()
    },
    seek(seconds) {
      if (active.el.readyState) active.el.currentTime = seconds
      else startAt = seconds
    },
    setVolume(next) {
      volume = active.el.volume = next
    },
    setRate(next) {
      rate = active.el.playbackRate = next
    },
    unload() {
      wants = false
      empty(active)
      empty(spare)
    },
    destroy() {
      empty(active)
      empty(spare)
    },
  }
}

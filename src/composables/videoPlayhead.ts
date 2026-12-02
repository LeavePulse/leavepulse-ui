/*
 * Where a video's bar stands, apart from the element, so the rules can be
 * tested without a browser.
 *
 * Two readings of `currentTime` used to move the bar backwards:
 *
 * - While playing, the bar runs on the clock between decoded frames (see
 *   `smooth`), up to AHEAD_LIMIT past the last one. At a pause the element
 *   reports the frame's time, which is behind what was drawn.
 * - A seek does not always land where it was asked: WebKitGTK's GStreamer
 *   pipeline (and other engines on some files) stops on the keyframe before
 *   the target and reports THAT time on `seeked` and on every `timeupdate`
 *   after it. On a long video keyframes are seconds apart, so the step back
 *   was seconds. Bringing the element up to the bar on pause was itself such
 *   a seek, which is why the bar still jumped, worst on long videos.
 *
 * So once the bar has been put somewhere by the person (a seek, a drag) or by
 * a pause, it is HELD there while paused: a later reading may move it forward
 * (playback that was still draining, an `ended`), never back. A seek nobody
 * here asked for (media keys, picture-in-picture, the page's own code) lets
 * go of the hold, and play lets go too: from then on the frames lead again.
 *
 * A pause the person asks for is eased: the element slows over a moment and
 * plays on meanwhile, and Firefox applies a new rate only once the sound
 * already queued has played, so the picture runs on for 0.1-0.3 s after the
 * press. A bar that followed it slid 10-20 px past where it stood when the
 * pause was pressed. So the press STOPS the bar where it was drawn (`stop`):
 * from then on nothing the element reports moves it, forward or back, until a
 * seek, the end, or play. On play the element is that drift ahead of the bar,
 * and the bar catches up at CATCH_UP times the speed instead of leaping to it.
 */

/** How far past the last decoded frame the bar may run on the clock, in seconds. */
export const AHEAD_LIMIT = 0.25
/** How much faster than playback a bar left behind by a stop catches up with the element after play. */
export const CATCH_UP = 2

export interface Playhead {
  /** What the bar shows for a reading of `currentTime` while paused. */
  settle(reading: number): number
  /** The bar stops where it was drawn: hold it there (a later reading may still move it forward). */
  pause(shown: number): void
  /** A pause the person asked for: the bar stays exactly where it was drawn, whatever the element does as it slows to a stop. */
  stop(shown: number): void
  /** Play again after a pause: readings lead, and a bar a stop left behind catches up with them gradually. */
  resume(): void
  /** A seek asked for here: the bar stays on the target whatever the element lands on. */
  seek(target: number): void
  /** A seek from outside, or the end: readings lead again, at once. */
  release(): void
  /** While playing: the position between frames, never going back, never far ahead. */
  smooth(reading: number, now: number, rate: number, duration: number, shown: number): number
  readonly held: number | null
  /** Whether the bar is stopped by a press: nothing the element reports moves it. */
  readonly stopped: boolean
}

export function createPlayhead(): Playhead {
  let held: number | null = null
  let stopped = false
  /* Behind the element after a stop: catching up rather than jumping. */
  let trailing = false
  let lastMedia = -1
  let lastAt = 0
  let lastNow: number | null = null
  return {
    get held() {
      return held
    },
    get stopped() {
      return stopped
    },
    settle(reading) {
      if (held === null) return reading
      if (reading > held && !stopped) held = reading
      return held
    },
    pause(shown) {
      if (!stopped) held = shown
    },
    stop(shown) {
      held = shown
      stopped = true
    },
    resume() {
      if (stopped) trailing = true
      held = null
      stopped = false
      lastMedia = -1
      lastNow = null
    },
    seek(target) {
      held = target
      stopped = false
      trailing = false
      lastMedia = -1
    },
    release() {
      held = null
      stopped = false
      trailing = false
      lastMedia = -1
    },
    smooth(reading, now, rate, duration, shown) {
      if (stopped && held !== null) return held
      if (reading !== lastMedia) {
        lastMedia = reading
        lastAt = now
      }
      const dt = lastNow === null ? 0 : Math.max(0, now - lastNow) / 1000
      lastNow = now
      const estimate = Math.min(lastMedia + ((now - lastAt) / 1000) * rate, lastMedia + AHEAD_LIMIT, duration || Infinity)
      if (trailing && shown < estimate) {
        const next = shown + dt * rate * CATCH_UP
        if (next < estimate) return next
        trailing = false
      }
      return Math.max(estimate, Math.min(shown, lastMedia + AHEAD_LIMIT))
    },
  }
}

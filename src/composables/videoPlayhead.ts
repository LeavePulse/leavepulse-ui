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
 */

/** How far past the last decoded frame the bar may run on the clock, in seconds. */
export const AHEAD_LIMIT = 0.25

export interface Playhead {
  /** What the bar shows for a reading of `currentTime` while paused. */
  settle(reading: number): number
  /** The bar stops where it was drawn: hold it there. */
  pause(shown: number): void
  /** A seek asked for here: the bar stays on the target whatever the element lands on. */
  seek(target: number): void
  /** A seek from outside, or playback starting: readings lead again. */
  release(): void
  /** While playing: the position between frames, never going back, never far ahead. */
  smooth(reading: number, now: number, rate: number, duration: number, shown: number): number
  readonly held: number | null
}

export function createPlayhead(): Playhead {
  let held: number | null = null
  let lastMedia = -1
  let lastAt = 0
  return {
    get held() {
      return held
    },
    settle(reading) {
      if (held === null) return reading
      if (reading > held) held = reading
      return held
    },
    pause(shown) {
      held = shown
    },
    seek(target) {
      held = target
      lastMedia = -1
    },
    release() {
      held = null
      lastMedia = -1
    },
    smooth(reading, now, rate, duration, shown) {
      if (reading !== lastMedia) {
        lastMedia = reading
        lastAt = now
      }
      const estimate = Math.min(lastMedia + ((now - lastAt) / 1000) * rate, lastMedia + AHEAD_LIMIT, duration || Infinity)
      return Math.max(estimate, Math.min(shown, lastMedia + AHEAD_LIMIT))
    },
  }
}

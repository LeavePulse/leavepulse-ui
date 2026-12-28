import { computed, getCurrentScope, markRaw, onScopeDispose, ref, watch, type ComputedRef } from "vue"
import { createAudioPlayer, useAudioPlayer, type AudioPlayer, type PlayerSound } from "../composables/useAudioPlayer"

/** The player a component was handed, else the app's own. */
export const playerOf = (own: AudioPlayer | undefined): AudioPlayer => own ?? useAudioPlayer()

/** The same for a part that only needs a volume. What has no more than that is dressed as a silent player, so menus and slots read an empty track, not nothing. */
export const soundOf = (own: PlayerSound | undefined): AudioPlayer =>
  !own || "track" in own ? playerOf(own as AudioPlayer | undefined) : markRaw({ ...createAudioPlayer({ remember: false }), ...own })

/** Wording shared by the player's components, one label scope for all of them (`audioPlayer`). */
export const PLAYER_LABELS = {
  region: "Music player",
  play: "Play",
  pause: "Pause",
  previous: "Previous track",
  next: "Next track",
  /** Steps inside the track; `{seconds}` is the player's `skipSeconds`. */
  back: "Back {seconds} seconds",
  forward: "Forward {seconds} seconds",
  shuffle: "Shuffle",
  repeat: "Repeat",
  repeatOff: "Do not repeat",
  repeatAll: "Repeat: queue",
  repeatOne: "Repeat: this track",
  seek: "Seek",
  /** The seek bar's value read aloud. */
  position: "{time} of {total}",
  live: "Live",
  speed: "Speed",
  normalSpeed: "Normal",
  chapters: "Chapters",
  noChapters: "No chapters in this track",
  mute: "Mute",
  unmute: "Unmute",
  volume: "Volume",
  queue: "Queue",
  lyrics: "Lyrics",
  voices: "Voices",
  muteVoice: "Mute {name}",
  onlyVoice: "Listen to {name} alone",
  retryVoice: "Load {name} again",
  voiceWaiting: "Catching up",
  voiceFailed: "Did not load",
  open: "Open player",
  close: "Close player",
  nowPlaying: "Now playing",
  upNext: "Up next",
  nothing: "Nothing is playing",
  nothingHint: "Pick a track and it will play here.",
  queueEmpty: "The queue is empty",
  queueEmptyHint: "Tracks you add will line up here.",
  noLyrics: "No lyrics for this track",
  toCurrentLine: "Back to the current line",
  translation: "Translation",
  pronunciation: "Pronunciation",
  languages: "Translations and pronunciation",
  loading: "Loading",
  blocked: "Press play to start the sound",
  offline: "No connection, waiting for it",
  errorLoad: "Could not be loaded",
  errorDecode: "The file is damaged",
  errorUnsupported: "Format not supported here",
  retry: "Try again",
  skipped: "{title} could not be played",
  unavailable: "Unavailable",
  reorder: "Reorder {title}",
  moveUp: "Move up",
  moveDown: "Move down",
  moveTop: "Move to top",
  moveBottom: "Move to bottom",
  reorderHelp: "Press Space to pick up, arrow keys to move, Space to drop, Escape to cancel.",
  grabbed: "{title} picked up, position {position} of {total}",
  moved: "{title} moved to {position} of {total}",
  dropped: "{title} dropped at {position} of {total}",
  moveCancelled: "Move cancelled. {title} is back at {position} of {total}",
  remove: "Remove from queue",
  removed: "{title} removed from the queue",
  clearQueue: "Clear the queue",
  cleared: "The queue is cleared",
  undo: "Undo",
  playNext: "Play next",
  addToQueue: "Add to queue",
  toEnd: "To the end of the queue",
  added: "{title} added to the queue",
  playTrack: "Play {title}",
  trackMenu: "Actions for {title}",
  volumeUp: "Volume up",
  volumeDown: "Volume down",
  playPause: "Play or pause",
  jumpTo: "Jump to a tenth of the track",
  keys: "Player keys",
  sleepTimer: "Sleep timer",
  sleepOff: "Off",
  sleepMinutes: "{minutes} minutes",
  sleepTrack: "At the end of this track",
  goTo: "Go to {time}",
  copyTitle: "Copy the title",
  copyTime: "Copy the time",
  copyLine: "Copy the line",
  copyLyrics: "Copy all lyrics",
  playFromHere: "Play from here",
  copied: "Copied",
  copyFailed: "Could not copy",
}
export type PlayerLabels = typeof PLAYER_LABELS

/** What the player has to say about itself in place of the artist: a wait, a refusal, an error; empty while all is well. */
export function playerNotice(player: AudioPlayer, text: PlayerLabels): string {
  switch (player.status.value) {
    case "blocked":
      return text.blocked
    case "offline":
      return text.offline
    case "error":
      return player.error.value === "decode" ? text.errorDecode : player.error.value === "unsupported" ? text.errorUnsupported : text.errorLoad
    default:
      return ""
  }
}

/** The same as it changes, and for five seconds the name of a track that was passed over because it does not play. */
export function usePlayerNotice(player: AudioPlayer, text: () => PlayerLabels): ComputedRef<string> {
  const passed = ref("")
  let timer: ReturnType<typeof setTimeout> | undefined
  watch(player.skipped, (one) => {
    clearTimeout(timer)
    passed.value = one?.title ?? ""
    if (one) timer = setTimeout(() => (passed.value = ""), 5000)
  })
  if (getCurrentScope()) onScopeDispose(() => clearTimeout(timer))
  return computed(() => playerNotice(player, text()) || (passed.value && text().skipped.replace("{title}", passed.value)))
}

import { useAudioPlayer, type AudioPlayer } from "../composables/useAudioPlayer"

/** The player a component was handed, else the app's own. */
export const playerOf = (own: AudioPlayer | undefined): AudioPlayer => own ?? useAudioPlayer()

/** Wording shared by the player's components, one label scope for all of them (`audioPlayer`). */
export const PLAYER_LABELS = {
  region: "Music player",
  play: "Play",
  pause: "Pause",
  previous: "Previous track",
  next: "Next track",
  shuffle: "Shuffle",
  repeat: "Repeat",
  repeatAll: "Repeat: queue",
  repeatOne: "Repeat: this track",
  seek: "Seek",
  /** The seek bar's value read aloud. */
  position: "{time} of {total}",
  live: "Live",
  mute: "Mute",
  unmute: "Unmute",
  volume: "Volume",
  queue: "Queue",
  lyrics: "Lyrics",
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
  loading: "Loading",
  blocked: "Press play to start the sound",
  offline: "No connection, waiting for it",
  errorLoad: "Could not be loaded",
  errorDecode: "The file is damaged",
  errorUnsupported: "Format not supported here",
  retry: "Try again",
  unavailable: "Unavailable",
  reorder: "Reorder {title}",
  moveUp: "Move up",
  moveDown: "Move down",
  reorderHelp: "Press Space to pick up, arrow keys to move, Space to drop, Escape to cancel.",
  moved: "{title} moved to {position} of {total}",
  remove: "Remove from queue",
  playNext: "Play next",
  addToQueue: "Add to queue",
  playTrack: "Play {title}",
  trackMenu: "Actions for {title}",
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

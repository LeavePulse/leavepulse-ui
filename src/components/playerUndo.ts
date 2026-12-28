import { watch } from "vue"
import type { AudioPlayer, PlayerRemoval } from "../composables/useAudioPlayer"
import { useToast } from "../composables/useToast"
import { usePlace } from "./playerParts"
import type { PlayerLabels } from "./playerProp"

/** What a removal from the queue offers: a toast with Undo and Ctrl+Z, nothing, or your own way to say it (`undo` puts it back). */
export type PlayerUndo = boolean | ((removal: PlayerRemoval, undo: () => void) => void)

export interface PlayerUndoActions {
  remove: (key: string) => void
  clear: () => void
  /** Puts the last one back: false when there is nothing to put back. */
  undo: () => boolean
}

const KEY = "lp-player-removed"

/** Removal the person can take back. Every part of one player speaks through one toast: a second removal takes the place of the first. */
export function usePlayerUndo(player: AudioPlayer, text: () => PlayerLabels, own: () => PlayerUndo | undefined): PlayerUndoActions {
  const place = usePlace()
  const toast = useToast()
  const way = () => own() ?? place?.undo?.value ?? true
  const drop = () => toast.queue.filter((one) => one.key === KEY).forEach((one) => toast.dismiss(one.id))

  function tell() {
    const removal = player.undoable.value
    const how = way()
    if (!removal || !how) return
    if (typeof how === "function") return how(removal, () => void undo())
    const t = text()
    toast.info(removal.cleared ? t.cleared : t.removed.split("{title}").join(removal.tracks[0]!.title), {
      key: KEY,
      duration: player.undoSeconds * 1000,
      actions: [{ label: t.undo, icon: "lucide:undo-2", onClick: () => void undo() }],
    })
  }
  function undo(): boolean {
    if (!way() || !player.undo()) return false
    drop()
    // Two taken out in a row come back one by one.
    tell()
    return true
  }
  // The offer goes with what it offers: the time ran out, or another list plays.
  watch(player.undoable, (now) => now || drop())

  return {
    remove(key) {
      const before = player.undoable.value
      player.remove(key)
      if (player.undoable.value !== before) tell()
    },
    clear() {
      if (!player.entries.value.length) return
      player.clear()
      tell()
    },
    undo,
  }
}

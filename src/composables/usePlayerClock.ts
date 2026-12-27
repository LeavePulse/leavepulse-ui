import { onBeforeUnmount, onMounted, ref, watch, type Ref } from "vue"
import type { AudioPlayer } from "./useAudioPlayer"

/*
 * Where the track is, for what draws it. It is read again only when a line
 * `width()` px wide would move by half a pixel or a clock by a second, not
 * sixty times a second: a music player runs for hours. `read` reads it now.
 */
export function usePlayerClock(player: AudioPlayer, width: () => number | undefined): { now: Ref<number>; read: () => void } {
  const now = ref(player.time.value)
  let timer: ReturnType<typeof setTimeout> | undefined
  const read = () => void (now.value = player.position())
  function follow() {
    clearTimeout(timer)
    read()
    if (player.status.value !== "playing") return
    const total = player.duration.value
    const halfPixel = total > 0 ? (total * 1000) / ((width() || 300) * 2) / player.rate.value : 1000
    const second = (1000 - ((now.value * 1000) % 1000)) / player.rate.value
    timer = setTimeout(follow, Math.max(33, Math.min(halfPixel, second)))
  }
  onMounted(() => watch([player.status, player.time, player.entry], follow, { immediate: true }))
  onBeforeUnmount(() => clearTimeout(timer))
  return { now, read }
}

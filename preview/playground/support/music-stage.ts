/* Players held in one state each, for looking at: an engine that makes no sound and reports what it is told. */
import { createAudioPlayer, type AudioPlayerOptions, type AudioPlayer, type PlayerEngineEvents, type PlayerTrack } from "../../../src"

export type Scene = "playing" | "paused" | "loading" | "blocked" | "offline" | "error" | "empty"

export function staged(scene: Scene, tracks: readonly PlayerTrack[] = [], at = 0, start = 0, options: AudioPlayerOptions = {}): AudioPlayer {
  let events!: PlayerEngineEvents
  let clock: ReturnType<typeof setInterval> | undefined
  let place = 0
  const player = createAudioPlayer({
    ...options,
    remember: false,
    exclusive: false,
    mediaSession: false,
    engine: (given) => {
      events = given
      const run = () => {
        clearInterval(clock)
        events.playing()
        clock = setInterval(() => {
          place += 0.25
          const end = player.track.value?.duration ?? Infinity
          events.time(Math.min(place, end))
          if (place < end) return
          clearInterval(clock)
          events.ended()
        }, 250)
      }
      return {
        load(_source, how) {
          place = how.at || (options.resume ? 0 : at)
          events.time(place)
          events.buffered(place + 40)
          if (scene === "error") events.error("load")
          else if (scene === "offline") {
            // The player asks the browser whether there is a network: for this one report there is none.
            Object.defineProperty(navigator, "onLine", { value: false, configurable: true })
            events.error("load")
            delete (navigator as { onLine?: boolean }).onLine
          } else if (scene === "blocked") events.blocked()
          else if (scene !== "loading" && how.play) run()
        },
        play: run,
        pause: () => clearInterval(clock),
        seek: (seconds) => events.time((place = seconds)),
        setVolume() {},
        unload: () => clearInterval(clock),
        destroy: () => clearInterval(clock),
      }
    },
  })
  if (scene === "empty") return player
  if (scene === "paused") player.load(tracks, start, at)
  else player.play(tracks, start)
  return player
}

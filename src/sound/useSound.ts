import { computed, ref, watch, type Ref, type WritableComputedRef } from "vue"
import { useLook } from "../looks/look"
import { useLpConfig } from "../composables/useLpConfig"
import { useKitStorage } from "../composables/usePersisted"
import type { KitStorage } from "../composables/useLpConfig"
import { ROLE_LEVEL, SOUND_NAMES, SOUND_PACK_NAMES, type SoundName, type SoundPack } from "./names"

/*
 * The synthesiser and the recipes load on demand: sound is off by default, and
 * every button imports this file. Loaded as soon as sound is on (at setup, or
 * when the person turns it on), so the first sound is not late.
 */
let playback: Promise<typeof import("./playback")> | null = null
const loadPlayback = () => (playback ??= import("./playback"))

/*
 * Interface sounds: a toggle that clicks, a toast that chimes, a sent message
 * that whooshes. Off until the person turns them on: a sound nobody asked for
 * is the fastest way to have a tab muted. The app may set a default with the
 * kit config, and the person's own choice (on/off, volume) wins over it and is
 * remembered across visits, for every component at once.
 *
 *   app.use(lpConfig({ sound: { pack: "glass" } }))
 *   const sound = useSound()
 *   <LpSwitch v-model="sound.enabled.value" label="Interface sounds" />
 *   sound.play("success")
 *
 * Kit components play their own sounds when sound is on (a switch flipping, a
 * toast arriving, a slide confirmed, a message sent, a reaction added); `tap`
 * on every button press is extra and opt-in (`taps: true`), since a click is
 * already heard. `muted` leaves out sounds by name.
 *
 * The pack (soft, glass, wood, minimal, retro) is the person's choice when
 * they made one, else the config's, else the look's (the pixel look plays
 * retro), else soft. LpSoundToggle is the control for all three choices.
 * Nothing sounds while the page is hidden, and a sound repeated faster than
 * 40ms is played once.
 */
export interface SoundConfig {
  /** On by default for this app; the person's own choice still wins. */
  enabled?: boolean
  /** 0–1, the default level; the person's own choice still wins. */
  volume?: number
  pack?: SoundPack
  /** Play `tap` on every LpButton press. */
  taps?: boolean
  /** Sounds never played, by name. */
  muted?: SoundName[]
  /**
   * Plays a sound by the app's own means: its files, a native bridge. Asked
   * after every rule of the kit's (on, muted, hidden page, repeats); answer
   * false and the kit plays its own.
   */
  play?: (name: SoundName, options: { pack: SoundPack; volume: number }) => boolean | void
  /** Where the kit's sounds go: a node of the app's own Web Audio graph instead of the speakers. */
  output?: AudioNode
}

interface Prefs {
  enabled?: boolean
  volume?: number
  pack?: SoundPack
}

const KEY = "lp-sound"
/* One copy of the person's choice for the page, so every component hears a change at once. */
const prefs = ref<Prefs | null>(null) as Ref<Prefs | null>
let store: KitStorage | null = null

function load(storage: KitStorage) {
  if (store) return
  store = storage
  try {
    const raw = JSON.parse(storage.get(KEY) ?? "null")
    if (raw && typeof raw === "object") {
      prefs.value = {
        enabled: typeof raw.enabled === "boolean" ? raw.enabled : undefined,
        volume: typeof raw.volume === "number" && raw.volume >= 0 && raw.volume <= 1 ? raw.volume : undefined,
        pack: SOUND_PACK_NAMES.includes(raw.pack) ? raw.pack : undefined,
      }
    }
  } catch {
    // Unreadable: nothing remembered.
  }
}
function save(next: Prefs) {
  prefs.value = next
  store?.set(KEY, JSON.stringify(next))
}

const lastPlayed = new Map<SoundName, number>()
/* The last sound heard, for the priority rule below. */
let lastAny: { name: SoundName; at: number } | null = null
/** How soon the same sound may play again: a detent ticks quickly, the rest not in a stutter. */
const MIN_GAP: Partial<Record<SoundName, number>> = { tick: 70 }
const DEFAULT_GAP = 100
/** A quieter sound this soon after a more important one is left out: one action, one sound. */
const PRIORITY_WINDOW = 120

export interface UseSound {
  /** Whether sounds play; writing it remembers the person's choice. */
  enabled: WritableComputedRef<boolean>
  /** 0–1; writing it remembers the person's choice. */
  volume: WritableComputedRef<number>
  /** The pack heard; writing it remembers the person's choice. */
  pack: WritableComputedRef<SoundPack>
  /** Play a sound if sound is on and it is not muted. `force` plays it even when off (a preview button). */
  play: (name: SoundName, options?: { force?: boolean; pack?: SoundPack }) => void
}

export function useSound(): UseSound {
  const config = useLpConfig()
  const look = useLook()
  load(useKitStorage())

  const own = () => config.value.sound ?? {}
  const enabled = computed({
    get: () => prefs.value?.enabled ?? own().enabled ?? false,
    set: (on: boolean) => save({ ...prefs.value, enabled: on }),
  })
  const volume = computed({
    get: () => prefs.value?.volume ?? own().volume ?? 0.5,
    set: (level: number) => save({ ...prefs.value, volume: Math.min(1, Math.max(0, level)) }),
  })
  const pack = computed<SoundPack>({
    get: () => prefs.value?.pack ?? own().pack ?? look.value.sound ?? "soft",
    set: (name: SoundPack) => save({ ...prefs.value, pack: name }),
  })

  /** `pack` plays one sound in another pack (a preview) without changing the person's choice. */
  function play(name: SoundName, options: { force?: boolean; pack?: SoundPack } = {}) {
    if (!options.force && !enabled.value) return
    if (!SOUND_NAMES.includes(name)) return
    if (own().muted?.includes(name) && !options.force) return
    if (typeof document !== "undefined" && document.visibilityState === "hidden") return
    const now = typeof performance !== "undefined" ? performance.now() : Date.now()
    if (!options.force) {
      if (now - (lastPlayed.get(name) ?? -Infinity) < (MIN_GAP[name] ?? DEFAULT_GAP)) return
      // A checkbox completing a list plays success, not toggle-on over it; a modal closing under an error toast, the error.
      if (lastAny && lastAny.name !== name && now - lastAny.at < PRIORITY_WINDOW && ROLE_LEVEL[lastAny.name] > ROLE_LEVEL[name]) return
    }
    lastPlayed.set(name, now)
    lastAny = { name, at: now }
    const chosen = options.pack ?? pack.value
    const level = volume.value
    const { play: played, output } = own()
    if (played && played(name, { pack: chosen, volume: level }) !== false) return
    void loadPlayback().then((m) => m.playSound(chosen, name, level, output))
  }

  // Warm the synthesiser once sound is on, so the first sound plays on time.
  if (typeof window !== "undefined") watch(enabled, (on) => on && void loadPlayback(), { immediate: true })

  return { enabled, volume, pack, play }
}

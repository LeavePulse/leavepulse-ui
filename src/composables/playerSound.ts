import type { RepeatMode } from "./playerQueue"
import { sharedPersisted } from "./sharedPersisted"
import type { KitStorage } from "./useLpConfig"

/** What a player remembers of how it sounds. */
export interface PlayerSettings {
  volume: number
  muted: boolean
  rate: number
  repeat: RepeatMode
  shuffle: boolean
}

const DEFAULTS: PlayerSettings = { volume: 1, muted: false, rate: 1, repeat: "off", shuffle: false }
const isSettings = (value: unknown): value is PlayerSettings => {
  const v = value as PlayerSettings | null
  return !!v && typeof v.volume === "number" && v.volume >= 0 && v.volume <= 1 && typeof v.muted === "boolean" && typeof v.rate === "number" && v.rate > 0 && ["off", "all", "one"].includes(v.repeat) && typeof v.shuffle === "boolean"
}

/** The settings under a name, one for all the players of it. */
export const sharedSound = (name: string | false, storage?: KitStorage) => sharedPersisted(name, DEFAULTS, { storage, validate: isSettings })

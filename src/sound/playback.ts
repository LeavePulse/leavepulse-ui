/* The heavy half of the sound system, loaded on first use by useSound. */
import { playPatch } from "./engine"
import { packSound, type SoundName, type SoundPack } from "./patches"

export function playSound(pack: SoundPack, name: SoundName, volume: number, output?: AudioNode): boolean {
  return playPatch(packSound(pack, name), volume, output)
}

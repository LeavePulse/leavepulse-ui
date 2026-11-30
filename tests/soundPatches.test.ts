import { describe, expect, test } from "bun:test"
import { patchLength, SOUND_NAMES, SOUND_PACKS } from "../src/sound/patches"

describe("sound packs", () => {
  for (const [pack, sounds] of Object.entries(SOUND_PACKS)) {
    test(`${pack} has every sound, short and quiet`, () => {
      expect(Object.keys(sounds).sort()).toEqual([...SOUND_NAMES].sort())
      for (const name of SOUND_NAMES) {
        const patch = sounds[name]
        expect(patch.length, `${pack}/${name}`).toBeGreaterThan(0)
        // A confirmation, not an announcement: under half a second, nothing loud.
        expect(patchLength(patch), `${pack}/${name}`).toBeLessThanOrEqual(400)
        for (const voice of patch) {
          expect(voice.gain, `${pack}/${name}`).toBeLessThanOrEqual(0.3)
          if (voice.wave === "noise") expect(voice.filter, `${pack}/${name}: noise needs a filter`).toBeDefined()
          else expect(voice.freq, `${pack}/${name}`).toBeDefined()
        }
      }
    })
  }
})

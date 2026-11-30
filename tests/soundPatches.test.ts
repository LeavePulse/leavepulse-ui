import { describe, expect, test } from "bun:test"
import { packSound, patchLength, ROLE_LEVEL, SOUND_NAMES, SOUND_PACK_NAMES, SOUND_PACKS } from "../src/sound/patches"

const freqs = (f: number | readonly [number, number]) => (Array.isArray(f) ? f : [f as number])

describe("sound packs", () => {
  for (const pack of SOUND_PACK_NAMES) {
    test(`${pack} has every sound, short, soft-edged and in range`, () => {
      expect(Object.keys(SOUND_PACKS[pack]).sort()).toEqual([...SOUND_NAMES].sort())
      for (const name of SOUND_NAMES) {
        const patch = SOUND_PACKS[pack][name]
        expect(patch.length, `${pack}/${name}`).toBeGreaterThan(0)
        // A confirmation, not an announcement.
        expect(patchLength(patch), `${pack}/${name}`).toBeLessThanOrEqual(800)
        for (const voice of patch) {
          expect(voice.gain, `${pack}/${name}`).toBeLessThanOrEqual(1)
          if (voice.wave === "noise") {
            expect(voice.filter, `${pack}/${name}: noise needs a filter`).toBeDefined()
            continue
          }
          // Fundamentals stay out of the piercing top: the bell partials and the wood's overtone are quiet and brief.
          for (const f of freqs(voice.freq!)) {
            if (voice.gain >= 0.3) expect(f, `${pack}/${name}`).toBeLessThanOrEqual(2700)
            expect(f, `${pack}/${name}`).toBeGreaterThanOrEqual(90)
          }
        }
      }
    })
  }

  test("rising means on and good, falling means off and wrong, in every pack", () => {
    const pitch = (pack: (typeof SOUND_PACK_NAMES)[number], name: (typeof SOUND_NAMES)[number]) =>
      SOUND_PACKS[pack][name].filter((v) => v.wave !== "noise" && v.gain >= 0.2).map((v) => freqs(v.freq!)[0]!)
    for (const pack of SOUND_PACK_NAMES) {
      const on = pitch(pack, "toggle-on")
      const off = pitch(pack, "toggle-off")
      const ok = pitch(pack, "success")
      const bad = pitch(pack, "error")
      expect(on.at(-1)!, pack).toBeGreaterThan(on[0]!)
      expect(off.at(-1)!, pack).toBeLessThan(off[0]!)
      expect(ok.at(-1)!, pack).toBeGreaterThan(ok[0]!)
      expect(bad.at(-1)!, pack).toBeLessThan(bad[0]!)
    }
  })

  test("frequent sounds are quieter than important ones", () => {
    expect(ROLE_LEVEL.tick).toBeLessThan(ROLE_LEVEL.tap)
    expect(ROLE_LEVEL.tap).toBeLessThan(ROLE_LEVEL["toggle-on"])
    expect(ROLE_LEVEL["toggle-on"]).toBeLessThan(ROLE_LEVEL.success)
    expect(Math.max(...Object.values(ROLE_LEVEL))).toBe(ROLE_LEVEL.error)
    expect(packSound("glass", "tick").level).toBe(ROLE_LEVEL.tick)
  })
})

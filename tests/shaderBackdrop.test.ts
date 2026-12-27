import { describe, expect, test } from "bun:test"
import { approach, frameDue, held, PRESET_NAMES, PRESETS, tooSlow } from "../src/components/shaderBackdrop"
import { presets } from "../src/theme/presets"

describe("shader backdrop", () => {
  test("every look has a shader and a themed still", () => {
    expect(PRESET_NAMES).toEqual(["aurora", "silk", "grain", "dots", "dither", "contours", "drift", "vortex", "bloom"])
    for (const name of PRESET_NAMES) {
      const def = PRESETS[name]
      expect(def.fragment).toContain("void main()")
      expect(def.fragment).toContain("gl_FragColor")
      // Colours come from tokens only, so the still follows the theme.
      expect(def.fallback).toContain("var(--color-")
      expect(def.fallback).not.toMatch(/#[0-9a-f]{3,8}\b/i)
      expect(def.scale).toBeGreaterThan(0)
    }
  })

  test("frame cap", () => {
    expect(frameDue(1000, 1000 - 33, 30)).toBe(true)
    expect(frameDue(1000, 1000 - 16.7, 30)).toBe(false)
    expect(frameDue(1000, 1000 - 16, 60)).toBe(true)
  })

  test("slow engine is judged on the median, after enough frames", () => {
    expect(tooSlow(Array(10).fill(200), 30)).toBe(false)
    expect(tooSlow(Array(25).fill(34), 30)).toBe(false)
    expect(tooSlow([...Array(20).fill(34), ...Array(5).fill(400)], 30)).toBe(false)
    expect(tooSlow(Array(25).fill(120), 30)).toBe(true)
  })

  test("colours blend toward the new theme", () => {
    expect(approach([0, 0, 0], [1, 0.5, 0], 0.5)).toEqual([0.5, 0.25, 0])
    expect(approach([0.2, 0.2, 0.2], [1, 1, 1], 1)).toEqual([1, 1, 1])
  })

  test("bloom keeps the quiet text of the full player readable in every theme", () => {
    const channels = (hex: string) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255)
    const weigh = (rgb: number[], power: (x: number) => number) => rgb.reduce((sum, part, i) => sum + power(part) * [0.2126, 0.7152, 0.0722][i]!, 0)
    const linear = (x: number) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)
    // The shader's own measure of brightness, and how far it lets a colour go at the intensity PlayerBackdrop asks for.
    const lum = (rgb: number[]) => Math.sqrt(weigh(rgb, (x) => x * x))
    for (const theme of Object.values(presets)) {
      const { surface, ink, mutedStrong } = theme.colors
      const [ground, bright] = [channels(surface), channels(ink)]
      const reach = Math.abs(lum(bright) - lum(ground)) * 0.25 * 0.75
      const furthest = linear(Math.min(1, Math.max(0, lum(ground) + (theme.mode === "dark" ? reach : -reach))))
      // The still holds its colours the same way.
      for (const color of [[1, 1, 0], [0, 0, 1], [0, 0, 0], [1, 1, 1], [0.8, 0.2, 0.3]] as const)
        expect(Math.abs(lum([...held(color, ground as never, bright as never, 0.75)]) - lum(ground)), theme.name).toBeLessThanOrEqual(reach + 0.004)
      const text = weigh(channels(mutedStrong).map((part, i) => part * 0.9 + ground[i]! * 0.1), linear)
      const contrast = (Math.max(text, furthest) + 0.05) / (Math.min(text, furthest) + 0.05)
      expect(contrast, theme.name).toBeGreaterThanOrEqual(4.5)
    }
  })
})

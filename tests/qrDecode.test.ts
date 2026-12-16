import { describe, expect, test } from "bun:test"
import { encodeQr, QR_LEVELS, type QrEcc } from "../src/components/qrcode"
import { decodeQrMatrix, rsDecode } from "../src/components/qrDecode"
import { decodeQrImage, type QrPixels } from "../src/components/qrLocate"
import { rsEncode } from "../src/components/qrcode"

/* A seeded generator, so a failure reproduces. */
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 2 ** 32
  }
}

interface Scene {
  /** Pixels per module. */
  scale?: number
  /** Rotation in degrees about the image centre. */
  rotate?: number
  /** Keystone: a camera tilted about the horizontal axis; 0.3 makes the bottom edge about a quarter narrower than the top. */
  keystone?: number
  /** Share of pixels flipped to random grey. */
  noise?: number
  /** Light modules dark and dark light. */
  negative?: boolean
  /** A light-to-dark gradient across the frame (uneven lighting). */
  shade?: number
  margin?: number
  canvas?: number
}

/** Draw a matrix into RGBA pixels the way a camera might see it. */
function render(modules: boolean[][], scene: Scene = {}): QrPixels {
  const size = modules.length
  const scale = scene.scale ?? 4
  const margin = scene.margin ?? 4
  const symbol = (size + margin * 2) * scale
  const side = scene.canvas ?? Math.ceil(symbol * 1.5)
  const data = new Uint8ClampedArray(side * side * 4)
  const angle = ((scene.rotate ?? 0) * Math.PI) / 180
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  const c = side / 2
  const random = rng(42)
  const k = scene.keystone ?? 0
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      // Undo the rotation, then the keystone, then find the module.
      const dx = x + 0.5 - c
      const dy = y + 0.5 - c
      // The keystone is a true homography (a camera tilted about the horizontal axis):
      // in symbol units, X = u / (1 + kv), Y = v / (1 + kv); inverted here.
      const X = (cos * dx + sin * dy) / symbol
      const Y = (-sin * dx + cos * dy) / symbol
      const vn = Y / (1 - k * Y)
      const u = X * (1 + k * vn) * symbol
      const v = vn * symbol
      const mx = Math.floor((u + symbol / 2) / scale) - margin
      const my = Math.floor((v + symbol / 2) / scale) - margin
      let dark = mx >= 0 && my >= 0 && mx < size && my < size && modules[my]![mx]!
      if (scene.negative) dark = !dark
      let g = dark ? 30 : 225
      if (scene.shade) g = Math.max(0, Math.min(255, g * (1 - scene.shade * (x / side))))
      if (scene.noise && random() < scene.noise) g = Math.floor(random() * 256)
      const p = (y * side + x) * 4
      data[p] = data[p + 1] = data[p + 2] = g
      data[p + 3] = 255
    }
  }
  return { data, width: side, height: side }
}

describe("Reed-Solomon decoding", () => {
  test("repairs up to half the check codewords, anywhere", () => {
    const random = rng(7)
    for (let trial = 0; trial < 200; trial++) {
      const nsym = 10 + Math.floor(random() * 20)
      const data = Array.from({ length: 5 + Math.floor(random() * 40) }, () => Math.floor(random() * 256))
      const block = [...data, ...rsEncode(data, nsym)]
      const errors = Math.floor(random() * (Math.floor(nsym / 2) + 1))
      const damaged = block.slice()
      const hit = new Set<number>()
      while (hit.size < errors) hit.add(Math.floor(random() * block.length))
      for (const i of hit) damaged[i] ^= 1 + Math.floor(random() * 255)
      const fixed = rsDecode(damaged, nsym)
      expect(fixed?.data).toEqual(block)
      expect(fixed?.corrected).toBe(errors)
    }
  })

  test("the worked example 1-M: a clean block needs nothing", () => {
    const data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17]
    expect(rsDecode([...data, 196, 35, 39, 119, 235, 215, 231, 226, 93, 23], 10)).toEqual({ data: [...data, 196, 35, 39, 119, 235, 215, 231, 226, 93, 23], corrected: 0 })
  })
})

describe("decodeQrMatrix: everything the encoder writes reads back", () => {
  const texts = ["a", "hello", "https://leavepulse.dev/invite/nevery", "Привет, мир 🙂", "x".repeat(300), "Ünïcödé ✓ ".repeat(80)]
  for (const ecc of QR_LEVELS) {
    test(`level ${ecc}, every mask`, () => {
      for (const text of texts) {
        for (let mask = 0; mask < 8; mask++) {
          let qr
          try {
            qr = encodeQr(text, { ecc, mask, boostEcc: false })
          } catch {
            continue
          }
          const read = decodeQrMatrix(qr.modules)
          expect(read?.text).toBe(text)
          expect(read?.ecc).toBe(ecc)
          expect(read?.mask).toBe(mask)
          expect(read?.version).toBe(qr.version)
        }
      }
    })
  }

  test("every version 1-40 round-trips", () => {
    for (let v = 1; v <= 40; v++) {
      const qr = encodeQr(`version ${v}`, { minVersion: v, ecc: "Q", boostEcc: false })
      expect(qr.version).toBe(v)
      expect(decodeQrMatrix(qr.modules)?.text).toBe(`version ${v}`)
    }
  })

  test("damaged modules within the level's reach are corrected", () => {
    const qr = encodeQr("Error correction keeps a scratched code readable", { ecc: "H", boostEcc: false })
    const m = qr.modules.map((row) => row.slice())
    // A 5×5 blot in the data area.
    for (let y = 12; y < 17; y++) for (let x = 12; x < 17; x++) m[y]![x] = !m[y]![x]
    const read = decodeQrMatrix(m)
    expect(read?.text).toBe("Error correction keeps a scratched code readable")
    expect(read!.corrected).toBeGreaterThan(0)
  })

  test("a matrix that is not a code reads as null, not garbage", () => {
    const random = rng(3)
    const noise = Array.from({ length: 25 }, () => Array.from({ length: 25 }, () => random() < 0.5))
    expect(decodeQrMatrix(noise)).toBeNull()
    expect(decodeQrMatrix([[true]])).toBeNull()
  })
})

describe("decodeQrImage: codes drawn by the encoder, photographed badly", () => {
  const cases: [string, QrEcc, Scene][] = [
    ["flat", "M", {}],
    ["small modules", "M", { scale: 3 }],
    ["large modules", "L", { scale: 9 }],
    ["rotated 17°", "M", { rotate: 17 }],
    ["rotated 90°", "M", { rotate: 90 }],
    ["upside down", "Q", { rotate: 180 }],
    ["rotated 233°", "M", { rotate: 233, scale: 5 }],
    ["keystone", "M", { keystone: 0.35, scale: 5 }],
    ["keystone and turned", "Q", { keystone: 0.25, rotate: 25, scale: 6 }],
    ["noisy", "H", { noise: 0.05, scale: 5 }],
    ["shaded", "M", { shade: 0.6 }],
    ["negative", "M", { negative: true }],
  ]
  for (const [name, ecc, scene] of cases) {
    test(name, () => {
      const text = "https://leavepulse.dev/r/Привет"
      const qr = encodeQr(text, { ecc })
      const found = decodeQrImage(render(qr.modules, scene))
      expect(found?.text).toBe(text)
    })
  }

  test("a bigger code (version 10) and a small one (version 1)", () => {
    for (const text of ["hi", "y".repeat(200)]) {
      const qr = encodeQr(text, { ecc: "M" })
      expect(decodeQrImage(render(qr.modules, { scale: 4, rotate: 8 }))?.text).toBe(text)
    }
  })

  test("the corners land on the symbol's corners", () => {
    const qr = encodeQr("corners", { ecc: "M" })
    const scale = 6
    const img = render(qr.modules, { scale, margin: 4, canvas: (qr.size + 8) * scale })
    const found = decodeQrImage(img)!
    const lo = 4 * scale
    const hi = (qr.size + 4) * scale
    const expected = [[lo, lo], [hi, lo], [hi, hi], [lo, hi]]
    found.corners.forEach((p, i) => {
      expect(Math.abs(p.x - expected[i]![0]!)).toBeLessThan(scale)
      expect(Math.abs(p.y - expected[i]![1]!)).toBeLessThan(scale)
    })
  })

  test("an image without a code reads as null", () => {
    const random = rng(5)
    const side = 160
    const data = new Uint8ClampedArray(side * side * 4).map((_, i) => (i % 4 === 3 ? 255 : Math.floor(random() * 256)))
    expect(decodeQrImage({ data, width: side, height: side })).toBeNull()
    expect(decodeQrImage({ data: new Uint8ClampedArray(side * side * 4).fill(255), width: side, height: side })).toBeNull()
  })
})

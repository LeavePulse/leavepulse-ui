import { describe, expect, test } from "bun:test"
import {
  encodeQr,
  qrAlignment,
  qrBlocks,
  qrCapacity,
  qrFitVersion,
  qrFormatBits,
  qrFunctionMap,
  qrDataOrder,
  qrPath,
  qrPenalty,
  qrRawModules,
  qrSvg,
  qrVersionBits,
  rsEncode,
  QR_LEVELS,
} from "../src/components/qrcode"

describe("QR tables against the standard", () => {
  test("Reed-Solomon: the 1-M HELLO WORLD codewords (ISO/IEC 18004 worked example)", () => {
    const data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17]
    expect(rsEncode(data, 10)).toEqual([196, 35, 39, 119, 235, 215, 231, 226, 93, 23])
  })

  test("format bits: the table of Annex C", () => {
    expect(qrFormatBits("L", 0)).toBe(0b111011111000100)
    expect(qrFormatBits("M", 0)).toBe(0b101010000010010)
    expect(qrFormatBits("Q", 4)).toBe(0b010010010110100)
    expect(qrFormatBits("Q", 7)).toBe(0b010101111101101)
    expect(qrFormatBits("H", 7)).toBe(0b000100000111011)
  })

  test("version bits: Annex D", () => {
    expect(qrVersionBits(7)).toBe(0x07c94)
    expect(qrVersionBits(21)).toBe(0x15683)
    expect(qrVersionBits(40)).toBe(0x28c69)
  })

  test("alignment pattern centres: Annex E", () => {
    expect(qrAlignment(1)).toEqual([])
    expect(qrAlignment(2)).toEqual([6, 18])
    expect(qrAlignment(7)).toEqual([6, 22, 38])
    expect(qrAlignment(32)).toEqual([6, 34, 60, 86, 112, 138])
    expect(qrAlignment(40)).toEqual([6, 30, 58, 86, 114, 142, 170])
  })

  test("codeword counts and byte capacities: Tables 7 and 9", () => {
    expect(qrRawModules(1)).toBe(208)
    expect(qrBlocks(1, "L").raw).toBe(26)
    expect(qrBlocks(40, "L").raw).toBe(3706)
    expect([qrCapacity(1, "L"), qrCapacity(1, "M"), qrCapacity(1, "Q"), qrCapacity(1, "H")]).toEqual([17, 14, 11, 7])
    expect(qrCapacity(10, "M")).toBe(213)
    expect(qrCapacity(40, "L")).toBe(2953)
    expect(qrCapacity(40, "H")).toBe(1273)
  })

  test("every version and level: the function map leaves exactly the raw data modules", () => {
    for (let v = 1; v <= 40; v++) {
      const map = qrFunctionMap(v)
      const free = map.flat().filter((f) => !f).length
      expect(free).toBe(qrRawModules(v))
      expect(qrDataOrder(v, map).length).toBe(qrRawModules(v))
      for (const ecc of QR_LEVELS) {
        const b = qrBlocks(v, ecc)
        expect(b.data).toBeGreaterThan(0)
        expect(b.data + b.blocks * b.eccPerBlock).toBe(b.raw)
      }
    }
  })
})

describe("encodeQr", () => {
  test("a short text: version 1, finders, timing and the dark module in place", () => {
    const qr = encodeQr("hi", { ecc: "L", boostEcc: false })
    expect(qr.version).toBe(1)
    expect(qr.size).toBe(21)
    const m = qr.modules
    const finder = ["#######", "#     #", "# ### #", "# ### #", "# ### #", "#     #", "#######"]
    for (const [ox, oy] of [[0, 0], [14, 0], [0, 14]]) {
      expect(finder.map((_, y) => finder[y]!.split("").map((_, x) => (m[oy + y]![ox + x] ? "#" : " ")).join(""))).toEqual(finder)
    }
    for (let i = 8; i < 13; i++) {
      expect(m[6]![i]).toBe(i % 2 === 0)
      expect(m[i]![6]).toBe(i % 2 === 0)
    }
    expect(m[21 - 8]![8]).toBe(true)
  })

  test("both copies of the format bits name the level and the mask", () => {
    for (const ecc of QR_LEVELS) {
      for (let mask = 0; mask < 8; mask++) {
        const qr = encodeQr("format", { ecc, mask, boostEcc: false })
        const m = qr.modules
        const s = qr.size
        let a = 0
        let b = 0
        const first: [number, number][] = [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]]
        first.forEach(([x, y], i) => (a |= (m[y]![x] ? 1 : 0) << i))
        for (let i = 0; i < 8; i++) b |= (m[8]![s - 1 - i] ? 1 : 0) << i
        for (let i = 8; i < 15; i++) b |= (m[s - 15 + i]![8] ? 1 : 0) << i
        expect(a).toBe(qrFormatBits(ecc, mask))
        expect(b).toBe(qrFormatBits(ecc, mask))
        expect(qr.mask).toBe(mask)
      }
    }
  })

  test("version 7 and up carry the version bits in both corners", () => {
    const qr = encodeQr("x".repeat(150), { ecc: "M" })
    expect(qr.version).toBeGreaterThanOrEqual(7)
    const bits = qrVersionBits(qr.version)
    const s = qr.size
    for (let i = 0; i < 18; i++) {
      const dark = ((bits >>> i) & 1) === 1
      expect(qr.modules[Math.floor(i / 3)]![s - 11 + (i % 3)]).toBe(dark)
      expect(qr.modules[s - 11 + (i % 3)]![Math.floor(i / 3)]).toBe(dark)
    }
  })

  test("picks the smallest version, raises the level when it still fits, and respects minVersion", () => {
    expect(encodeQr("a".repeat(17), { ecc: "L" }).version).toBe(1)
    expect(encodeQr("a".repeat(18), { ecc: "L" }).version).toBe(2)
    expect(encodeQr("abc", { ecc: "L" }).ecc).toBe("H")
    expect(encodeQr("abc", { ecc: "L", boostEcc: false }).ecc).toBe("L")
    expect(encodeQr("abc", { minVersion: 5 }).version).toBe(5)
    expect(qrFitVersion(2953, "L")).toBe(40)
    expect(qrFitVersion(2954, "L")).toBeNull()
    expect(() => encodeQr("a".repeat(2954), { ecc: "L" })).toThrow(RangeError)
  })

  test("UTF-8: Cyrillic and emoji are counted in bytes", () => {
    // 6 Cyrillic letters = 12 bytes; 15 = 30 bytes, past version 1-L's 17.
    expect(encodeQr("привет", { ecc: "L", boostEcc: false }).version).toBe(1)
    expect(encodeQr("приветприветпри", { ecc: "L", boostEcc: false }).version).toBe(2)
  })

  test("the chosen mask is the one with the lowest penalty", () => {
    const text = "https://leavepulse.dev/invite/abc123"
    const chosen = encodeQr(text, { ecc: "M" })
    const scores = Array.from({ length: 8 }, (_, mask) => qrPenalty(encodeQr(text, { ecc: "M", mask }).modules))
    expect(qrPenalty(chosen.modules)).toBe(Math.min(...scores))
    expect(encodeQr(text, { ecc: "M", mask: chosen.mask }).modules).toEqual(chosen.modules)
  })

  test("the same input always draws the same matrix", () => {
    expect(encodeQr("stable").modules).toEqual(encodeQr("stable").modules)
  })
})

describe("drawing", () => {
  test("qrPath covers exactly the dark modules, offset by the margin", () => {
    const qr = encodeQr("path test")
    const d = qrPath(qr.modules, 4)
    let area = 0
    for (const m of d.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) {
      const [x, y, w] = [Number(m[1]) - 4, Number(m[2]) - 4, Number(m[3])]
      for (let i = 0; i < w; i++) expect(qr.modules[y]![x + i]).toBe(true)
      area += w
    }
    expect(area).toBe(qr.modules.flat().filter(Boolean).length)
  })

  test("qrPath leaves out the skipped area", () => {
    const qr = encodeQr("skip")
    const c = qr.size / 2
    const d = qrPath(qr.modules, 0, (x, y) => Math.abs(x - c) < 3 && Math.abs(y - c) < 3)
    for (const m of d.matchAll(/M(\d+) (\d+)h(\d+)/g)) {
      const [x, y, w] = [Number(m[1]), Number(m[2]), Number(m[3])]
      for (let i = 0; i < w; i++) expect(Math.abs(x + i - c) < 3 && Math.abs(y - c) < 3).toBe(false)
    }
  })

  test("qrSvg is a standalone crisp SVG with the quiet zone", () => {
    const svg = qrSvg("hello", { size: 200 })
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 29 29"')).toBe(true)
    expect(svg).toContain('shape-rendering="crispEdges"')
    expect(qrSvg("hello", { light: "none" })).not.toContain("<rect")
  })
})

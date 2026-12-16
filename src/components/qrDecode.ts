/*
 * A QR Code reader, the other half of qrcode.ts: from a matrix of modules to
 * the text (`decodeQrMatrix`), and from a camera frame or any pixels to the
 * matrix and the text (`decodeQrImage`, in qrLocate.ts). It shares the
 * encoder's tables, so what the kit draws it can read back.
 *
 * Reading a matrix: the format bits (level and mask) from whichever copy is
 * closest to a valid code, the version bits on big codes, unmasking, the
 * zigzag, de-interleaving the blocks, Reed-Solomon correction of each block
 * (Berlekamp-Massey, Chien search, Forney), then the segments: numeric,
 * alphanumeric, byte (UTF-8, falling back to Latin-1), ECI and kanji headers.
 */
import {
  gfDiv,
  gfMul,
  gfPow2,
  qrBlocks,
  qrDataOrder,
  qrFormatBits,
  qrFunctionMap,
  qrMaskBit,
  qrVersionBits,
  QR_LEVELS,
  type QrEcc,
} from "./qrcode"

export interface QrDecoded {
  /** The text, read as UTF-8 (or Latin-1 when the bytes are not UTF-8). */
  text: string
  /** The payload bytes as encoded. */
  bytes: Uint8Array
  version: number
  ecc: QrEcc
  mask: number
  /** Codewords the error correction repaired. */
  corrected: number
}

/* ---- Reed-Solomon decoding ---- */

const evalLow = (poly: readonly number[], x: number) => {
  let out = 0
  for (let i = poly.length - 1; i >= 0; i--) out = gfMul(out, x) ^ poly[i]!
  return out
}

/**
 * Correct a block of `codewords` (data then `nsym` check codewords) in place
 * semantics: returns the repaired copy and how many codewords changed, or null
 * when there are more errors than the code can fix.
 */
export function rsDecode(codewords: readonly number[], nsym: number): { data: number[]; corrected: number } | null {
  const n = codewords.length
  const syndromes = new Array<number>(nsym).fill(0)
  let clean = true
  for (let i = 0; i < nsym; i++) {
    const x = gfPow2(i)
    let s = 0
    for (let j = 0; j < n; j++) s = gfMul(s, x) ^ codewords[j]!
    syndromes[i] = s
    if (s) clean = false
  }
  if (clean) return { data: codewords.slice(), corrected: 0 }

  // Berlekamp-Massey: the error locator, low degree first.
  let locator = [1]
  let prev = [1]
  let errors = 0
  let shift = 1
  let lastDelta = 1
  for (let k = 0; k < nsym; k++) {
    let delta = syndromes[k]!
    for (let i = 1; i <= errors; i++) delta ^= gfMul(locator[i] ?? 0, syndromes[k - i]!)
    if (delta === 0) {
      shift++
      continue
    }
    const coef = gfDiv(delta, lastDelta)
    const next = locator.slice()
    for (let i = 0; i < prev.length; i++) {
      while (next.length <= i + shift) next.push(0)
      next[i + shift] ^= gfMul(coef, prev[i]!)
    }
    if (2 * errors <= k) {
      prev = locator
      errors = k + 1 - errors
      lastDelta = delta
      shift = 1
    } else shift++
    locator = next
  }
  if (errors * 2 > nsym) return null

  // Chien search: byte j holds an error where the locator vanishes at α^-(n-1-j).
  const positions: number[] = []
  for (let j = 0; j < n; j++) if (evalLow(locator, gfPow2(-(n - 1 - j))) === 0) positions.push(j)
  if (positions.length !== errors) return null

  // Forney: the error values.
  const omega = new Array<number>(nsym).fill(0)
  for (let i = 0; i < nsym; i++) for (let j = 0; j <= i && j < locator.length; j++) omega[i] ^= gfMul(syndromes[i - j]!, locator[j]!)
  const derivative = locator.map((c, i) => (i % 2 === 1 ? c : 0)).slice(1)
  const out = codewords.slice()
  for (const j of positions) {
    const x = gfPow2(n - 1 - j)
    const xInv = gfPow2(-(n - 1 - j))
    const denom = evalLow(derivative, xInv)
    if (denom === 0) return null
    out[j] ^= gfMul(x, gfDiv(evalLow(omega, xInv), denom))
  }
  for (let i = 0; i < nsym; i++) {
    const x = gfPow2(i)
    let s = 0
    for (let j = 0; j < n; j++) s = gfMul(s, x) ^ out[j]!
    if (s) return null
  }
  return { data: out, corrected: positions.length }
}

/* ---- Format and version ---- */

const popcount = (v: number) => {
  let c = 0
  for (; v; v &= v - 1) c++
  return c
}

/** The level and mask whose format bits are nearest `bits` (at most 3 bits off), or null. */
export function nearestFormat(...candidates: number[]): { ecc: QrEcc; mask: number } | null {
  let best: { ecc: QrEcc; mask: number } | null = null
  let distance = 4
  for (const ecc of QR_LEVELS) {
    for (let mask = 0; mask < 8; mask++) {
      const code = qrFormatBits(ecc, mask)
      for (const bits of candidates) {
        const d = popcount(code ^ bits)
        if (d < distance) {
          distance = d
          best = { ecc, mask }
        }
      }
    }
  }
  return best
}

/** The version whose version bits are nearest `bits` (at most 3 bits off), or null. */
export function nearestVersion(...candidates: number[]): number | null {
  let best: number | null = null
  let distance = 4
  for (let v = 7; v <= 40; v++) {
    const code = qrVersionBits(v)
    for (const bits of candidates) {
      const d = popcount(code ^ bits)
      if (d < distance) {
        distance = d
        best = v
      }
    }
  }
  return best
}

/** The version a matrix's version bits name (both corners), for sizes of version 7 and up. */
export function readVersion(modules: boolean[][]): number | null {
  const size = modules.length
  let a = 0
  let b = 0
  for (let i = 0; i < 18; i++) {
    const p = size - 11 + (i % 3)
    const q = Math.floor(i / 3)
    if (modules[q]![p]) a |= 1 << i
    if (modules[p]![q]) b |= 1 << i
  }
  return nearestVersion(a, b)
}

function readFormat(modules: boolean[][]): { ecc: QrEcc; mask: number } | null {
  const size = modules.length
  const at = (x: number, y: number) => (modules[y]![x] ? 1 : 0)
  let a = 0
  let b = 0
  const first: [number, number][] = [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]]
  first.forEach(([x, y], i) => (a |= at(x, y) << i))
  for (let i = 0; i < 8; i++) b |= at(size - 1 - i, 8) << i
  for (let i = 8; i < 15; i++) b |= at(8, size - 15 + i) << i
  return nearestFormat(a, b)
}

/* ---- Codewords and segments ---- */

/** Undo the interleaving: the data codewords of every block after correction, or null. */
function correctBlocks(codewords: readonly number[], version: number, ecc: QrEcc): { data: number[]; corrected: number } | null {
  const { blocks, eccPerBlock, raw } = qrBlocks(version, ecc)
  const short = blocks - (raw % blocks)
  const shortLen = Math.floor(raw / blocks)
  const lengths = Array.from({ length: blocks }, (_, j) => shortLen + (j < short ? 0 : 1))
  const split: number[][] = lengths.map(() => [])
  let k = 0
  for (let i = 0; i < shortLen + 1; i++) {
    for (let j = 0; j < blocks; j++) {
      if (i === shortLen - eccPerBlock && j < short) continue
      if (i >= lengths[j]! + (j < short ? 1 : 0)) continue
      split[j]!.push(codewords[k++]!)
    }
  }
  const data: number[] = []
  let corrected = 0
  for (const block of split) {
    const fixed = rsDecode(block, eccPerBlock)
    if (!fixed) return null
    corrected += fixed.corrected
    data.push(...fixed.data.slice(0, block.length - eccPerBlock))
  }
  return { data, corrected }
}

const ALNUM = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:"

/** The payload bytes of the data codewords (every segment, in order), or null if they do not parse. */
function readSegments(data: readonly number[], version: number): Uint8Array | null {
  let pos = 0
  const total = data.length * 8
  const read = (bits: number) => {
    if (pos + bits > total) throw new RangeError("past the end")
    let v = 0
    for (let i = 0; i < bits; i++, pos++) v = (v << 1) | ((data[pos >>> 3]! >>> (7 - (pos & 7))) & 1)
    return v
  }
  const group = version < 10 ? 0 : version < 27 ? 1 : 2
  const out: number[] = []
  try {
    while (pos + 4 <= total) {
      const mode = read(4)
      if (mode === 0) break
      if (mode === 0b0111) {
        // ECI: the designator only; the bytes are read as UTF-8 or Latin-1 either way.
        const first = read(8)
        if ((first & 0xc0) === 0x80) read(8)
        else if ((first & 0xe0) === 0xc0) read(16)
        continue
      }
      if (mode === 0b0001) {
        let n = read([10, 12, 14][group]!)
        for (; n >= 3; n -= 3) out.push(...String(read(10)).padStart(3, "0").split("").map((c) => c.charCodeAt(0)))
        if (n === 2) out.push(...String(read(7)).padStart(2, "0").split("").map((c) => c.charCodeAt(0)))
        else if (n === 1) out.push(String(read(4)).charCodeAt(0))
      } else if (mode === 0b0010) {
        let n = read([9, 11, 13][group]!)
        for (; n >= 2; n -= 2) {
          const v = read(11)
          out.push(ALNUM.charCodeAt(Math.floor(v / 45)), ALNUM.charCodeAt(v % 45))
        }
        if (n === 1) out.push(ALNUM.charCodeAt(read(6)))
      } else if (mode === 0b0100) {
        const n = read([8, 16, 16][group]!)
        for (let i = 0; i < n; i++) out.push(read(8))
      } else if (mode === 0b1000) {
        // Kanji: Shift JIS pairs, kept as bytes (shown as Latin-1 if not UTF-8).
        const n = read([8, 10, 12][group]!)
        for (let i = 0; i < n; i++) {
          const v = read(13)
          const c = Math.floor(v / 0xc0) * 0x100 + (v % 0xc0)
          const sjis = c + (c < 0x1f00 ? 0x8140 : 0xc140)
          out.push(sjis >> 8, sjis & 0xff)
        }
      } else return null
    }
  } catch {
    if (!out.length) return null
  }
  return new Uint8Array(out)
}

const utf8 = new TextDecoder("utf-8", { fatal: true })
const latin1 = new TextDecoder("latin1")

/** Bytes as text: UTF-8 when they are, else Latin-1 (the standard's default). */
export function qrText(bytes: Uint8Array): string {
  try {
    return utf8.decode(bytes)
  } catch {
    return latin1.decode(bytes)
  }
}

/* The reading order per version, worked out once: a camera loop reads the same size every frame. */
const orders = new Map<number, [number, number][]>()
function dataOrder(version: number): [number, number][] {
  let order = orders.get(version)
  if (!order) orders.set(version, (order = qrDataOrder(version, qrFunctionMap(version))))
  return order
}

/** The modules of a symbol, read: the text and how it was coded, or null when it cannot be read. */
export function decodeQrMatrix(modules: boolean[][]): QrDecoded | null {
  const size = modules.length
  if (size < 21 || size > 177 || (size - 17) % 4 !== 0 || modules.some((row) => row.length !== size)) return null
  const version = (size - 17) / 4
  if (version >= 7) {
    const named = readVersion(modules)
    if (named !== null && named !== version) return null
  }
  const format = readFormat(modules)
  if (!format) return null
  const order = dataOrder(version)
  const raw = qrBlocks(version, format.ecc).raw
  const codewords = new Array<number>(raw).fill(0)
  for (let i = 0; i < raw * 8 && i < order.length; i++) {
    const [x, y] = order[i]!
    const bit = modules[y]![x]! !== qrMaskBit(format.mask, x, y)
    if (bit) codewords[i >>> 3]! |= 1 << (7 - (i & 7))
  }
  const fixed = correctBlocks(codewords, version, format.ecc)
  if (!fixed) return null
  const bytes = readSegments(fixed.data, version)
  if (!bytes) return null
  return { text: qrText(bytes), bytes, version, ecc: format.ecc, mask: format.mask, corrected: fixed.corrected }
}

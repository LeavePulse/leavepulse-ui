/*
 * A QR Code encoder (ISO/IEC 18004), small enough to read: byte mode with the
 * text as UTF-8, versions 1 to 40, the four error-correction levels and the
 * eight masks, the best one chosen by the standard's penalty rules. No canvas
 * and no network: the result is a matrix of modules, which LpQrCode draws as
 * SVG and `qrSvg()` hands to anything else (a favicon, a print sheet).
 *
 * The tables and the arithmetic below are shared with the decoder
 * (qrDecode.ts), so a code the kit draws and a code it reads agree by
 * construction, and the tests can round-trip one through the other.
 */

/** Error-correction level: roughly 7, 15, 25 and 30 % of the code can be lost and still read. */
export type QrEcc = "L" | "M" | "Q" | "H"

/** An encoded symbol: `modules[y][x]` is true where the module is dark. */
export interface QrMatrix {
  version: number
  /** Modules per side: 17 + 4 × version. */
  size: number
  ecc: QrEcc
  mask: number
  modules: boolean[][]
}

export interface QrEncodeOptions {
  /** The least error correction wanted (default "M"). */
  ecc?: QrEcc
  /** Raise the level while the data still fits the same version (default true): free robustness. */
  boostEcc?: boolean
  /** The smallest version to use (1–40, default 1). */
  minVersion?: number
  /** The largest version allowed (1–40, default 40). */
  maxVersion?: number
  /** A fixed mask (0–7); unset, the one with the lowest penalty. */
  mask?: number
}

export const QR_LEVELS: readonly QrEcc[] = ["L", "M", "Q", "H"]
/** The two format bits each level is written with. */
export const QR_FORMAT_BITS: Record<QrEcc, number> = { L: 1, M: 0, Q: 3, H: 2 }

/* Error-correction codewords per block, by level then version (index 0 unused). */
const ECC_PER_BLOCK: Record<QrEcc, readonly number[]> = {
  L: [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  M: [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
  Q: [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  H: [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
}
/* Error-correction blocks, by level then version (index 0 unused). */
const BLOCKS: Record<QrEcc, readonly number[]> = {
  L: [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
  M: [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
  Q: [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
  H: [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
}

/** The block layout of a version and level. */
export function qrBlocks(version: number, ecc: QrEcc): { blocks: number; eccPerBlock: number; raw: number; data: number } {
  const raw = Math.floor(qrRawModules(version) / 8)
  const blocks = BLOCKS[ecc][version]!
  const eccPerBlock = ECC_PER_BLOCK[ecc][version]!
  return { blocks, eccPerBlock, raw, data: raw - blocks * eccPerBlock }
}

/** Modules left for data and error correction once the function patterns are drawn. */
export function qrRawModules(version: number): number {
  let n = (16 * version + 128) * version + 64
  if (version >= 2) {
    const align = Math.floor(version / 7) + 2
    n -= (25 * align - 10) * align - 55
    if (version >= 7) n -= 36
  }
  return n
}

/** Centres of the alignment patterns along one axis. */
export function qrAlignment(version: number): number[] {
  if (version === 1) return []
  const count = Math.floor(version / 7) + 2
  const size = version * 4 + 17
  const step = version === 32 ? 26 : Math.ceil((version * 4 + 4) / (count * 2 - 2)) * 2
  const out = [6]
  for (let pos = size - 7; out.length < count; pos -= step) out.splice(1, 0, pos)
  return out
}

/** The 15 format bits (level and mask, BCH-protected, masked). */
export function qrFormatBits(ecc: QrEcc, mask: number): number {
  const data = (QR_FORMAT_BITS[ecc] << 3) | mask
  let rem = data
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537)
  return ((data << 10) | rem) ^ 0x5412
}

/** The 18 version bits (versions 7 and up). */
export function qrVersionBits(version: number): number {
  let rem = version
  for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25)
  return (version << 12) | rem
}

/* ---- GF(256) and Reed-Solomon, generator polynomial over 0x11D ---- */

const EXP = new Uint8Array(512)
const LOG = new Uint8Array(256)
{
  let x = 1
  for (let i = 0; i < 255; i++) {
    EXP[i] = x
    LOG[x] = i
    x <<= 1
    if (x & 0x100) x ^= 0x11d
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]!
}

export function gfMul(a: number, b: number): number {
  return a === 0 || b === 0 ? 0 : EXP[LOG[a]! + LOG[b]!]!
}
export function gfDiv(a: number, b: number): number {
  if (b === 0) throw new RangeError("division by zero in GF(256)")
  return a === 0 ? 0 : EXP[(LOG[a]! + 255 - LOG[b]!) % 255]!
}
export function gfPow2(n: number): number {
  return EXP[((n % 255) + 255) % 255]!
}

/** The generator polynomial of `degree`, highest term implied, coefficients from the next one down. */
function rsDivisor(degree: number): number[] {
  const out = new Array<number>(degree).fill(0)
  out[degree - 1] = 1
  let root = 1
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      out[j] = gfMul(out[j]!, root)
      if (j + 1 < degree) out[j] ^= out[j + 1]!
    }
    root = gfMul(root, 2)
  }
  return out
}

/** The `degree` error-correction codewords for `data`. */
export function rsEncode(data: readonly number[], degree: number): number[] {
  const divisor = rsDivisor(degree)
  const out = new Array<number>(degree).fill(0)
  for (const byte of data) {
    const factor = byte ^ out.shift()!
    out.push(0)
    for (let i = 0; i < degree; i++) out[i] ^= gfMul(divisor[i]!, factor)
  }
  return out
}

/* ---- Data: byte mode, UTF-8 ---- */

/** Bits of the character count in byte mode. */
export function qrCountBits(version: number): number {
  return version < 10 ? 8 : 16
}

/** Whether `bytes` fit a version at a level (mode, count, data). */
function fits(bytes: number, version: number, ecc: QrEcc): boolean {
  return 4 + qrCountBits(version) + bytes * 8 <= qrBlocks(version, ecc).data * 8
}

/** The data codewords: mode, count, bytes, terminator and the 0xEC/0x11 padding. */
function dataCodewords(bytes: Uint8Array, version: number, ecc: QrEcc): number[] {
  const capacity = qrBlocks(version, ecc).data * 8
  const bits: number[] = []
  const put = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1)
  }
  put(0b0100, 4)
  put(bytes.length, qrCountBits(version))
  for (const b of bytes) put(b, 8)
  put(0, Math.min(4, capacity - bits.length))
  put(0, (8 - (bits.length % 8)) % 8)
  for (let pad = 0xec; bits.length < capacity; pad ^= 0xec ^ 0x11) put(pad, 8)
  const out: number[] = []
  for (let i = 0; i < bits.length; i += 8) out.push(bits.slice(i, i + 8).reduce((acc, bit) => (acc << 1) | bit, 0))
  return out
}

/** Split the data into blocks, add each block's error correction and interleave them. */
function interleave(data: readonly number[], version: number, ecc: QrEcc): number[] {
  const { blocks, eccPerBlock, raw } = qrBlocks(version, ecc)
  const short = blocks - (raw % blocks)
  const shortLen = Math.floor(raw / blocks)
  const all: number[][] = []
  for (let i = 0, k = 0; i < blocks; i++) {
    const dat = data.slice(k, k + shortLen - eccPerBlock + (i < short ? 0 : 1))
    k += dat.length
    const check = rsEncode(dat, eccPerBlock)
    if (i < short) dat.push(0)
    all.push([...dat, ...check])
  }
  const out: number[] = []
  for (let i = 0; i < all[0]!.length; i++) {
    for (let j = 0; j < all.length; j++) if (i !== shortLen - eccPerBlock || j >= short) out.push(all[j]![i]!)
  }
  return out
}

/* ---- The matrix ---- */

/** Whether mask `mask` flips the module at (x, y). */
export function qrMaskBit(mask: number, x: number, y: number): boolean {
  switch (mask) {
    case 0: return (x + y) % 2 === 0
    case 1: return y % 2 === 0
    case 2: return x % 3 === 0
    case 3: return (x + y) % 3 === 0
    case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0
    case 5: return ((x * y) % 2) + ((x * y) % 3) === 0
    case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0
    default: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0
  }
}

/**
 * Which modules belong to the function patterns (finders, separators, timing,
 * alignment, format and version areas, the dark module) for a version.
 */
export function qrFunctionMap(version: number): boolean[][] {
  const size = version * 4 + 17
  const map = Array.from({ length: size }, () => new Array<boolean>(size).fill(false))
  const mark = (x: number, y: number) => {
    if (x >= 0 && y >= 0 && x < size && y < size) map[y]![x] = true
  }
  for (let i = 0; i < size; i++) {
    mark(6, i)
    mark(i, 6)
  }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]] as const) {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) mark(cx + dx, cy + dy)
  }
  const align = qrAlignment(version)
  const last = align.length - 1
  for (let i = 0; i <= last; i++) {
    for (let j = 0; j <= last; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) continue
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) mark(align[i]! + dx, align[j]! + dy)
    }
  }
  for (let i = 0; i < 9; i++) {
    mark(8, i)
    mark(i, 8)
  }
  for (let i = 0; i < 8; i++) {
    mark(size - 1 - i, 8)
    mark(8, size - 1 - i)
  }
  if (version >= 7) {
    for (let i = 0; i < 18; i++) {
      mark(size - 11 + (i % 3), Math.floor(i / 3))
      mark(Math.floor(i / 3), size - 11 + (i % 3))
    }
  }
  return map
}

/** The data modules in reading order: the two-column zigzag from the bottom right. */
export function qrDataOrder(version: number, functions: boolean[][]): [number, number][] {
  const size = version * 4 + 17
  const out: [number, number][] = []
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j
        const up = ((right + 1) & 2) === 0
        const y = up ? size - 1 - vert : vert
        if (!functions[y]![x]) out.push([x, y])
      }
    }
  }
  return out
}

/** The function patterns, drawn dark and light (format and version areas left for later). */
function drawFunctions(version: number, modules: boolean[][]) {
  const size = modules.length
  const set = (x: number, y: number, dark: boolean) => {
    if (x >= 0 && y >= 0 && x < size && y < size) modules[y]![x] = dark
  }
  for (let i = 0; i < size; i++) {
    set(6, i, i % 2 === 0)
    set(i, 6, i % 2 === 0)
  }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]] as const) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy))
        set(cx + dx, cy + dy, d !== 2 && d !== 4)
      }
    }
  }
  const align = qrAlignment(version)
  const last = align.length - 1
  for (let i = 0; i <= last; i++) {
    for (let j = 0; j <= last; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) continue
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) set(align[i]! + dx, align[j]! + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
      }
    }
  }
  if (version >= 7) {
    const bits = qrVersionBits(version)
    for (let i = 0; i < 18; i++) {
      const dark = ((bits >>> i) & 1) === 1
      const a = size - 11 + (i % 3)
      const b = Math.floor(i / 3)
      set(a, b, dark)
      set(b, a, dark)
    }
  }
}

/** Both copies of the format bits, and the dark module beside the bottom-left finder. */
export function qrDrawFormat(modules: boolean[][], ecc: QrEcc, mask: number) {
  const size = modules.length
  const bits = qrFormatBits(ecc, mask)
  const bit = (i: number) => ((bits >>> i) & 1) === 1
  const set = (x: number, y: number, dark: boolean) => (modules[y]![x] = dark)
  for (let i = 0; i <= 5; i++) set(8, i, bit(i))
  set(8, 7, bit(6))
  set(8, 8, bit(7))
  set(7, 8, bit(8))
  for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i))
  for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i))
  for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i))
  set(8, size - 8, true)
}

/* ---- Choosing the mask ---- */

/** The standard's penalty score (lower reads better): runs, blocks, finder look-alikes, balance. */
export function qrPenalty(modules: boolean[][]): number {
  const size = modules.length
  let score = 0
  const at = (x: number, y: number, horizontal: boolean) => (horizontal ? modules[y]![x]! : modules[x]![y]!)
  const finder = [true, false, true, true, true, false, true]
  for (const horizontal of [true, false]) {
    for (let y = 0; y < size; y++) {
      let run = 1
      for (let x = 1; x <= size; x++) {
        if (x < size && at(x, y, horizontal) === at(x - 1, y, horizontal)) run++
        else {
          if (run >= 5) score += 3 + run - 5
          run = 1
        }
      }
      // 1:1:3:1:1 with four light modules on either side; outside the symbol counts as light.
      const light = (x: number) => x < 0 || x >= size || !at(x, y, horizontal)
      for (let x = 0; x + 7 <= size; x++) {
        if (!finder.every((dark, i) => at(x + i, y, horizontal) === dark)) continue
        const before = [1, 2, 3, 4].every((d) => light(x - d))
        const after = [0, 1, 2, 3].every((d) => light(x + 7 + d))
        if (before || after) score += 40
      }
    }
  }
  let dark = 0
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (modules[y]![x]) dark++
      if (x + 1 < size && y + 1 < size) {
        const c = modules[y]![x]
        if (c === modules[y]![x + 1] && c === modules[y + 1]![x] && c === modules[y + 1]![x + 1]) score += 3
      }
    }
  }
  const total = size * size
  score += (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10
  return score
}

/* ---- Encoding ---- */

const utf8 = new TextEncoder()

/** The bytes a string is encoded as (UTF-8). */
export function qrBytes(text: string): Uint8Array {
  return utf8.encode(text)
}

/** The smallest version holding `bytes` at `ecc`, within the bounds; null if none does. */
export function qrFitVersion(bytes: number, ecc: QrEcc, minVersion = 1, maxVersion = 40): number | null {
  for (let v = Math.max(1, minVersion); v <= Math.min(40, maxVersion); v++) if (fits(bytes, v, ecc)) return v
  return null
}

/** The most bytes a version holds at a level. */
export function qrCapacity(version: number, ecc: QrEcc): number {
  return Math.floor((qrBlocks(version, ecc).data * 8 - 4 - qrCountBits(version)) / 8)
}

/**
 * Encode `text` (as UTF-8, byte mode). Throws a RangeError when it does not
 * fit version 40 (or `maxVersion`) at the requested level.
 */
export function encodeQr(text: string | Uint8Array, options: QrEncodeOptions = {}): QrMatrix {
  const bytes = typeof text === "string" ? qrBytes(text) : text
  let ecc = options.ecc ?? "M"
  const version = qrFitVersion(bytes.length, ecc, options.minVersion, options.maxVersion)
  if (version == null) throw new RangeError(`QR: ${bytes.length} bytes do not fit at level ${ecc}`)
  if (options.boostEcc !== false) {
    for (const level of QR_LEVELS.slice(QR_LEVELS.indexOf(ecc) + 1)) if (fits(bytes.length, version, level)) ecc = level
  }
  const codewords = interleave(dataCodewords(bytes, version, ecc), version, ecc)
  const size = version * 4 + 17
  const base = Array.from({ length: size }, () => new Array<boolean>(size).fill(false))
  drawFunctions(version, base)
  const functions = qrFunctionMap(version)
  const order = qrDataOrder(version, functions)
  for (let i = 0; i < order.length && i < codewords.length * 8; i++) {
    const [x, y] = order[i]!
    base[y]![x] = ((codewords[i >>> 3]! >>> (7 - (i & 7))) & 1) === 1
  }
  const masked = (mask: number) => {
    const m = base.map((row) => row.slice())
    for (const [x, y] of order) if (qrMaskBit(mask, x, y)) m[y]![x] = !m[y]![x]
    qrDrawFormat(m, ecc, mask)
    return m
  }
  let best = options.mask
  let modules: boolean[][]
  if (best != null && best >= 0 && best <= 7) modules = masked(best)
  else {
    let lowest = Infinity
    modules = base
    for (let mask = 0; mask < 8; mask++) {
      const m = masked(mask)
      const score = qrPenalty(m)
      if (score < lowest) {
        lowest = score
        best = mask
        modules = m
      }
    }
  }
  return { version, size, ecc, mask: best!, modules }
}

/* ---- Drawing ---- */

/**
 * The dark modules as one SVG path, a rectangle per horizontal run, offset by
 * `margin` modules (the quiet zone). Cells whose `skip(x, y)` is true are left
 * out (the area under a logo). Draw it with `shape-rendering="crispEdges"` in a
 * viewBox of `size + 2 × margin`.
 */
export function qrPath(modules: boolean[][], margin = 0, skip?: (x: number, y: number) => boolean): string {
  const parts: string[] = []
  for (let y = 0; y < modules.length; y++) {
    const row = modules[y]!
    for (let x = 0; x < row.length; ) {
      if (!row[x] || skip?.(x, y)) {
        x++
        continue
      }
      let end = x + 1
      while (end < row.length && row[end] && !skip?.(end, y)) end++
      parts.push(`M${x + margin} ${y + margin}h${end - x}v1h${x - end}z`)
      x = end
    }
  }
  return parts.join("")
}

export interface QrSvgOptions extends QrEncodeOptions {
  /** Quiet zone in modules (default 4, the standard's). */
  margin?: number
  /** Colour of the dark modules (default black). */
  dark?: string
  /** Colour behind them (default white); "none" leaves it transparent. */
  light?: string
  /** Rendered width and height in px (default: the viewBox, one px per module). */
  size?: number
}

/** A standalone SVG document for `text`: a download, a print sheet, an <img src>. */
export function qrSvg(text: string, options: QrSvgOptions = {}): string {
  const qr = encodeQr(text, options)
  const margin = options.margin ?? 4
  const view = qr.size + margin * 2
  const px = options.size ?? view
  const light = options.light ?? "#fff"
  const back = light === "none" ? "" : `<rect width="${view}" height="${view}" fill="${light}"/>`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${view} ${view}" shape-rendering="crispEdges">${back}<path fill="${options.dark ?? "#000"}" d="${qrPath(qr.modules, margin)}"/></svg>`
}

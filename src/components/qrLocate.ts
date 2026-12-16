/*
 * Finding a QR code in pixels: a camera frame, a screenshot, a canvas. The
 * steps are the usual ones, kept small:
 *
 * 1. Binarize against the local mean (an integral image), so a shadow across
 *    the code or a bright screen in a dim room still splits into dark and light.
 * 2. Find the three finder patterns: rows whose runs go dark-light-dark-light-dark
 *    in 1:1:3:1:1, confirmed by the same ratio down the column and across again.
 * 3. Pick the three that make the code's right-angled corner and name them.
 * 4. Estimate the size, look for the bottom-right alignment pattern, and map
 *    module coordinates to pixels with a perspective transform.
 * 5. Sample every module and hand the matrix to decodeQrMatrix; on failure try
 *    the neighbouring sizes, the mirror image and the negative.
 *
 * The result carries the code's four corners in the image, for an overlay that
 * locks onto it.
 */
import { decodeQrMatrix, readVersion, type QrDecoded } from "./qrDecode"

export interface QrPoint {
  x: number
  y: number
}

/** Pixels as ImageData has them: RGBA, row by row. */
export interface QrPixels {
  data: Uint8ClampedArray | Uint8Array
  width: number
  height: number
}

export interface QrFound extends QrDecoded {
  /** The symbol's corners in the image: top left, top right, bottom right, bottom left (as the code is read). */
  corners: [QrPoint, QrPoint, QrPoint, QrPoint]
}

/* ---- 1. Binarize ---- */

/** Summed-area table of `values` (w × h), one row and column of zeros in front. */
function integral(values: Uint8Array, w: number, h: number): Uint32Array {
  const out = new Uint32Array((w + 1) * (h + 1))
  for (let y = 0; y < h; y++) {
    let row = 0
    for (let x = 0; x < w; x++) {
      row += values[y * w + x]!
      out[(y + 1) * (w + 1) + x + 1] = out[y * (w + 1) + x + 1]! + row
    }
  }
  return out
}

/** The mean of `table` over the window of radius r around every pixel, clipped at the edges. */
function boxMean(table: Uint32Array, w: number, h: number, r: number, each: (i: number, mean: number) => void) {
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r)
    const y1 = Math.min(h, y + r + 1)
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r)
      const x1 = Math.min(w, x + r + 1)
      const sum = table[y1 * (w + 1) + x1]! - table[y0 * (w + 1) + x1]! - table[y1 * (w + 1) + x0]! + table[y0 * (w + 1) + x0]!
      each(y * w + x, sum / ((x1 - x0) * (y1 - y0)))
    }
  }
}

/**
 * Dark (1) or light (0) per pixel, against the mean of a window around it.
 * The grey is smoothed over 3×3 first: sensor noise and JPEG speckle would
 * otherwise split the runs the finder search counts.
 */
export function binarize(image: QrPixels, invert = false): Uint8Array {
  const { width: w, height: h, data } = image
  const raw = new Uint8Array(w * h)
  for (let i = 0, p = 0; i < raw.length; i++, p += 4) raw[i] = (data[p]! * 77 + data[p + 1]! * 150 + data[p + 2]! * 29) >> 8
  const gray = new Uint8Array(w * h)
  boxMean(integral(raw, w, h), w, h, 1, (i, mean) => (gray[i] = mean))
  const out = new Uint8Array(w * h)
  const flip = invert ? 1 : 0
  // A flat area (the quiet zone, a plain wall) is light unless clearly darker than its surroundings.
  boxMean(integral(gray, w, h), w, h, Math.max(7, Math.floor(Math.min(w, h) / 16)), (i, mean) => {
    out[i] = (gray[i]! < Math.min(mean - 6, mean * 0.92) ? 1 : 0) ^ flip
  })
  return out
}

/* ---- 2. Finder patterns ---- */

interface Candidate extends QrPoint {
  module: number
  hits: number
}

/** Whether five runs read 1:1:3:1:1, within the tolerance a tilted photo needs. */
function finderRatio(runs: readonly number[]): boolean {
  const total = runs.reduce((a, b) => a + b, 0)
  if (total < 7) return false
  const unit = total / 7
  const slack = unit * 0.7
  return (
    Math.abs(unit - runs[0]!) < slack &&
    Math.abs(unit - runs[1]!) < slack &&
    Math.abs(unit * 3 - runs[2]!) < slack * 3 &&
    Math.abs(unit - runs[3]!) < slack &&
    Math.abs(unit - runs[4]!) < slack
  )
}

/** Runs of the pattern along a line through (cx, cy) in direction (dx, dy); its centre offset and size, or null. */
function crossCheck(bits: Uint8Array, w: number, h: number, cx: number, cy: number, dx: number, dy: number, maxRun: number): { center: number; total: number } | null {
  const at = (t: number) => {
    const x = Math.round(cx + dx * t)
    const y = Math.round(cy + dy * t)
    return x < 0 || y < 0 || x >= w || y >= h ? -1 : bits[y * w + x]!
  }
  if (at(0) !== 1) return null
  const runs = [0, 0, 0, 0, 0]
  let t = 0
  while (at(t) === 1 && runs[2]! <= maxRun * 3) runs[2]!++, t--
  while (at(t) === 0 && runs[1]! <= maxRun) runs[1]!++, t--
  while (at(t) === 1 && runs[0]! <= maxRun) runs[0]!++, t--
  const start = t + 1
  t = 1
  while (at(t) === 1 && runs[2]! <= maxRun * 3) runs[2]!++, t++
  while (at(t) === 0 && runs[3]! <= maxRun) runs[3]!++, t++
  while (at(t) === 1 && runs[4]! <= maxRun) runs[4]!++, t++
  if (runs.some((r) => r === 0) || !finderRatio(runs)) return null
  const total = runs.reduce((a, b) => a + b, 0)
  // The middle of the centre run, from where the line starts.
  const center = start + runs[0]! + runs[1]! + runs[2]! / 2 - 0.5
  return { center, total }
}

/** Every finder pattern in the binarized image, merged and counted. */
export function findFinders(bits: Uint8Array, w: number, h: number): Candidate[] {
  const found: Candidate[] = []
  const step = Math.max(1, Math.floor(h / 300))
  for (let y = 0; y < h; y += step) {
    // The row as runs: starts and lengths, alternating colours.
    const starts: number[] = []
    const lengths: number[] = []
    const colours: number[] = []
    for (let x = 0; x < w; x++) {
      const c = bits[y * w + x]!
      if (colours.length && colours[colours.length - 1] === c) lengths[lengths.length - 1]!++
      else {
        starts.push(x)
        lengths.push(1)
        colours.push(c)
      }
    }
    for (let i = 0; i + 4 < lengths.length; i++) {
      if (colours[i] !== 1) continue
      const runs = lengths.slice(i, i + 5)
      if (!finderRatio(runs)) continue
      const total = runs.reduce((a, b) => a + b, 0)
      const cx = starts[i + 2]! + runs[2]! / 2 - 0.5
      const v = crossCheck(bits, w, h, cx, y, 0, 1, total)
      if (!v) continue
      const cy = y + v.center
      const across = crossCheck(bits, w, h, cx, cy, 1, 0, total)
      if (!across) continue
      const fx = cx + across.center
      const module = (total + v.total + across.total) / 21
      const near = found.find((c) => Math.hypot(c.x - fx, c.y - cy) < Math.max(c.module, module) * 3.5 && Math.abs(c.module - module) < Math.max(c.module, module) * 0.6)
      if (near) {
        near.x = (near.x * near.hits + fx) / (near.hits + 1)
        near.y = (near.y * near.hits + cy) / (near.hits + 1)
        near.module = (near.module * near.hits + module) / (near.hits + 1)
        near.hits++
      } else found.push({ x: fx, y: cy, module, hits: 1 })
    }
  }
  return found
}

/* ---- 3. The three corners ---- */

const dist = (a: QrPoint, b: QrPoint) => Math.hypot(a.x - b.x, a.y - b.y)

type Corner = { tl: Candidate; tr: Candidate; bl: Candidate }

/** Triples of finders that could be the code's corner, named, the likeliest first. */
export function rankCorners(found: readonly Candidate[]): Corner[] {
  const pool = [...found].sort((a, b) => b.hits - a.hits).slice(0, 12)
  const out: { corner: Corner; score: number }[] = []
  for (let i = 0; i < pool.length; i++) {
    for (let j = i + 1; j < pool.length; j++) {
      for (let k = j + 1; k < pool.length; k++) {
        const p = [pool[i]!, pool[j]!, pool[k]!]
        const modules = p.map((c) => c.module)
        if (Math.max(...modules) / Math.min(...modules) > 1.7) continue
        // The corner is the point opposite the longest side.
        const sides = [dist(p[1]!, p[2]!), dist(p[0]!, p[2]!), dist(p[0]!, p[1]!)]
        const corner = sides.indexOf(Math.max(...sides))
        const tl = p[corner]!
        let [b, c] = p.filter((_, n) => n !== corner) as [Candidate, Candidate]
        const ab = dist(tl, b)
        const ac = dist(tl, c)
        const unit = (tl.module + b.module + c.module) / 3
        if (Math.min(ab, ac) / unit < 12) continue
        const legs = Math.abs(ab - ac) / Math.max(ab, ac)
        const hyp = Math.abs(sides[corner]! - Math.hypot(ab, ac)) / sides[corner]!
        if (legs > 0.35 || hyp > 0.25) continue
        if ((b.x - tl.x) * (c.y - tl.y) - (b.y - tl.y) * (c.x - tl.x) < 0) [b, c] = [c, b]
        // Real finders are crossed by many rows; a look-alike in the data by a few.
        const hits = Math.min(tl.hits, b.hits, c.hits)
        out.push({ corner: { tl, tr: b, bl: c }, score: legs + hyp * 2 - Math.log2(1 + hits) * 0.15 })
      }
    }
  }
  return out.sort((a, b) => a.score - b.score).map((o) => o.corner)
}

/* ---- 4. Geometry ---- */

/** A 3×3 projective map, row-vector convention: [x y w] = [u v 1] · M. */
type Matrix = [number, number, number, number, number, number, number, number, number]

function squareToQuad(q: readonly QrPoint[]): Matrix {
  const [p0, p1, p2, p3] = q as [QrPoint, QrPoint, QrPoint, QrPoint]
  const dx3 = p0.x - p1.x + p2.x - p3.x
  const dy3 = p0.y - p1.y + p2.y - p3.y
  if (Math.abs(dx3) < 1e-9 && Math.abs(dy3) < 1e-9) {
    return [p1.x - p0.x, p1.y - p0.y, 0, p2.x - p1.x, p2.y - p1.y, 0, p0.x, p0.y, 1]
  }
  const dx1 = p1.x - p2.x
  const dx2 = p3.x - p2.x
  const dy1 = p1.y - p2.y
  const dy2 = p3.y - p2.y
  const den = dx1 * dy2 - dx2 * dy1
  const a13 = (dx3 * dy2 - dx2 * dy3) / den
  const a23 = (dx1 * dy3 - dx3 * dy1) / den
  return [p1.x - p0.x + a13 * p1.x, p1.y - p0.y + a13 * p1.y, a13, p3.x - p0.x + a23 * p3.x, p3.y - p0.y + a23 * p3.y, a23, p0.x, p0.y, 1]
}

function adjugate(m: Matrix): Matrix {
  const [a, b, c, d, e, f, g, h, i] = m
  return [e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d]
}

function times(m: Matrix, n: Matrix): Matrix {
  const out = new Array<number>(9).fill(0) as Matrix
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) out[r * 3 + c] += m[r * 3 + k]! * n[k * 3 + c]!
  return out
}

/** The map taking the quad `from` onto the quad `to` (each four points in order). */
export function perspective(from: readonly QrPoint[], to: readonly QrPoint[]): (p: QrPoint) => QrPoint {
  const m = times(adjugate(squareToQuad(from)), squareToQuad(to))
  return ({ x, y }) => {
    const w = m[2] * x + m[5] * y + m[8]
    return { x: (m[0] * x + m[3] * y + m[6]) / w, y: (m[1] * x + m[4] * y + m[7]) / w }
  }
}

/** Alignment patterns near `guess`, the nearest first: a dark module ringed by light, then dark. */
export function findAlignment(bits: Uint8Array, w: number, h: number, guess: QrPoint, module: number): QrPoint[] {
  const radius = Math.ceil(module * 7)
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : bits[y * w + x]!)
  const runAt = (x: number, y: number, dx: number, dy: number) => {
    // Centre run, then the light ring on both sides, then dark again.
    let a = 0
    while (at(x - dx * (a + 1), y - dy * (a + 1)) === 1 && a < module * 2) a++
    let b = 0
    while (at(x + dx * (b + 1), y + dy * (b + 1)) === 1 && b < module * 2) b++
    const core = a + b + 1
    if (core < module * 0.4 || core > module * 1.8) return null
    let la = 0
    while (at(x - dx * (a + 1 + la), y - dy * (a + 1 + la)) === 0 && la < module * 2) la++
    let lb = 0
    while (at(x + dx * (b + 1 + lb), y + dy * (b + 1 + lb)) === 0 && lb < module * 2) lb++
    if (la < module * 0.4 || lb < module * 0.4 || la > module * 1.8 || lb > module * 1.8) return null
    if (at(x - dx * (a + 1 + la), y - dy * (a + 1 + la)) !== 1 || at(x + dx * (b + 1 + lb), y + dy * (b + 1 + lb)) !== 1) return null
    return (b - a) / 2
  }
  /* The whole 5×5 pattern: light one module out all round, dark two modules out. */
  /* Tried at a few module sizes: under perspective the far corner's modules are smaller than the finders'. */
  const ringed = (c: QrPoint) =>
    [1, 0.85, 0.7, 1.15].some((f) => {
      const m = module * f
      let hits = 0
      for (let k = 0; k < 8; k++) {
        const ux = [1, 1, 0, -1, -1, -1, 0, 1][k]!
        const uy = [0, 1, 1, 1, 0, -1, -1, -1][k]!
        if (at(Math.round(c.x + ux * m), Math.round(c.y + uy * m)) === 0) hits++
        if (at(Math.round(c.x + ux * m * 2), Math.round(c.y + uy * m * 2)) === 1) hits++
      }
      return hits >= 14
    })
  const out: (QrPoint & { d: number })[] = []
  for (let y = Math.max(0, Math.round(guess.y - radius)); y <= Math.min(h - 1, guess.y + radius); y++) {
    for (let x = Math.max(0, Math.round(guess.x - radius)); x <= Math.min(w - 1, guess.x + radius); x++) {
      if (at(x, y) !== 1) continue
      const ox = runAt(x, y, 1, 0)
      if (ox === null) continue
      const oy = runAt(x, y, 0, 1)
      if (oy === null) continue
      const centre = { x: x + ox, y: y + oy }
      if (!ringed(centre)) continue
      // One entry per pattern: the pixels of one centre module all find it.
      if (out.some((p) => Math.hypot(p.x - centre.x, p.y - centre.y) < module)) continue
      out.push({ ...centre, d: Math.hypot(centre.x - guess.x, centre.y - guess.y) })
    }
  }
  return out.sort((a, b) => a.d - b.d).slice(0, 4)
}

/* ---- 5. Sampling and reading ---- */

/** The module grid of a `size`-module symbol under `map`, each module the majority of five samples. */
export function sample(bits: Uint8Array, w: number, h: number, size: number, map: (p: QrPoint) => QrPoint): boolean[][] {
  const offsets = [[0.5, 0.5], [0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7]] as const
  const grid: boolean[][] = []
  for (let y = 0; y < size; y++) {
    const row: boolean[] = []
    for (let x = 0; x < size; x++) {
      let dark = 0
      for (const [ox, oy] of offsets) {
        const p = map({ x: x + ox, y: y + oy })
        const px = Math.floor(p.x)
        const py = Math.floor(p.y)
        if (px >= 0 && py >= 0 && px < w && py < h && bits[py * w + px] === 1) dark++
      }
      row.push(dark >= 3)
    }
    grid.push(row)
  }
  return grid
}

const transpose = (m: boolean[][]) => m.map((row, y) => row.map((_, x) => m[x]![y]!))

function readAt(bits: Uint8Array, w: number, h: number, corner: Corner): QrFound | null {
  const { tl, tr, bl } = corner
  const module = (tl.module + tr.module + bl.module) / 3
  const across = (dist(tl, tr) + dist(tl, bl)) / 2 / module + 7
  const estimate = Math.round((across - 17) / 4)
  const tried = new Set<number>()
  for (const version of [estimate, estimate - 1, estimate + 1, estimate - 2, estimate + 2]) {
    if (version < 1 || version > 40 || tried.has(version)) continue
    tried.add(version)
    const size = version * 4 + 17
    const span = size - 7
    // Where the bottom-right alignment pattern (or the corner a finder would have) sits.
    const s = (span - 3) / span
    const guess = { x: tl.x + (tr.x - tl.x) * s + (bl.x - tl.x) * s, y: tl.y + (tr.y - tl.y) * s + (bl.y - tl.y) * s }
    const aligns = version >= 2 ? findAlignment(bits, w, h, guess, module) : []
    const fourths: [QrPoint, QrPoint][] = [
      ...aligns.map((p): [QrPoint, QrPoint] => [{ x: size - 6.5, y: size - 6.5 }, p]),
      [{ x: size - 3.5, y: size - 3.5 }, { x: tr.x + bl.x - tl.x, y: tr.y + bl.y - tl.y }],
    ]
    for (const [inModules, inImage] of fourths) {
      const map = perspective([{ x: 3.5, y: 3.5 }, { x: size - 3.5, y: 3.5 }, inModules, { x: 3.5, y: size - 3.5 }], [tl, tr, inImage, bl])
      const found = readGrid(bits, w, h, size, version, map)
      if (found) return found
    }
  }
  return null
}

/** Sample the grid under `map` and read it, as drawn or mirrored. */
function readGrid(bits: Uint8Array, w: number, h: number, size: number, version: number, map: (p: QrPoint) => QrPoint): QrFound | null {
  const grid = sample(bits, w, h, size, map)
  const named = version >= 7 ? readVersion(grid) : version
  if (named !== null && named !== version) return null
  for (const flip of [false, true]) {
    const decoded = decodeQrMatrix(flip ? transpose(grid) : grid)
    if (!decoded) continue
    const c = [map({ x: 0, y: 0 }), map({ x: size, y: 0 }), map({ x: size, y: size }), map({ x: 0, y: size })]
    const corners = (flip ? [c[0], c[3], c[2], c[1]] : c) as QrFound["corners"]
    return { ...decoded, corners }
  }
  return null
}

/**
 * Find and read a QR code in an image (RGBA pixels, as a canvas's
 * `getImageData` gives them). Returns the text, how it was coded and the
 * code's corners in the image, or null. `negative` also tries light modules
 * on a dark ground ("also", the default), never does, or only does: a camera
 * loop can alternate the two to halve the work per frame. A 480×360 frame
 * takes about 10 ms; scale bigger frames down first.
 */
export function decodeQrImage(image: QrPixels, options: { negative?: "also" | "never" | "only" } = {}): QrFound | null {
  const { width: w, height: h } = image
  const negative = options.negative ?? "also"
  for (const invert of negative === "only" ? [true] : negative === "never" ? [false] : [false, true]) {
    const bits = binarize(image, invert)
    const finders = findFinders(bits, w, h)
    if (finders.length < 3) continue
    for (const corner of rankCorners(finders).slice(0, 6)) {
      const found = readAt(bits, w, h, corner)
      if (found) return found
    }
  }
  return null
}

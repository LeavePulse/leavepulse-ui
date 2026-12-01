/*
 * The refraction map of a pane of liquid glass: for every pixel of a rounded
 * rectangle, how far the page behind it is pulled, encoded as an image an SVG
 * feDisplacementMap reads (red = x, green = y, 128 = no shift).
 *
 * Inside a bevel along the rim the glass is curved: the pull grows toward the
 * edge as (1 − t)^2.4 (t = 0 at the rim, 1 past the bevel) and points along
 * the rim's normal, outward, so what lies just outside the pane is gathered
 * in, as a real lens does at its edge. The middle is flat and shows the page
 * as it is. The bevel is min(r, max(22px, 0.36·r)).
 */
export interface GlassMap {
  url: string
  /** The largest pull in px the map encodes at full strength (feDisplacementMap's scale). */
  reach: number
}

/** Signed distance (negative inside) from a point to a rounded rectangle centred on 0, with its gradient. */
function roundedBox(px: number, py: number, hw: number, hh: number, r: number): { d: number; nx: number; ny: number } {
  const qx = Math.abs(px) - (hw - r)
  const qy = Math.abs(py) - (hh - r)
  const ox = Math.max(qx, 0)
  const oy = Math.max(qy, 0)
  const outside = Math.hypot(ox, oy)
  const d = outside + Math.min(Math.max(qx, qy), 0) - r
  let nx: number
  let ny: number
  if (outside > 0) {
    nx = ox / outside
    ny = oy / outside
  } else if (qx > qy) {
    nx = 1
    ny = 0
  } else {
    nx = 0
    ny = 1
  }
  return { d, nx: nx * Math.sign(px || 1), ny: ny * Math.sign(py || 1) }
}

/**
 * Draws the map for a pane `width`×`height` with corner `radius` (px), at a
 * reduced resolution (the displacement is smooth, and the image is scaled by
 * the filter). `doc` supplies the canvas, so it works in an LpFrame.
 */
export function glassMap(doc: Document, width: number, height: number, radius: number, scale = 0.5): GlassMap | null {
  const w = Math.max(2, Math.round(width * scale))
  const h = Math.max(2, Math.round(height * scale))
  const canvas = doc.createElement("canvas")
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext("2d")
  if (!ctx) return null
  const r = Math.min(radius, width / 2, height / 2)
  const bevel = Math.min(r || 22, Math.max(22, 0.36 * r))
  const reach = bevel * 1.1
  const image = ctx.createImageData(w, h)
  const data = image.data
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = (x + 0.5) / scale - width / 2
      const py = (y + 0.5) / scale - height / 2
      const { d, nx, ny } = roundedBox(px, py, width / 2, height / 2, r)
      // t: 0 at the rim, 1 a bevel inside it.
      const t = Math.min(1, Math.max(0, -d / bevel))
      const edge = d > 0 ? 0 : Math.pow(1 - t, 2.4)
      // Pulls the sample outward: the pixel shows what is further out along the normal.
      const dx = nx * edge
      const dy = ny * edge
      const i = (y * w + x) * 4
      data[i] = Math.round(128 + dx * 127)
      data[i + 1] = Math.round(128 + dy * 127)
      data[i + 2] = 128
      data[i + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)
  return { url: canvas.toDataURL(), reach }
}

/**
 * Whether the browser draws an SVG filter as a backdrop-filter. Chromium does;
 * Firefox and Safari accept the syntax but draw nothing, so it is asked by
 * engine, not by CSS.supports.
 */
export function refractsBackdrop(win: Window): boolean {
  const brands = (win.navigator as Navigator & { userAgentData?: { brands?: { brand: string }[] } }).userAgentData?.brands
  return !!brands?.some((b) => /Chromium|Google Chrome|Microsoft Edge/.test(b.brand))
}

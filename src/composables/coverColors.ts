/** Three colours of a picture, the most present first. */
export type CoverColors = readonly [string, string, string]

const SIDE = 16

/**
 * The colours a small picture is made of: the pixels are gathered into coarse
 * boxes, a colourful box counts for more than a grey one, and each next colour
 * must differ from those taken. A picture of one colour gives its shades.
 */
export function mainColors(pixels: ArrayLike<number>): CoverColors | null {
  const boxes = new Map<number, { r: number; g: number; b: number; n: number }>()
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3]! < 128) continue
    const [r, g, b] = [pixels[i]!, pixels[i + 1]!, pixels[i + 2]!]
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5)
    const box = boxes.get(key) ?? { r: 0, g: 0, b: 0, n: 0 }
    box.r += r
    box.g += g
    box.b += b
    box.n++
    boxes.set(key, box)
  }
  const found = [...boxes.values()]
    .map(({ r, g, b, n }) => {
      const rgb = [r / n, g / n, b / n] as const
      return { rgb, weight: n * (0.25 + (Math.max(...rgb) - Math.min(...rgb)) / 255) }
    })
    .sort((a, b) => b.weight - a.weight)
  if (!found.length) return null
  const taken = [found[0]!.rgb]
  for (const { rgb } of found) {
    if (taken.length === 3) break
    if (taken.every((other) => Math.hypot(rgb[0] - other[0], rgb[1] - other[1], rgb[2] - other[2]) > 60)) taken.push(rgb)
  }
  while (taken.length < 3) taken.push(taken.at(-1)!.map((part) => part * 0.7 + (taken.length === 1 ? 76 : 0)) as unknown as (typeof taken)[0])
  // Text stands over these: a near-white cover must not take its contrast.
  const calm = taken.map((rgb) => {
    const light = (0.3 * rgb[0] + 0.59 * rgb[1] + 0.11 * rgb[2]) / 200
    return light > 1 ? rgb.map((part) => part / light) : rgb
  })
  return calm.map((rgb) => `rgb(${rgb.map(Math.round).join(" ")})`) as unknown as CoverColors
}

/** The colours of the picture at `src`, or null when it cannot be loaded or read. */
export async function coverColors(src: string, doc: Document): Promise<CoverColors | null> {
  const image = doc.createElement("img")
  image.crossOrigin = "anonymous"
  image.decoding = "async"
  image.src = src
  try {
    await image.decode()
    const canvas = doc.createElement("canvas")
    canvas.width = canvas.height = SIDE
    const paint = canvas.getContext("2d", { willReadFrequently: true })
    if (!paint) return null
    paint.drawImage(image, 0, 0, SIDE, SIDE)
    return mainColors(paint.getImageData(0, 0, SIDE, SIDE).data)
  } catch {
    return null
  }
}

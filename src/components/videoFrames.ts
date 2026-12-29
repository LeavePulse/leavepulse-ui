/*
 * Stills for LpVideoTrim's timeline and LpVideoPlayer's seek bar. The app may
 * have them already (a sheet its server made, a decoder of its own): then it
 * gives a `StillSource`. Otherwise they are taken from a second, hidden
 * <video> of the same source: seek, wait for the frame, draw it on a small
 * canvas.
 *
 * - One seek at a time. A seek started while another runs is dropped by some
 *   engines and freezes WebKitGTK's GStreamer pipeline (WebKit bug 194499);
 *   a seek that never answers is given up after a while, so one bad spot does
 *   not stop the strip.
 * - A seek lands on a key frame where the engine can (`fastSeek`, WebKit and
 *   Firefox): a thumbnail needs a nearby frame, not the exact one, and a key
 *   frame needs no decoding forward from the previous one.
 * - Asking again replaces what is still queued: zooming or panning should not
 *   wait for stills of a stretch already scrolled away.
 * - The canvas is only ever drawn, never read back, so a video from another
 *   origin without CORS still gives stills (a tainted canvas still shows).
 */

const SEEK_TIMEOUT_MS = 4000
const FRAME_TIMEOUT_MS = 250
const CACHE_LIMIT = 240

export interface FrameRequest {
  key: string
  time: number
}

type VideoWithFrames = HTMLVideoElement & {
  requestVideoFrameCallback?: (cb: () => void) => number
  fastSeek?: (time: number) => void
}

export interface StillSize {
  width: number
  height: number
}

/** A picture, its address, or a piece of a sheet of many: `{ image, x, y, width, height }` in the sheet's own pixels. */
export type Still = CanvasImageSource | string | { image: CanvasImageSource | string; x: number; y: number; width: number; height: number }

/** A still of the moment nearest to `seconds`, for a tile of about `size` CSS px; null when there is none. */
export type StillSource = (seconds: number, size: StillSize) => Still | null | Promise<Still | null>

/** The queue and the cache over whatever takes one still. */
abstract class Stills {
  private queue: FrameRequest[] = []
  private running = 0
  protected disposed = false
  private cache = new Map<string, HTMLCanvasElement>()
  private taking = new Set<string>()

  constructor(
    private readonly onFrame: (key: string, canvas: HTMLCanvasElement) => void,
    /** How many are taken at once. */
    private readonly atOnce: number,
  ) {}

  protected abstract take(time: number): Promise<HTMLCanvasElement | null>

  /** A frame taken earlier, if it is still kept. */
  cached(key: string): HTMLCanvasElement | undefined {
    const hit = this.cache.get(key)
    if (hit) {
      // Least recently used goes first: refresh this one's place.
      this.cache.delete(key)
      this.cache.set(key, hit)
    }
    return hit
  }

  /** The frames wanted now, most wanted first; whatever was queued before is dropped. */
  want(requests: FrameRequest[]): void {
    this.queue = requests.filter((r) => !this.cache.has(r.key))
    while (this.running < this.atOnce && this.queue.length) void this.pump()
  }

  dispose(): void {
    this.disposed = true
    this.queue = []
    this.cache.clear()
  }

  private async pump() {
    this.running++
    try {
      while (!this.disposed && this.queue.length) {
        const next = this.queue.shift()!
        if (this.cache.has(next.key) || this.taking.has(next.key)) continue
        this.taking.add(next.key)
        const canvas = await this.take(next.time)
        this.taking.delete(next.key)
        if (this.disposed) return
        if (!canvas) continue
        this.cache.set(next.key, canvas)
        if (this.cache.size > CACHE_LIMIT) this.cache.delete(this.cache.keys().next().value as string)
        this.onFrame(next.key, canvas)
      }
    } finally {
      this.running--
    }
  }
}

/* A sheet is one address for many stills: loaded once. */
const SHEETS = 8

/** Stills the app has or makes itself. */
export class GivenStills extends Stills {
  private images = new Map<string, Promise<HTMLImageElement>>()

  constructor(
    private readonly source: StillSource,
    private readonly size: () => StillSize,
    onFrame: (key: string, canvas: HTMLCanvasElement) => void,
    private readonly doc: Document,
  ) {
    super(onFrame, 4)
  }

  protected async take(time: number): Promise<HTMLCanvasElement | null> {
    const size = this.size()
    try {
      const still = await this.source(time, size)
      if (!still || this.disposed) return null
      const piece = typeof still === "object" && "image" in still ? still : null
      const picture = await this.picture(piece ? piece.image : (still as CanvasImageSource | string))
      return drawCover(this.doc, picture, size, piece ?? undefined)
    } catch {
      return null
    }
  }

  private picture(from: CanvasImageSource | string): CanvasImageSource | Promise<HTMLImageElement> {
    if (typeof from !== "string") return from
    const known = this.images.get(from)
    if (known) return known
    const image = this.doc.createElement("img")
    image.src = from
    const loading = image.decode().then(() => image)
    // One that failed is asked for again next time.
    loading.catch(() => this.images.delete(from))
    this.images.set(from, loading)
    if (this.images.size > SHEETS) this.images.delete(this.images.keys().next().value as string)
    return loading
  }
}

/** Covers the tile, as object-fit: cover would: a strip of letterboxes reads as broken. */
function drawCover(doc: Document, from: CanvasImageSource, size: StillSize, piece?: { x: number; y: number; width: number; height: number }): HTMLCanvasElement | null {
  const ratio = Math.min(2, doc.defaultView?.devicePixelRatio ?? 1)
  const canvas = doc.createElement("canvas")
  canvas.width = Math.max(1, Math.round(size.width * ratio))
  canvas.height = Math.max(1, Math.round(size.height * ratio))
  const ctx = canvas.getContext("2d")
  const whole = piece ?? { x: 0, y: 0, ...naturalSize(from) }
  if (!ctx || !whole.width || !whole.height) return null
  const scale = Math.max(canvas.width / whole.width, canvas.height / whole.height)
  const w = canvas.width / scale
  const h = canvas.height / scale
  try {
    ctx.drawImage(from, whole.x + (whole.width - w) / 2, whole.y + (whole.height - h) / 2, w, h, 0, 0, canvas.width, canvas.height)
  } catch {
    return null
  }
  return canvas
}

function naturalSize(from: CanvasImageSource): StillSize {
  if ("videoWidth" in from) return { width: from.videoWidth, height: from.videoHeight }
  if ("naturalWidth" in from) return { width: from.naturalWidth, height: from.naturalHeight }
  if ("displayWidth" in from) return { width: from.displayWidth, height: from.displayHeight }
  return { width: Number(from.width), height: Number(from.height) }
}

/** Stills from a second <video>. */
export class FrameSampler extends Stills {
  constructor(
    private readonly video: VideoWithFrames,
    private readonly size: () => StillSize,
    onFrame: (key: string, canvas: HTMLCanvasElement) => void,
  ) {
    super(onFrame, 1)
  }

  protected async take(time: number): Promise<HTMLCanvasElement | null> {
    const video = this.video
    if (video.readyState < 1) {
      const ready = await this.once("loadedmetadata", SEEK_TIMEOUT_MS)
      if (!ready) return null
    }
    const target = Math.min(Math.max(0, time), Number.isFinite(video.duration) ? Math.max(0, video.duration - 0.05) : time)
    const seeked = this.once("seeked", SEEK_TIMEOUT_MS)
    if (video.fastSeek) video.fastSeek(target)
    else video.currentTime = target
    if (!(await seeked)) return null
    await this.framePresented()
    if (this.disposed || !video.videoWidth) return null
    return drawCover(video.ownerDocument, video, this.size())
  }

  /*
   * `seeked` says the position moved, not that its picture is ready to draw:
   * Chromium can still hand the previous frame for a moment. Wait for the
   * frame where the engine reports it, and a couple of paints where not.
   */
  private framePresented(): Promise<void> {
    const video = this.video
    const win = video.ownerDocument.defaultView
    return new Promise((resolve) => {
      let done = false
      const finish = () => {
        if (done) return
        done = true
        resolve()
      }
      if (video.requestVideoFrameCallback) {
        video.requestVideoFrameCallback(finish)
        win?.setTimeout(finish, FRAME_TIMEOUT_MS)
      } else if (win) {
        win.requestAnimationFrame(() => win.requestAnimationFrame(finish))
      } else finish()
    })
  }

  private once(event: string, timeout: number): Promise<boolean> {
    const video = this.video
    const win = video.ownerDocument.defaultView
    return new Promise((resolve) => {
      const finish = (ok: boolean) => {
        video.removeEventListener(event, onEvent)
        video.removeEventListener("error", onError)
        if (timer) win?.clearTimeout(timer)
        resolve(ok)
      }
      const onEvent = () => finish(true)
      const onError = () => finish(false)
      video.addEventListener(event, onEvent)
      video.addEventListener("error", onError)
      const timer = win?.setTimeout(() => finish(false), timeout)
    })
  }
}

/**
 * Seconds one still stands for at this zoom: the shortest power of two that
 * keeps a still at least `minPx` wide. Stills sit at fixed points in time, so
 * panning reuses the ones already taken and a zoom step of two keeps half.
 */
export function stillSpan(secondsPerPx: number, minPx: number): number {
  const wanted = secondsPerPx * minPx
  let span = 1 / 8
  while (span < wanted && span < 8192) span *= 2
  return span
}

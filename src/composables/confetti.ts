import { prefersReducedMotion } from "./easing"

/*
 * A burst of confetti for a moment worth it: the first deploy, a plan paid
 * for, a long import done. Not for every save — a celebration that comes
 * every time celebrates nothing.
 *
 *   confetti()                               from the middle of the window
 *   confetti({ from: button })               from an element (the one pressed)
 *   confetti({ from: { x: 0.5, y: 1 }, spread: 70, angle: 90 })   a fountain from the bottom
 *
 * - The colours are the theme's (brand, action, accent, danger), read when it
 *   fires, so it matches the page in any theme; `colors` replaces them.
 * - Pieces are drawn on one canvas over the page, which takes no pointer
 *   events and leaves when the last piece has fallen. Several bursts share it.
 * - Under reduced motion nothing flies: the call does nothing (pair it with
 *   a message, never use it as the message).
 */
export interface ConfettiOptions {
  /** Where it bursts from: an element (its centre), a point in px, or a fraction of the window ({ x: 0.5, y: 1 }). */
  from?: Element | { x: number; y: number }
  /** How many pieces. */
  count?: number
  /** The direction in degrees: 90 is straight up. */
  angle?: number
  /** How wide the burst opens, in degrees. */
  spread?: number
  /** Initial speed, px per frame at 60fps. */
  velocity?: number
  /** CSS colours, in place of the theme's. */
  colors?: string[]
  /** The window to burst in; defaults to the `from` element's own, else the page's. */
  view?: Window
}

interface Piece {
  x: number
  y: number
  vx: number
  vy: number
  spin: number
  turn: number
  wobble: number
  size: number
  color: string
  shape: 0 | 1 | 2
  life: number
}

interface Stage {
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  pieces: Piece[]
  frame: number
  last: number
}

const stages = new WeakMap<Window, Stage>()

function themeColors(win: Window): string[] {
  const style = win.getComputedStyle(win.document.documentElement)
  const read = (name: string) => style.getPropertyValue(name).trim()
  const colors = ["--color-brand", "--color-action", "--color-accent", "--color-danger"].map(read).filter(Boolean)
  return colors.length ? colors : ["#00bcff", "#39e58c", "#f0b35a", "#ff6f6f"]
}

function stageFor(win: Window): Stage | null {
  const existing = stages.get(win)
  if (existing) return existing
  const doc = win.document
  const canvas = doc.createElement("canvas")
  canvas.setAttribute("aria-hidden", "true")
  canvas.dataset.lpConfetti = ""
  Object.assign(canvas.style, { position: "fixed", inset: "0", width: "100%", height: "100%", pointerEvents: "none", zIndex: "2147483000" })
  const ctx = canvas.getContext("2d")
  if (!ctx) return null
  doc.body.append(canvas)
  const stage: Stage = { canvas, ctx, pieces: [], frame: 0, last: 0 }
  stages.set(win, stage)
  return stage
}

function fit(stage: Stage, win: Window) {
  const dpr = win.devicePixelRatio || 1
  const w = Math.round(win.innerWidth * dpr)
  const h = Math.round(win.innerHeight * dpr)
  if (stage.canvas.width !== w || stage.canvas.height !== h) {
    stage.canvas.width = w
    stage.canvas.height = h
  }
  stage.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
}

function tick(stage: Stage, win: Window, now: number) {
  // Frame-rate independent: a step is a 60th of a second, whatever the screen runs at.
  // The flight takes at most three at once, so nothing jumps after a stall; a piece's life is the clock's, or a slow machine keeps them for ever.
  const elapsed = stage.last ? (now - stage.last) / (1000 / 60) : 1
  const step = Math.min(3, elapsed)
  stage.last = now
  fit(stage, win)
  const { ctx } = stage
  ctx.clearRect(0, 0, win.innerWidth, win.innerHeight)
  for (const p of stage.pieces) {
    p.vy += 0.32 * step // gravity
    p.vx *= Math.pow(0.985, step) // air
    p.vy *= Math.pow(0.985, step)
    p.x += (p.vx + Math.sin(p.wobble) * 0.6) * step
    p.y += p.vy * step
    p.wobble += 0.12 * step
    p.turn += p.spin * step
    p.life -= elapsed
    const fade = Math.min(1, p.life / 30)
    ctx.save()
    ctx.globalAlpha = Math.max(0, fade)
    ctx.translate(p.x, p.y)
    ctx.rotate(p.turn)
    // A flat piece turning over: its width breathes with the spin.
    ctx.scale(1, Math.abs(Math.cos(p.turn * 1.7)) * 0.8 + 0.2)
    ctx.fillStyle = p.color
    if (p.shape === 0) ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2)
    else if (p.shape === 1) {
      ctx.beginPath()
      ctx.arc(0, 0, p.size / 2.6, 0, Math.PI * 2)
      ctx.fill()
    } else {
      ctx.beginPath()
      ctx.moveTo(0, -p.size / 2)
      ctx.lineTo(p.size / 2, p.size / 2)
      ctx.lineTo(-p.size / 2, p.size / 2)
      ctx.fill()
    }
    ctx.restore()
  }
  stage.pieces = stage.pieces.filter((p) => p.life > 0 && p.y < win.innerHeight + 40)
  if (stage.pieces.length) {
    stage.frame = win.requestAnimationFrame((t) => tick(stage, win, t))
  } else {
    stage.canvas.remove()
    stages.delete(win)
  }
}

/** Burst confetti. Returns whether anything flew (false under reduced motion or without a window). */
export function confetti(options: ConfettiOptions = {}): boolean {
  // An element bursts in its own window: a component inside an LpFrame lives in the frame's.
  const fromElement = options.from && "getBoundingClientRect" in options.from ? options.from : null
  const win = options.view ?? fromElement?.ownerDocument.defaultView ?? (typeof window === "undefined" ? undefined : window)
  if (!win || prefersReducedMotion(win)) return false
  const stage = stageFor(win)
  if (!stage) return false

  let x = win.innerWidth / 2
  let y = win.innerHeight / 2
  const from = options.from
  if (from && "getBoundingClientRect" in from) {
    const r = from.getBoundingClientRect()
    x = r.left + r.width / 2
    y = r.top + r.height / 2
  } else if (from) {
    const fraction = from.x <= 1 && from.y <= 1
    x = fraction ? from.x * win.innerWidth : from.x
    y = fraction ? from.y * win.innerHeight : from.y
  }

  const colors = options.colors?.length ? options.colors : themeColors(win)
  const count = options.count ?? 110
  const angle = ((options.angle ?? 90) * Math.PI) / 180
  const spread = ((options.spread ?? 80) * Math.PI) / 180
  const velocity = options.velocity ?? 13
  for (let i = 0; i < count; i++) {
    const a = angle + (Math.random() - 0.5) * spread
    const v = velocity * (0.55 + Math.random() * 0.6)
    stage.pieces.push({
      x,
      y,
      vx: Math.cos(a) * v,
      vy: -Math.sin(a) * v,
      spin: (Math.random() - 0.5) * 0.3,
      turn: Math.random() * Math.PI,
      wobble: Math.random() * Math.PI * 2,
      size: 7 + Math.random() * 6,
      color: colors[i % colors.length]!,
      shape: (i % 3) as 0 | 1 | 2,
      life: 140 + Math.random() * 60,
    })
  }
  if (!stage.frame || !stage.pieces.length) stage.last = 0
  win.cancelAnimationFrame(stage.frame)
  stage.frame = win.requestAnimationFrame((t) => tick(stage, win, t))
  return true
}

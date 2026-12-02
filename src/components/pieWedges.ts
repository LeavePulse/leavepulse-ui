import { lerp, mixColor } from "../composables/useTween"

/*
 * A pie's slices partway between two drawings, for LpPie's tween.
 *
 * Each slice is a span of the circle as fractions of a turn. The circle has to
 * stay closed at every frame, which interpolating each slice's edges on their
 * own does not give as soon as the ORDER changes: sorted by size, a slice
 * travelling from the start to the end swept over its neighbours while they
 * travelled the other way, so for the length of the move wedges were drawn
 * over each other and the circle showed holes where none of them was.
 *
 * So the drawing is laid out end to end every frame, from sizes alone. Slices
 * that keep their order relative to each other (the longest run the two
 * orders share) stay where they are and change size. Every other slice closes
 * where it was and opens where it is going at the same time, the two copies
 * sharing its size between them, so it reads as the slice moving through the
 * circle. A slice that is new opens from nothing; one that is gone closes to
 * nothing. With no change of order this is the same as easing the edges.
 */

export interface Wedge {
  key: string
  /** Start, as a fraction of the turn. */
  from: number
  /** End, as a fraction of the turn. */
  to: number
  color: string
}

interface Step {
  key: string
  was?: Wedge
  will?: Wedge
}

/** The keys of the longest run that both lists hold in the same order. */
function sharedOrder(from: string[], to: string[]): Set<string> {
  const inTo = new Set(to)
  const inFrom = new Set(from)
  const a = from.filter((k) => inTo.has(k))
  const b = to.filter((k) => inFrom.has(k))
  const rows = a.length + 1
  const cols = b.length + 1
  const len = new Array<number>(rows * cols).fill(0)
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      len[i * cols + j] = a[i] === b[j] ? len[(i + 1) * cols + j + 1] + 1 : Math.max(len[(i + 1) * cols + j], len[i * cols + j + 1])
  const kept = new Set<string>()
  let i = 0
  let j = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      kept.add(a[i])
      i++
      j++
    } else if (len[(i + 1) * cols + j] >= len[i * cols + j + 1]) i++
    else j++
  }
  return kept
}

function plan(from: Wedge[], to: Wedge[]): Step[] {
  const kept = sharedOrder(
    from.map((w) => w.key),
    to.map((w) => w.key),
  )
  const afterKeys = new Set(to.map((w) => w.key))
  const used = new Set([...afterKeys, ...from.map((w) => w.key)])
  // A slice that moves leaves a copy closing where it was, under a key of its own.
  const ghostKey = (key: string) => {
    let k = `${key}~out`
    while (used.has(k)) k += "~"
    used.add(k)
    return k
  }

  const steps: Step[] = []
  let i = 0
  let j = 0
  // Between two slices that stay, the ones closing come first and the ones
  // opening after them, all at the edge the earlier stayer ends on.
  while (i < from.length || j < to.length) {
    const was = from[i]
    const will = to[j]
    if (was && !kept.has(was.key)) {
      steps.push({ key: afterKeys.has(was.key) ? ghostKey(was.key) : was.key, was })
      i++
    } else if (will && !kept.has(will.key)) {
      steps.push({ key: will.key, will })
      j++
    } else {
      steps.push({ key: will!.key, was, will })
      i++
      j++
    }
  }
  return steps
}

const plans = new WeakMap<Wedge[], { to: Wedge[]; steps: Step[] }>()

/** The slices `t` of the way from one drawing to the next, laid end to end. */
export function mixWedges(from: Wedge[], to: Wedge[], t: number): Wedge[] {
  // The same pair comes back every frame of a move: plan it once.
  let cached = plans.get(from)
  if (!cached || cached.to !== to) {
    cached = { to, steps: plan(from, to) }
    plans.set(from, cached)
  }
  let at = 0
  return cached.steps.map(({ key, was, will }) => {
    const size = lerp(was ? was.to - was.from : 0, will ? will.to - will.from : 0, t)
    const color = was && will ? mixColor(was.color, will.color, t) : (will ?? was)!.color
    const w = { key, from: at, to: at + size, color }
    at = w.to
    return w
  })
}

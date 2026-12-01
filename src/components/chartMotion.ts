import { computed, type Ref } from "vue"
import { clamp } from "../composables/clamp"
import { durationToken, easeTravel, tokenEase } from "../composables/easing"
import { lerp, mixValues, resample, useTween } from "../composables/useTween"
import type { NormalSeries } from "./chart"

/*
 * LpChart's motion: the clock every eased value of the chart shares, how
 * present each series is while it is hidden or shown, and the readings as
 * drawn, travelling from their last values to the new ones.
 */

/** A series as drawn: its readings partway, keyed by name and how far it has arrived. */
export type ChartDrawnSeries<S> = S & {
  key: string
  /** 0 → 1 for a series arriving, 1 → 0 for one leaving; 1 otherwise. */
  enter: number
  /**
   * How far each point has arrived, while a staggered move is in flight (bars
   * grow column by column). Absent otherwise: `enter` then holds for every point.
   */
  enters?: number[]
}

export interface ChartMotionOptions<S extends NormalSeries & { id: string }> {
  animate: () => boolean
  /** A zoom or pan in progress, which lands at once. */
  moving: () => boolean
  /** The plot is drawn and has been seen, so a change can morph. */
  onScreen: () => boolean
  allSeries: Ref<S[]>
  hidden: Ref<ReadonlySet<string>>
  /** Points in the window: where a leaving curve is laid while it collapses. */
  count: Ref<number>
  /**
   * Columns move one after another (a bar chart): every point travels on its own
   * slower clock, a beat after the one to its left, and the axis keeps pace.
   */
  stagger?: () => boolean
  /**
   * The entrance is still to come: drawn at the baseline, so it grows up out of
   * it once this turns false. Only read while `stagger` is on; other kinds wipe in.
   */
  waiting?: () => boolean
  /** Where motion tokens are read (a scoped theme); the page's root without it. */
  scope?: () => Element | null | undefined
}

/*
 * A staggered column move: 600ms at the default `--duration-slow` (320), so it
 * follows a theme that speeds the kit up or slows it down. Each column starts a
 * beat after its left neighbour; the whole ripple is capped so a 24-hour chart
 * isn't still moving its last bar a second after the first one landed.
 */
const GROW_PER_SLOW = 600 / 320
const BEAT_MS = 45
const RIPPLE_SHARE = 0.6

export interface StaggerPlan {
  /** One column's travel, ms. */
  grow: number
  /** Delay between neighbouring columns, ms. */
  beat: number
  /** The whole move: the last column's delay plus its travel. */
  total: number
}

export function staggerPlan(grow: number, columns: number): StaggerPlan {
  const beat = columns > 1 ? Math.min(BEAT_MS, (grow * RIPPLE_SHARE) / (columns - 1)) : 0
  return { grow, beat, total: grow + beat * Math.max(0, columns - 1) }
}

/** Column `i`'s own progress, 0..1 (not yet eased), at overall progress `t` of the plan. */
export function staggerAt(plan: StaggerPlan, i: number, t: number): number {
  if (plan.grow <= 0) return 1
  return clamp((t * plan.total - i * plan.beat) / plan.grow, 0, 1)
}

/* One duration for the series leaving and the axis it was measured against, so
   the two read as a single change rather than two. 260ms sits in the 250-400ms
   band a legend toggle wants: long enough to follow, short enough to feel like
   a control responding. */
const SETTLE_MS = 260

export function useChartMotion<S extends NormalSeries & { id: string }>(options: ChartMotionOptions<S>) {
  const { allSeries, hidden, count } = options

  /*
   * How present each series is, 1 to 0, driven per frame rather than by CSS.
   *
   * A curve leaves by collapsing onto the baseline: every point travels to zero
   * together and the shape flattens into the axis before it fades. Moving the
   * whole layer down instead slides it past the axis as a picture of a chart —
   * the marks keep their shape on the way out, which reads as the plot being
   * dragged away rather than the readings going to nothing.
   *
   * It has to be JS: the collapse is a new `d` on every frame, and no browser
   * interpolates a path's `d` between two arbitrary shapes.
   */

  /*
   * Every value the chart moves — presence, both axes, the gutters, the readings
   * themselves — travels on this one clock, so a change reads as one gesture
   * rather than as several things settling at their own pace. The curve is
   * `--ease-travel`'s: an ease-out covers most of a big rescale (800 down to 40)
   * in its first frames and then creeps, which looks like a snap with a slow
   * tail rather than a scale moving.
   */
  const stagger = () => options.stagger?.() ?? false
  /*
   * A bar chart moves on the slower column clock and on `--ease-emphasized`
   * (a fast start that lands softly), and so does its axis: the bars and the
   * numbers they are read against arrive together. Read when a move starts.
   */
  let growEase: (t: number) => number = easeTravel
  const growMs = () => {
    const scope = options.scope?.() ?? undefined
    growEase = tokenEase("ease-emphasized", scope)
    return durationToken("duration-slow", 320, scope) * GROW_PER_SLOW
  }
  const settle = {
    duration: () => (stagger() ? growMs() : SETTLE_MS),
    ease: (t: number) => (stagger() ? growEase(t) : easeTravel(t)),
    enabled: () => options.animate() && !options.moving(),
  }

  /*
   * A series with no entry is fully present, NOT "0 because it is hidden".
   *
   * Falling back to the hidden flag raced the animation it was meant to start:
   * the computed that draws the curve and the watcher that animates it both run
   * on the same tick, and whichever order they land in, the fallback had already
   * reported the end state — so a series being hidden jumped to the floor while
   * one being shown eased up from it.
   */
  const presenceTargets = computed(
    () => new Map(allSeries.value.map((s) => [s.id, hidden.value.has(s.id) ? 0 : 1])),
  )

  const presence = useTween(
    () => presenceTargets.value,
    (from, to, t) => new Map([...to].map(([id, v]) => [id, lerp(from.get(id) ?? v, v, t)])),
    {
      ...settle,
      // `hidden` is replaced wholesale on every toggle, and the map is rebuilt on
      // every data change; only a different set of levels is a change worth moving.
      equal: (a, b) => a.size === b.size && [...b].every(([id, v]) => a.get(id) === v),
    },
  )

  const presenceOf = (id: string) => presence.value.get(id) ?? 1

  /*
   * The readings as DRAWN: each series travelling from its last values to its
   * new ones, so a refresh moves the curve rather than replacing it.
   *
   * Matched by name, not by `id`: the id carries the series' position, and a
   * series dropped from the front would shift every other one onto a new id and
   * make them all look new. A series that arrives grows up out of the baseline;
   * one that is gone stays in the drawing, collapsing onto it, until the move
   * ends. The axis is on the same clock (`settle`), so each frame is a
   * consistent picture: readings partway, on a scale partway.
   *
   * Only what is drawn moves. Hover, the tooltip's figures, the legend and the
   * exports read the data as it now is.
   */
  type DrawnSeries = ChartDrawnSeries<S>

  const waiting = () => stagger() && options.animate() && (options.waiting?.() ?? false)

  const targetDrawn = computed<DrawnSeries[]>(() => {
    const seen = new Map<string, number>()
    return allSeries.value.map((s) => {
      const n = seen.get(s.name) ?? 0
      seen.set(s.name, n + 1)
      return { ...s, key: `${s.name}#${n}`, enter: waiting() ? 0 : 1 }
    })
  })

  const mixDrawn = (from: DrawnSeries[], to: DrawnSeries[], t: number): DrawnSeries[] => {
    const before = new Map(from.map((s) => [s.key, s]))
    const after = new Set(to.map((s) => s.key))
    const out = to.map((s) => {
      const was = before.get(s.key)
      return was
        ? { ...s, values: mixValues(was.values, s.values, t), enter: lerp(was.enter, 1, t) }
        : { ...s, enter: t }
    })
    // Laid on the new x positions too, or a leaving curve drawn with the old
    // point count would stop short of (or run past) the plot while it collapses.
    const points = count.value
    for (const s of from)
      if (!after.has(s.key))
        out.push({ ...s, values: resample(s.values, points), enter: s.enter * (1 - t) })
    return out
  }

  /*
   * The same move, column by column: point `i` sets off a beat after point
   * `i - 1` and takes the full column time itself. Heights and arrival travel
   * per point, so a bar's offset in its stack moves with the bar under it. The
   * tween runs linearly over the whole ripple; each column eases on its own.
   */
  let plan: StaggerPlan = staggerPlan(0, 0)
  const mixStaggered = (from: DrawnSeries[], to: DrawnSeries[], t: number): DrawnSeries[] => {
    const points = count.value
    const at = Array.from({ length: points }, (_, i) => growEase(staggerAt(plan, i, t)))
    const arrivedOf = (s: DrawnSeries, n: number) =>
      s.enters ? resample(s.enters, n).map((v) => v ?? s.enter) : new Array<number>(n).fill(s.enter)
    const before = new Map(from.map((s) => [s.key, s]))
    const after = new Set(to.map((s) => s.key))
    const out = to.map((s) => {
      const n = s.values.length
      const was = before.get(s.key)
      if (!was) return { ...s, enter: t, enters: Array.from({ length: n }, (_, i) => (at[i] ?? 1) * s.enter) }
      const start = resample(was.values, n)
      const arrived = arrivedOf(was, n)
      return {
        ...s,
        values: s.values.map((v, i) => {
          const a = start[i]
          return v == null || a == null ? v : lerp(a, v, at[i] ?? 1)
        }),
        enter: lerp(was.enter, s.enter, t),
        enters: arrived.map((a, i) => lerp(a, s.enter, at[i] ?? 1)),
      }
    })
    for (const s of from)
      if (!after.has(s.key)) {
        const arrived = arrivedOf(s, points)
        out.push({
          ...s,
          values: resample(s.values, points),
          enter: s.enter * (1 - t),
          enters: arrived.map((a, i) => a * (1 - (at[i] ?? 1))),
        })
      }
    return out
  }

  const drawnSeries = useTween(() => targetDrawn.value, (from, to, t) => (stagger() ? mixStaggered(from, to, t) : mixDrawn(from, to, t)), {
    ...settle,
    duration: () => {
      if (!stagger()) return SETTLE_MS
      plan = staggerPlan(growMs(), count.value)
      return plan.total
    },
    // The ripple's own clock is linear; every column eases inside it.
    ease: (t: number) => (stagger() ? t : easeTravel(t)),
    /*
     * Only a plot already on screen morphs. While the wipe is still to come, or
     * while the placeholder stands in (no svg yet), the data that follows draws
     * itself in on its own entrance — a morph from readings nobody saw would
     * only muddy it.
     */
    enabled: () => options.animate() && !options.moving() && options.onScreen(),
  })

  /** The drawn copy of each current series, by id, for marks built from `visible`. */
  const drawnById = computed(() => {
    const out = new Map<string, DrawnSeries>()
    for (const s of drawnSeries.value) if (!out.has(s.id)) out.set(s.id, s)
    return out
  })

  return { settle, presenceOf, drawnSeries, drawnById }
}

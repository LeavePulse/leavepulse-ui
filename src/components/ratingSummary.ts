/*
 * LpRatingSummary's arithmetic: one bar per score from the top down, and the
 * mean they make. Its own module so it is tested without mounting anything.
 */

export interface RatingBar {
  score: number
  count: number
}

/**
 * A bar for every score from `max` down to 1, zero where nothing was given.
 * An array is read from the top score down (`[fives, fours, …]`).
 */
export function ratingBars(counts: Record<number, number> | readonly number[], max = 5): RatingBar[] {
  const out: RatingBar[] = []
  for (let score = max; score >= 1; score--) {
    const raw = Array.isArray(counts) ? counts[max - score] : (counts as Record<number, number>)[score]
    out.push({ score, count: Number.isFinite(raw) && raw! > 0 ? raw! : 0 })
  }
  return out
}

/** The mean score; 0 with no ratings. */
export function ratingAverage(bars: readonly RatingBar[]): number {
  const total = bars.reduce((sum, b) => sum + b.count, 0)
  return total ? bars.reduce((sum, b) => sum + b.score * b.count, 0) / total : 0
}

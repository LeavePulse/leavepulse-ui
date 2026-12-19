import { computed, hasInjectionContext, toValue, type ComputedRef, type MaybeRefOrGetter } from "vue"
import { DEFAULT_UNIT_LABELS, formatTime, toEpoch, type TimeFormat, type TimeUnitLabels } from "../components/timeSpan"
import { useLabels } from "./useLpConfig"
import { useNow } from "./useNow"

export interface ElapsedOptions {
  /** After this many ms the wait counts as stale. Unset, it never does. */
  stale?: MaybeRefOrGetter<number | undefined>
  /** Keep counting. Default true; false freezes the count where it is (a finished job keeps its time). */
  active?: MaybeRefOrGetter<boolean>
  /** How the label is written: `units` (default, "1m 12s"), `clock` ("1:12") or `auto` (clock under an hour). */
  format?: MaybeRefOrGetter<TimeFormat | undefined>
  /** Unit suffixes over the `time` label scope. */
  labels?: MaybeRefOrGetter<Partial<TimeUnitLabels> | undefined>
}

export interface Elapsed {
  /** Ms since the start; 0 without one, and never negative. */
  ms: ComputedRef<number>
  /** The span as text ("1m 12s"); empty without a start. */
  label: ComputedRef<string>
  /** The wait has run past `stale`. */
  stale: ComputedRef<boolean>
  /** Ms until it goes stale; 0 once it has, Infinity without a threshold or a start. */
  staleIn: ComputedRef<number>
}

/** The state of a wait at `now`: elapsed ms, and whether it is past `stale`. Pure, for tests and for an app's own clock. */
export function elapsedAt(since: Date | string | number | null | undefined, now: number, stale?: number) {
  const start = toEpoch(since)
  if (!Number.isFinite(start)) return { ms: 0, stale: false, staleIn: Number.POSITIVE_INFINITY, started: false }
  const ms = Math.max(0, now - start)
  const limit = stale !== undefined && Number.isFinite(stale) && stale >= 0 ? stale : undefined
  return {
    ms,
    stale: limit !== undefined && ms >= limit,
    staleIn: limit === undefined ? Number.POSITIVE_INFINITY : Math.max(0, limit - ms),
    started: true,
  }
}

export function useElapsed(since: MaybeRefOrGetter<Date | string | number | null | undefined>, options: ElapsedOptions = {}): Elapsed {
  const start = computed(() => toEpoch(toValue(since)))
  const running = computed(() => Number.isFinite(start.value) && toValue(options.active) !== false)
  const now = useNow(running, {
    nextIn: (at) => 1000 - (Math.max(0, at - start.value) % 1000),
    restartOn: start,
  })
  const units = hasInjectionContext() ? useLabels<TimeUnitLabels>("time", DEFAULT_UNIT_LABELS) : computed(() => DEFAULT_UNIT_LABELS)
  const state = computed(() => elapsedAt(start.value, now.value, toValue(options.stale)))
  return {
    ms: computed(() => state.value.ms),
    label: computed(() =>
      state.value.started ? formatTime(state.value.ms, toValue(options.format) ?? "units", { ...units.value, ...toValue(options.labels) }) : "",
    ),
    stale: computed(() => state.value.stale),
    staleIn: computed(() => state.value.staleIn),
  }
}

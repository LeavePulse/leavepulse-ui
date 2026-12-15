/*
 * What LpFilterBar decides from data: which filters get a button of their
 * own, which go into the "Filters" menu, what counts as set, and the chip each
 * set filter shows. Kept out of the component so the rules are tested alone.
 */

export interface FilterBarOption {
  value: string
  label: string
  icon?: string
  /** A colour dot in place of the icon (a status, a tag colour). */
  swatch?: string
}

export interface FilterBarFilter {
  /** The key the filter's value is kept under in the bar's model. */
  key: string
  label: string
  icon?: string
  /** `one`: one option or none (default); `many`: any number; `toggle`: on or off, no options. */
  kind?: "one" | "many" | "toggle"
  options?: FilterBarOption[]
  /**
   * A button of its own in the bar (up to `maxInline`), for the one or two
   * filters people use every time. The rest live in the "Filters" menu.
   */
  inline?: boolean
}

/** The bar's model: each filter's value by key. Unset, `null`, `[]` and `false` all mean "not filtering". */
export type FilterBarValue = Record<string, string | string[] | boolean | null | undefined>

export interface FilterChip {
  key: string
  /** "Status: Active, Away" */
  text: string
  label: string
  value: string
}

/** Whether a filter narrows anything with this value. */
export function isSet(value: FilterBarValue[string]): boolean {
  if (Array.isArray(value)) return value.length > 0
  return value != null && value !== false && value !== ""
}

/** The filters that get a button of their own, at most `max` of them, in order. */
export function inlineFilters(filters: readonly FilterBarFilter[], max: number): FilterBarFilter[] {
  return filters.filter((f) => f.inline).slice(0, Math.max(0, max))
}

/** The filters that live in the "Filters" menu: everything without a button of its own. */
export function menuFilters(filters: readonly FilterBarFilter[], max: number): FilterBarFilter[] {
  const inline = new Set(inlineFilters(filters, max).map((f) => f.key))
  return filters.filter((f) => !inline.has(f.key))
}

/** How many filters are set. */
export function activeCount(filters: readonly FilterBarFilter[], model: FilterBarValue): number {
  return filters.filter((f) => isSet(model[f.key])).length
}

/** The words a set value shows: option labels, in the filter's own order. */
export function valueText(filter: FilterBarFilter, value: FilterBarValue[string]): string {
  if (filter.kind === "toggle") return ""
  const values = Array.isArray(value) ? value : typeof value === "string" ? [value] : []
  const options = filter.options ?? []
  const known = options.filter((o) => values.includes(o.value)).map((o) => o.label)
  const unknown = values.filter((v) => !options.some((o) => o.value === v))
  return [...known, ...unknown].join(", ")
}

/** A chip for every set filter, in the filters' order. */
export function filterChips(filters: readonly FilterBarFilter[], model: FilterBarValue): FilterChip[] {
  return filters
    .filter((f) => isSet(model[f.key]))
    .map((f) => {
      const value = valueText(f, model[f.key])
      return { key: f.key, label: f.label, value, text: value ? `${f.label}: ${value}` : f.label }
    })
}

/** The model with one option picked (or unpicked) in a filter. */
export function pick(model: FilterBarValue, filter: FilterBarFilter, option?: string): FilterBarValue {
  const kind = filter.kind ?? "one"
  if (kind === "toggle") return { ...model, [filter.key]: !model[filter.key] }
  if (option === undefined) return { ...model, [filter.key]: kind === "many" ? [] : null }
  if (kind === "one") return { ...model, [filter.key]: model[filter.key] === option ? null : option }
  const now = Array.isArray(model[filter.key]) ? (model[filter.key] as string[]) : []
  return { ...model, [filter.key]: now.includes(option) ? now.filter((v) => v !== option) : [...now, option] }
}

/** The model with one filter cleared. */
export function clearFilter(model: FilterBarValue, filter: FilterBarFilter): FilterBarValue {
  return pick(model, { ...filter, kind: filter.kind === "toggle" ? "one" : filter.kind }, undefined)
}

/** The model with every filter cleared (keys the bar does not own are kept). */
export function clearAll(model: FilterBarValue, filters: readonly FilterBarFilter[]): FilterBarValue {
  return filters.reduce((m, f) => clearFilter(m, f), model)
}

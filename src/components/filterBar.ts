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
  /** More words the option answers to in the menu's search, never shown: synonyms, an id. */
  keywords?: readonly string[]
}

export interface FilterBarFilter {
  /** The key the filter's value is kept under in the bar's model. */
  key: string
  label: string
  icon?: string
  /**
   * `one`: one option or none (default); `many`: any number; `toggle`: on or
   * off, no options; `field`: a control of the app's own (a person picker, a
   * date range), drawn from the bar's `#field-<key>` slot in a popover, its
   * value whatever the control keeps and its chip the words `text` gives.
   */
  kind?: "one" | "many" | "toggle" | "field"
  options?: FilterBarOption[]
  /**
   * A search field at the top of the options: `true` or `false` over the
   * bar's `searchFrom`, which turns it on for a filter with that many options.
   */
  search?: boolean
  /** A `field` filter's value in words, for its chip and its menu row ("Mira", "1–7 Dec"). */
  text?: (value: FilterBarValue[string]) => string
  /** Whether a `field` filter's value narrows anything; by default anything but empty. */
  active?: (value: FilterBarValue[string]) => boolean
  /**
   * A button of its own in the bar (up to `maxInline`), for the one or two
   * filters people use every time. The rest live in the "Filters" menu.
   */
  inline?: boolean
}

/** What a `field` filter keeps beyond the option kinds' strings: an id, a range, a date. */
export type FilterBarFieldValue = number | Date | readonly unknown[] | { readonly [key: string]: unknown }

/**
 * The bar's model: each filter's value by key. Unset, `null`, `[]`, `false`
 * and `""` all mean "not filtering", and so does an object with nothing set in it.
 */
export type FilterBarValue = Record<string, string | string[] | boolean | null | undefined | FilterBarFieldValue>

export interface FilterChip {
  key: string
  /** "Status: Active, Away" */
  text: string
  label: string
  value: string
}

/** Whether a filter narrows anything with this value (a `field` filter asks its own `active` first). */
export function isSet(value: FilterBarValue[string], filter?: FilterBarFilter): boolean {
  if (filter?.active) return filter.active(value)
  if (Array.isArray(value)) return value.length > 0
  if (value instanceof Date) return !Number.isNaN(value.getTime())
  if (value && typeof value === "object") return Object.values(value).some((inner) => isSet(inner as FilterBarValue[string]))
  return value != null && value !== false && value !== ""
}

/** Whether a filter's options get a search field: its own `search`, else at least `from` options. */
export function searchable(filter: FilterBarFilter, from: number): boolean {
  return filter.search ?? (from > 0 && (filter.options?.length ?? 0) >= from)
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
  return filters.filter((f) => isSet(model[f.key], f)).length
}

/** The words a set value shows: option labels, in the filter's own order. */
export function valueText(filter: FilterBarFilter, value: FilterBarValue[string]): string {
  if (filter.kind === "toggle") return ""
  if (filter.kind === "field") return filter.text ? filter.text(value) : typeof value === "string" || typeof value === "number" ? String(value) : ""
  const values = Array.isArray(value) ? value : typeof value === "string" ? [value] : []
  const options = filter.options ?? []
  const known = options.filter((o) => values.includes(o.value)).map((o) => o.label)
  const unknown = values.filter((v) => !options.some((o) => o.value === v))
  return [...known, ...unknown].join(", ")
}

/** A chip for every set filter, in the filters' order. */
export function filterChips(filters: readonly FilterBarFilter[], model: FilterBarValue): FilterChip[] {
  return filters
    .filter((f) => isSet(model[f.key], f))
    .map((f) => {
      const value = valueText(f, model[f.key])
      return { key: f.key, label: f.label, value, text: value ? `${f.label}: ${value}` : f.label }
    })
}

/** The model with one option picked (or unpicked) in a filter. */
export function pick(model: FilterBarValue, filter: FilterBarFilter, option?: string): FilterBarValue {
  const kind = filter.kind ?? "one"
  if (kind === "field") return { ...model, [filter.key]: option ?? null }
  if (kind === "toggle") return { ...model, [filter.key]: !model[filter.key] }
  if (option === undefined) return { ...model, [filter.key]: kind === "many" ? [] : null }
  if (kind === "one") return { ...model, [filter.key]: model[filter.key] === option ? null : option }
  const now = Array.isArray(model[filter.key]) ? (model[filter.key] as string[]) : []
  return { ...model, [filter.key]: now.includes(option) ? now.filter((v) => v !== option) : [...now, option] }
}

/** The model with a `field` filter set to what its control holds. */
export function setField(model: FilterBarValue, filter: FilterBarFilter, value: FilterBarValue[string]): FilterBarValue {
  return { ...model, [filter.key]: value }
}

/** The model with one filter cleared. */
export function clearFilter(model: FilterBarValue, filter: FilterBarFilter): FilterBarValue {
  return pick(model, { ...filter, kind: filter.kind === "toggle" ? "one" : filter.kind }, undefined)
}

/** The model with every filter cleared (keys the bar does not own are kept). */
export function clearAll(model: FilterBarValue, filters: readonly FilterBarFilter[]): FilterBarValue {
  return filters.reduce((m, f) => clearFilter(m, f), model)
}

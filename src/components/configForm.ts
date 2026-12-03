/*
 * The pure half of LpConfigForm: what a configuration field is, how its value
 * is read (a file hands "20" where a number is meant), compared, validated,
 * filtered and grouped, with no Vue and no DOM, so it runs in a unit test and
 * in a worker alike.
 *
 * A field is named by its path, the list of its segments, not a dotted
 * string: a YAML or TOML key may itself hold a dot ("worlds.\"my.world\".seed").
 * Where one string is needed (a record key, a data attribute) it is
 * `configFieldId(path)`, the path as JSON, which no two paths share.
 */

import type { McMarkup } from "./mcText"
import { fillLabel } from "./menuText"

export type ConfigFieldType = "bool" | "int" | "float" | "string" | "enum" | "list" | "map" | "raw"

/** One choice of an `enum` field, or a suggestion for a `list` one. */
export interface ConfigFieldOption {
  value: string
  label?: string
  description?: string
}

/**
 * Where the description came from. Text taken from someone else's docs is
 * shown with its source and licence (CC BY-SA asks for both), linked to `href`.
 */
export interface ConfigDescriptionNote {
  /** The description is a machine translation of `original`. */
  machine?: boolean
  /** A person checked the translation: no "Machine translation" mark then. */
  reviewed?: boolean
  /** The text it was translated from, shown on the mark's tip. */
  original?: string
  /** Who wrote it: "PaperMC docs". */
  source: string
  /** Its licence: "CC BY-SA 4.0". */
  licence: string
  /** The page it came from. */
  href: string
  /** The version of the upstream docs it was taken from. */
  upstreamVersion?: string
}

/** What sets a managed field: the form shows it read-only and says where it is set. */
export type ConfigManagedBy = "settings" | "system" | "operator"

export interface ConfigManaged {
  by: ConfigManagedBy
  /** Why, on the badge's tip. */
  reason?: string
  /** Where it can be changed: the badge links there, and the row's menu opens it. */
  href?: string
  /** The value is a secret: the form shows it masked and never copies it. */
  secret?: boolean
}

export interface ConfigField {
  /** The key's segments: `["settings", "view-distance"]`. Unique in the form. */
  path: string[]
  /** The group it is listed under; fields without one go under the default group. */
  section?: string
  /** Default: the last segment, lightly humanised ("view-distance" → "View distance"). */
  label?: string
  type: ConfigFieldType
  /** The value in the file. */
  value: unknown
  /** The value in force when the key is absent; given, the field offers Reset to default. */
  default?: unknown
  min?: number
  max?: number
  step?: number
  /** What a `string` (or `raw`) value must match, whole, as in HTML `pattern`. */
  pattern?: string
  /** An `enum`'s choices; a `list`'s suggestions. */
  options?: ConfigFieldOption[]
  /** Fetches the choices for what is typed, for registries too big to send whole. */
  search?: (query: string) => Promise<ConfigFieldOption[]>
  description?: string
  descriptionNote?: ConfigDescriptionNote
  /** Set elsewhere: read-only here. */
  managed?: ConfigManaged
  /** The value actually in force, read back from the running service. */
  effective?: unknown
  /** When a change takes effect. */
  apply?: "live" | "restart"
  /**
   * A `string` written in Minecraft formatting (a MOTD, a plugin message): it
   * gets LpMcTextInput, with colours, a gradient and decorations written in
   * this markup, and a preview. `legacy`: § codes; `ampersand`: & codes;
   * `minimessage`: tags.
   */
  markup?: McMarkup
}

/** The form's parts, for its `ui` prop, `lpConfig({ ui: { configForm } })` and `[data-part]` CSS. */
export type ConfigFormPart = "root" | "toolbar" | "filter" | "summary" | "section" | "row" | "name" | "key" | "badges" | "reset" | "hint" | "source" | "effective" | "more" | "empty"

/** Wording of the form. */
export type ConfigFormLabels = {
  /** The filter's name, and the "/" shortcut's line in the key reference. */
  filter: string
  filterPlaceholder: string
  /** The key reference's group for the form's shortcut. */
  shortcutGroup: string
  /** `{count}` unsaved changes. */
  changed: string
  /** Puts every changed field back to the value in the file. */
  resetAll: string
  /** The group of fields without a section. */
  general: string
  /** `{count}` fields in a section. */
  count: string
  /** Nothing matches the filter; `{query}` is what was typed. */
  noMatches: string
  /** The reset button's tip; `{value}` is the default. */
  resetToDefault: string
  /** The value differs from the default. */
  modified: string
  applyLive: string
  applyRestart: string
  managedSettings: string
  managedSystem: string
  managedOperator: string
  /** What a secret's masked value is read as. */
  secretValue: string
  /** The row menu's item for a managed field with a link. */
  openManaged: string
  machine: string
  /** The machine mark's tip; `{text}` is the original. */
  original: string
  /** `{source}` and `{licence}`. */
  source: string
  /** `{version}` of the upstream docs. */
  version: string
  /** `{value}` is the value in force. */
  effective: string
  copyKey: string
  copyValue: string
  /** `{count}` more rows of a long section. */
  showMore: string
  /** An empty value, where one is written out. */
  empty: string
  invalidInteger: string
  invalidNumber: string
  /** `{min}` */
  tooSmall: string
  /** `{max}` */
  tooLarge: string
  pattern: string
  /** `{key}` appears twice in a map. */
  duplicateKey: string
  emptyKey: string
  mapKey: string
  mapValue: string
}

export const CONFIG_FORM_LABELS: ConfigFormLabels = {
  filter: "Filter settings",
  filterPlaceholder: "Filter by key, name or description",
  shortcutGroup: "Settings",
  changed: "{count} changed",
  resetAll: "Reset all",
  general: "General",
  count: "{count} settings",
  noMatches: "No settings match “{query}”",
  resetToDefault: "Reset to default ({value})",
  modified: "Modified",
  applyLive: "Applies now",
  applyRestart: "At next start",
  managedSettings: "Set in Settings",
  managedSystem: "Set by the system",
  managedOperator: "Set by the operator",
  secretValue: "Hidden",
  openManaged: "Open where it is set",
  machine: "Machine translation",
  original: "Original: {text}",
  source: "Source: {source} · {licence}",
  version: "version {version}",
  effective: "In force: {value} — differs from the file",
  copyKey: "Copy key",
  copyValue: "Copy value",
  showMore: "Show {count} more",
  empty: "(empty)",
  invalidInteger: "Enter a whole number",
  invalidNumber: "Enter a number",
  tooSmall: "At least {min}",
  tooLarge: "At most {max}",
  pattern: "Does not match the expected format",
  duplicateKey: "“{key}” is listed twice",
  emptyKey: "Every entry needs a key",
  mapKey: "Key",
  mapValue: "Value",
}

// ── names ──────────────────────────────────────────────────────────────

/** One string per path, for record keys and attributes: the path as JSON, so a dot inside a segment cannot collide. */
export function configFieldId(path: readonly string[]): string {
  return JSON.stringify(path)
}

/** The path back from `configFieldId`. */
export function parseConfigFieldId(id: string): string[] {
  const parsed: unknown = JSON.parse(id)
  return Array.isArray(parsed) ? parsed.map(String) : []
}

/** The key as shown and filtered on: the segments joined with dots. */
export function configKey(path: readonly string[]): string {
  return path.join(".")
}

/**
 * A key segment as words: "view-distance", "view_distance" and "viewDistance"
 * all read "View distance". A word written in capitals ("MOTD") keeps them.
 */
export function humanizeKey(segment: string): string {
  const words = segment
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .split(/[\s_.\-]+/)
    .filter(Boolean)
    .map((word) => (word.length > 1 && word === word.toUpperCase() ? word : word.toLowerCase()))
  if (!words.length) return segment
  const first = words[0]!
  words[0] = first.charAt(0).toUpperCase() + first.slice(1)
  return words.join(" ")
}

export function configFieldLabel(field: Pick<ConfigField, "path" | "label">): string {
  return field.label ?? humanizeKey(field.path[field.path.length - 1] ?? "")
}

// ── reading values ─────────────────────────────────────────────────────

const NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i

/**
 * A number out of what a file holds: a number, or text that is one ("20",
 * " 0.5 "). Empty is `null`; anything else is `undefined`, not a number.
 */
export function parseConfigNumber(value: unknown): number | null | undefined {
  if (value == null) return null
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined
  if (typeof value !== "string") return undefined
  const text = value.trim()
  if (!text) return null
  return NUMBER.test(text) ? Number(text) : undefined
}

const TRUE = new Set(["true", "yes", "on", "1"])
const FALSE = new Set(["false", "no", "off", "0"])

/** A yes or no out of what a file holds (true, "TRUE", "on", 1); `undefined` for anything else. */
export function parseConfigBool(value: unknown): boolean | undefined {
  if (typeof value === "boolean") return value
  if (typeof value === "number") return value === 1 ? true : value === 0 ? false : undefined
  if (typeof value !== "string") return undefined
  const text = value.trim().toLowerCase()
  return TRUE.has(text) ? true : FALSE.has(text) ? false : undefined
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

/** The value as its type means it, for comparing: "20" and 20 are one int, "true" and true one bool. Unreadable values stay as they are. */
export function coerceConfigValue(type: ConfigFieldType, value: unknown): unknown {
  if (type === "bool") return parseConfigBool(value) ?? value
  if (type === "int" || type === "float") {
    const n = parseConfigNumber(value)
    return n === undefined ? value : n
  }
  if (type === "list" && value == null) return []
  if (type === "map" && value == null) return {}
  return value
}

/** Equal as data: arrays item by item, plain objects key by key in any order, NaN equal to itself. */
export function configValueEquals(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a === "number" && typeof b === "number") return Number.isNaN(a) && Number.isNaN(b)
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
    return a.every((item, i) => configValueEquals(item, b[i]))
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const keys = Object.keys(a)
    if (keys.length !== Object.keys(b).length) return false
    return keys.every((key) => Object.prototype.hasOwnProperty.call(b, key) && configValueEquals(a[key], b[key]))
  }
  return false
}

/** The same value once each is read as the field's type. */
export function sameConfigValue(field: Pick<ConfigField, "type">, a: unknown, b: unknown): boolean {
  return configValueEquals(coerceConfigValue(field.type, a), coerceConfigValue(field.type, b))
}

/** The field has a default and `value` is not it. */
export function isModified(field: Pick<ConfigField, "type" | "default">, value: unknown): boolean {
  return field.default !== undefined && !sameConfigValue(field, value, field.default)
}

/** A value written out: text as it is, the rest as JSON ("true", "[1,2]"). */
export function formatConfigValue(value: unknown): string {
  if (value === undefined || value === null) return ""
  if (typeof value === "string") return value
  try {
    return JSON.stringify(value) ?? String(value)
  } catch {
    return String(value)
  }
}

/**
 * The control a field gets, read off the value in the file (not the edit, so
 * the control never changes under the typing): a value its type cannot read
 * ("abc" for an int) gets the raw text box, so nothing in the file is lost.
 */
export type ConfigControl = "switch" | "number" | "text" | "mctext" | "segmented" | "select" | "search" | "tags" | "map" | "raw"

/** At most this many short options are a segmented control. */
const SEGMENTED_MAX = 4
const SEGMENTED_LABEL = 12
/** Above this many options the select gets a search box and a virtual list. */
export const CONFIG_SEARCHABLE_FROM = 30

export function configControlOf(field: ConfigField): ConfigControl {
  const { type, value } = field
  switch (type) {
    case "bool":
      return value == null || parseConfigBool(value) !== undefined ? "switch" : "raw"
    case "int":
    case "float":
      return parseConfigNumber(value) !== undefined ? "number" : "raw"
    case "string":
      if (!(value == null || typeof value === "string" || typeof value === "number" || typeof value === "boolean")) return "raw"
      return field.markup ? "mctext" : "text"
    case "enum": {
      if (field.search) return "search"
      const options = field.options ?? []
      if (options.length > CONFIG_SEARCHABLE_FROM) return "search"
      const short = options.every((o) => (o.label ?? o.value).length <= SEGMENTED_LABEL && !o.description)
      return options.length > 0 && options.length <= SEGMENTED_MAX && short ? "segmented" : "select"
    }
    case "list":
      return value == null || Array.isArray(value) ? "tags" : "raw"
    case "map":
      return value == null || isPlainObject(value) ? "map" : "raw"
    default:
      return "raw"
  }
}

// ── lists and maps ─────────────────────────────────────────────────────

/** A list's items as the tags input shows them. */
export function listToStrings(value: unknown): string[] {
  return Array.isArray(value) ? value.map((item) => (typeof item === "string" ? item : formatConfigValue(item))) : []
}

/** Tags back to a list: numbers again where the list held numbers and the tag still reads as one. */
export function stringsToList(tags: readonly string[], original: unknown): unknown[] {
  const numeric = Array.isArray(original) && original.length > 0 && original.every((item) => typeof item === "number")
  return tags.map((tag) => {
    if (!numeric) return tag
    const n = parseConfigNumber(tag)
    return typeof n === "number" ? n : tag
  })
}

/** One entry of a map, as the editor's row. */
export interface ConfigMapRow {
  key: string
  value: string
}

export function mapToRows(value: unknown): ConfigMapRow[] {
  if (!isPlainObject(value)) return []
  return Object.entries(value).map(([key, item]) => ({ key, value: typeof item === "string" ? item : formatConfigValue(item) }))
}

/**
 * Rows back to a map. A row without a key is left out (it cannot be written);
 * a value keeps the type it had under that key, a number or a yes/no, while it
 * still reads as one.
 */
export function rowsToMap(rows: readonly ConfigMapRow[], original: unknown): Record<string, unknown> {
  const before = isPlainObject(original) ? original : {}
  const out: Record<string, unknown> = {}
  for (const row of rows) {
    const key = row.key.trim()
    if (!key) continue
    const was = before[key]
    let value: unknown = row.value
    if (typeof was === "number") {
      const n = parseConfigNumber(row.value)
      if (typeof n === "number") value = n
    } else if (typeof was === "boolean") {
      const b = parseConfigBool(row.value)
      if (b !== undefined) value = b
    }
    out[key] = value
  }
  return out
}

/** What is wrong with a map's rows, or nothing. */
export function mapRowsError(rows: readonly ConfigMapRow[], labels: Pick<ConfigFormLabels, "duplicateKey" | "emptyKey">): string | undefined {
  const seen = new Set<string>()
  for (const row of rows) {
    const key = row.key.trim()
    if (!key) {
      if (row.value.trim()) return labels.emptyKey
      continue
    }
    if (seen.has(key)) return fillLabel(labels.duplicateKey, { key })
    seen.add(key)
  }
  return undefined
}

// ── validation ─────────────────────────────────────────────────────────

/** A field's `pattern` as HTML reads it: the whole value must match. An invalid pattern checks nothing. */
export function configPattern(pattern: string | undefined): RegExp | null {
  if (!pattern) return null
  try {
    return new RegExp(`^(?:${pattern})$`, "u")
  } catch {
    return null
  }
}

export type ConfigValidationLabels = Pick<ConfigFormLabels, "invalidInteger" | "invalidNumber" | "tooSmall" | "tooLarge" | "pattern">

/** What is wrong with `value` for this field, or nothing. Empty is never wrong: the key then takes its default. */
export function validateConfigValue(field: ConfigField, value: unknown, labels: ConfigValidationLabels = CONFIG_FORM_LABELS): string | undefined {
  if (field.type === "int" || field.type === "float") {
    const n = parseConfigNumber(value)
    if (n === null) return undefined
    if (n === undefined) return field.type === "int" ? labels.invalidInteger : labels.invalidNumber
    if (field.type === "int" && !Number.isInteger(n)) return labels.invalidInteger
    if (field.min !== undefined && n < field.min) return fillLabel(labels.tooSmall, { min: field.min })
    if (field.max !== undefined && n > field.max) return fillLabel(labels.tooLarge, { max: field.max })
    return undefined
  }
  if (field.type === "string" || field.type === "raw") {
    const re = configPattern(field.pattern)
    const text = value == null ? "" : typeof value === "string" ? value : formatConfigValue(value)
    if (re && text && !re.test(text)) return labels.pattern
  }
  return undefined
}

// ── filtering and grouping ─────────────────────────────────────────────

/** The words of a filter, lower-cased. */
export function filterTerms(query: string): string[] {
  return query.toLowerCase().split(/\s+/).filter(Boolean)
}

const haystacks = new WeakMap<ConfigField, string>()

/** What the filter reads of a field (cached per field object): key, label, description. */
function haystackOf(field: ConfigField): string {
  let text = haystacks.get(field)
  if (text === undefined) {
    text = [configKey(field.path), configFieldLabel(field), field.description ?? ""].join("\n").toLowerCase()
    haystacks.set(field, text)
  }
  return text
}

/** Every term appears in the key, the label or the description. */
export function matchesConfigField(field: ConfigField, terms: readonly string[]): boolean {
  if (!terms.length) return true
  const text = haystackOf(field)
  return terms.every((term) => text.includes(term))
}

export function filterConfigFields(fields: readonly ConfigField[], query: string): ConfigField[] {
  const terms = filterTerms(query)
  return terms.length ? fields.filter((field) => matchesConfigField(field, terms)) : [...fields]
}

export interface ConfigSection {
  /** The section's name; the default group has `""`. */
  name: string
  fields: ConfigField[]
}

/** Fields by section, in the order sections first appear; fields without a section first, as `""`. */
export function groupConfigSections(fields: readonly ConfigField[]): ConfigSection[] {
  const bySection = new Map<string, ConfigField[]>()
  bySection.set("", [])
  for (const field of fields) {
    const name = field.section ?? ""
    let list = bySection.get(name)
    if (!list) bySection.set(name, (list = []))
    list.push(field)
  }
  return [...bySection].filter(([, list]) => list.length).map(([name, list]) => ({ name, fields: list }))
}

// ── changes ────────────────────────────────────────────────────────────

/**
 * The edits that still change something: entries whose field is gone, or
 * whose value is the one in the file again, are dropped. The same object
 * back when nothing was dropped.
 */
export function pruneConfigChanges(fields: readonly ConfigField[], changes: Readonly<Record<string, unknown>>): Readonly<Record<string, unknown>> {
  const byId = new Map(fields.map((field) => [configFieldId(field.path), field]))
  let out: Record<string, unknown> | null = null
  for (const [id, value] of Object.entries(changes)) {
    const field = byId.get(id)
    if (field && !sameConfigValue(field, value, field.value)) continue
    out ??= { ...changes }
    delete out[id]
  }
  return out ?? changes
}

/** `changes` with this field set to `value`, or without it when that is the value in the file. */
export function withConfigChange(changes: Readonly<Record<string, unknown>>, field: ConfigField, value: unknown): Record<string, unknown> {
  const id = configFieldId(field.path)
  const out = { ...changes }
  if (sameConfigValue(field, value, field.value)) delete out[id]
  else out[id] = value
  return out
}

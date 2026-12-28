import { matchesQuery } from "./tableFilter"
import type { ToneName } from "./tone"

/*
 * The shape every option-taking control shares. LpSelect, LpAutocomplete,
 * LpRadioGroup and LpSegmented each grew their own option type, and the same
 * idea ended up spelled four ways: an icon on one, a picture on another, a
 * disabled flag on none. One base means a list built for one control can be
 * handed to another, and a field added here reaches all of them.
 *
 * `label` is optional on the base because two controls render without one (an
 * icon-only segment, a suggestion that is its own value); the controls that
 * always print a name narrow it back to required.
 */
export interface LpOptionBase<V = string> {
  value: V
  label?: string
  /** A second, muted line under the label. */
  description?: string
  /** Iconify name shown before the label. */
  icon?: string
  /** A picture before the label: an avatar, a server icon. Wins over `icon` where both fit. */
  image?: string
  /** Shown but not choosable. */
  disabled?: boolean
  /** A colour dot before the label (a role's colour, a status): a tone name or any CSS colour. */
  color?: string
  /**
   * More words the option answers to in a search, never shown: other names,
   * an id, a translation ("de", "Deutsch" on "German"). Searching controls
   * match them as they match the label and the description.
   */
  keywords?: readonly string[]
}

/**
 * Whether an option answers what was typed, as every searching control in the
 * kit decides it: each word of the query appears somewhere in the label (the
 * value when there is none), the description or the keywords, in any order,
 * ignoring case and accents ("e" finds "ё" and "é"). An empty query matches all.
 * For an app filtering its own list the same way, or on its server.
 */
export function optionMatches(
  option: { value?: unknown; label?: string; description?: string; keywords?: readonly string[] },
  query: string,
): boolean {
  const label = option.label ?? (option.value === undefined || option.value === null ? "" : String(option.value))
  return matchesQuery([label, option.description ?? "", ...(option.keywords ?? [])].join("\n"), query)
}

/** A short tag beside an option's label ("Recommended", "Beta"): its words, or its words and an LpBadge tone. */
export type OptionBadge = string | { text: string; tone?: ToneName | "outline" }

/** An option's badge as LpBadge takes it, or null for none. */
export function badgeOf(badge: OptionBadge | undefined): { text: string; tone: ToneName | "outline" } | null {
  if (!badge) return null
  return typeof badge === "string" ? { text: badge, tone: "neutral" } : { text: badge.text, tone: badge.tone ?? "neutral" }
}

/** The muted line under an option: its description, else why a disabled one cannot be picked. */
export function descriptionOf(option: { description?: string; disabled?: boolean; disabledReason?: string }): string | undefined {
  return option.description || (option.disabled && option.disabledReason) || undefined
}

/** What a picked value stands for: a name for an id, with an optional muted hint and picture. */
export interface OptionSelection {
  label: string
  hint?: string
  image?: string
}

/* A group of choices laid out as cards (LpRadioGroup and LpCheckboxGroup, variant="cards"). */
export const CHOICE_GRID = "grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-2"
/** One choice card: a bordered tile tinted when its control inside is checked. */
export const CHOICE_CARD =
  "items-start rounded-card border border-line p-3 transition-[border-color,background-color] duration-[var(--duration-fast)] has-[[data-state=checked]]:border-brand has-[[data-state=checked]]:bg-brand-soft has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:enabled]:hover:border-line-strong"

/**
 * An ordinal before each choice (LpRadioGroup and LpCheckboxGroup `marker`):
 * `letter` A, B, C (a quiz's answers), `number` 1, 2, 3, or a function of the
 * option's index for anything else (Roman numerals, a key to press).
 */
export type ChoiceMarker = "letter" | "number" | ((index: number) => string)

/** The marker's words for the option at `index`: A..Z, then AA, AB, and so on. */
export function choiceMarker(marker: ChoiceMarker, index: number): string {
  if (typeof marker === "function") return marker(index)
  if (marker === "number") return String(index + 1)
  let n = index
  let out = ""
  do {
    out = String.fromCharCode(65 + (n % 26)) + out
    n = Math.floor(n / 26) - 1
  } while (n >= 0)
  return out
}

/* Beside a choice's words, each stands in the middle of their first line, whatever the size of the text. */
export const FIRST_LINE = {
  control: "mt-[calc((1lh-18px)/2)]",
  icon: "mt-[calc((1lh-16px)/2)]",
  marker: "-mt-0.5",
}

/* The marker's tile: filled with the brand when the option it sits in is checked. */
export const CHOICE_MARKER =
  "grid h-6 min-w-6 shrink-0 place-items-center rounded-tile border border-line-strong px-1 text-xs font-semibold tabular-nums text-muted-strong transition-[background-color,border-color,color] duration-(--duration-fast) ease-(--ease-emphasized) motion-reduce:transition-none [label:has([data-state=checked])_&]:border-brand [label:has([data-state=checked])_&]:bg-brand [label:has([data-state=checked])_&]:text-ink-inverse"

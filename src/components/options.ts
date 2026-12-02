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

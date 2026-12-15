import { computed, type ComputedRef } from "vue"
import type { IconifyJSON } from "@iconify/vue"
import { useLpConfig } from "../composables/useLpConfig"
import type { LoaderVariant } from "../components/LpLoader.vue"
import type { ShaderPreset } from "../components/shaderBackdrop"
import type { SoundPack } from "../sound/patches"
import type { UiParts } from "../composables/useUi"

/*
 * A look is the part of a style the theme's tokens cannot carry: which icons
 * draw a name, how motion moves, and which variant a component takes when the
 * app did not name one. A theme says what colour and shape things are; a look
 * says what they are drawn with. They are separate so either can change alone
 * (the pixel look over a light theme, the default look over the pixel theme).
 *
 * An app sets one with the kit config, app-wide or for a subtree:
 *
 *   app.use(lpConfig({ look: pixelLook }))
 *
 * Nothing in the app changes: it keeps writing "lucide:check" and
 * <LpLoader />; the look decides that they render as a pixel check and a grid.
 * An explicit prop always wins over the look.
 */
export interface LookIcons {
  /** iconify prefix of the set the look draws with. */
  prefix: string
  /** lucide name → name in that set. A lucide name without a pair stays lucide. */
  map: Readonly<Record<string, string>>
  /** The icons the map points at, registered on first use so they render offline. */
  collection: IconifyJSON
}

export interface Look {
  name: string
  icons?: LookIcons
  /**
   * `stepped` swaps the kit's easing curves for steps, so every transition
   * moves in a few discrete frames (the pixel look); `spring` for calmer,
   * Apple-like curves and livelier presses (the soft look). Applied through the
   * `data-lp-motion` attribute, which `lpConfig` sets on the document; a
   * subtree that wants it on its own puts the attribute on its wrapper.
   */
  motion?: "smooth" | "stepped" | "spring"
  /**
   * `pill` draws single-line fields (inputs, selects, comboboxes, number, date
   * and time fields) as capsules, matching pill buttons, tabs and segments
   * (the soft and graphite looks); a multi-line textarea keeps the control
   * radius. Like every pill it follows the theme's corners down when they are
   * lowered (`--radius-pill`). Applied through the `data-lp-shape` attribute,
   * which `lpConfig` sets on the document; a subtree that wants it on its own
   * puts the attribute on its wrapper.
   */
  shape?: "control" | "pill"
  /** LpLoader's variant when none is given. */
  loader?: LoaderVariant
  /** LpProgress's variant when none is given. */
  progress?: "bar" | "ring" | "ascii"
  /** LpShaderBackdrop's preset when none is given. */
  backdrop?: ShaderPreset
  /** The interface sound pack when the config names none (see `useSound`). */
  sound?: SoundPack
  /** How LpToaster lays its toasts out when it is not told: a column, or a stack that fans open on hover. */
  toasts?: "list" | "stack"
  /**
   * How LpSegmented, LpTabs and LpBottomNav mark the selection when not told:
   * `slide` (a pill that flies to the new item) or `jelly` (it stretches over
   * the old and new items, then lands with a wobble; see `useJellyPill`).
   */
  pill?: "slide" | "jelly"
  /**
   * How quiet controls mark the selected item when the app did not tint it:
   * LpTabs (contained and plain), LpSegmented and the sidebar's current row.
   * `raised` (the default) lifts it as a small card with a border and shadow,
   * and the sidebar row takes the brand's soft fill; `fill` is a lighter fill
   * of the surface (`--color-selected`) with no border, shadow or brand, so
   * the brand is left to the one primary action (the graphite look).
   */
  selection?: "raised" | "fill"
  /** Classes for components' parts that come with the look: under the app's config, over the kit's own. See `useUi`. */
  ui?: UiParts
}

/** The look in effect for the caller, from the kit config; the empty look when none is set. */
export function useLook(): ComputedRef<Look> {
  const config = useLpConfig()
  return computed(() => config.value.look ?? { name: "default" })
}

/** Whether the look marks a selection with a plain lighter fill (`Look.selection`). */
export function useFillSelection(): ComputedRef<boolean> {
  const look = useLook()
  return computed(() => look.value.selection === "fill")
}

/*
 * The soft look: minimal and modern, moving the way Apple's interfaces do.
 *
 *   import { softLook, paperTheme } from "@leavepulse/ui"
 *   app.use(lpConfig({ look: softLook }))
 *   useTheme().setTheme(paperTheme)       // or paperDarkTheme; optional
 *
 * What it changes:
 * - motion: `spring` — entrances glide out on a long soft tail, sheets fold on
 *   iOS's curve, presses spring a hair past rest and back;
 * - shapes: pill buttons, segmented controls and single-line fields (following
 *   the theme's corners down when they are lowered), cards without a border (a
 *   hairline inset ring instead), a soft lift;
 * - toasts: stacked, fanning open on hover;
 * - selection pills (segmented, tabs, bottom nav): jelly, stretching over the
 *   old and new item and landing with a wobble; the bottom nav's current page
 *   opens to show its label;
 * - sound: the glass pack.
 *
 * paperTheme / paperDarkTheme are the palettes it was drawn against: warm
 * paper greys, near-black ink, a monochrome brand (black pills on light,
 * white on dark), a blue focus ring, larger corners. The look works over any
 * theme, the theme over any look.
 */
import type { Look } from "./looks/look"

export const softLook: Look = {
  name: "soft",
  motion: "spring",
  sound: "glass",
  toasts: "stack",
  pill: "jelly",
  shape: "pill",
  ui: {
    button: { root: "rounded-pill" },
    card: { root: "border-transparent shadow-[inset_0_0_0_1px_var(--color-line),0_1px_16px_rgb(0_0_0/0.06)]" },
    segmented: { root: "rounded-pill border-transparent", item: "rounded-pill", pill: "rounded-pill border-transparent shadow-[0_1px_6px_rgb(0_0_0/0.08)]" },
    tabs: { list: "rounded-pill", trigger: "rounded-pill", indicator: "rounded-pill" },
    sortableList: { row: "border-transparent shadow-[inset_0_0_0_1px_var(--color-line)]" },
    // Headings in sentence case: capitals with wide tracking are the dashboard look this one is not.
    sidebar: { section: "normal-case tracking-normal text-xs font-medium", group: "normal-case tracking-normal text-[13px] font-medium" },
  },
}

/** The palettes the soft look was drawn against; also in `presets` (paper, paperDark). */
export { paper as paperTheme, paperDark as paperDarkTheme } from "./theme/presets"

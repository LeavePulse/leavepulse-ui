/*
 * The graphite look: a calm working tool. Depth by fill rather than borders,
 * one accent for the primary action, large corners, few lines.
 *
 *   import { graphiteLook, graphiteTheme } from "@leavepulse/ui"
 *   app.use(lpConfig({ look: graphiteLook }))
 *   useTheme().setTheme(graphiteTheme)    // or graphiteLightTheme; optional
 *
 * What it changes:
 * - selection: a tab, a segment or the sidebar's current row is marked by a
 *   lighter fill (`--color-selected`), not by a raised card or the brand, so
 *   the brand reads as "the thing to press" wherever it appears;
 * - shapes: pill buttons, tabs, segments and single-line fields, following the
 *   theme's corners down when they are lowered; cards with no border and no
 *   shadow, standing on their fill alone; controls' tracks on the inset fill;
 * - type: group headings in sentence case (capitals are kept for LpSection's
 *   `eyebrow`, the one place they belong);
 * - motion: `spring`, the calm curves, with the sliding pill (no jelly: this
 *   is a tool used all day, not a toy);
 * - toasts: a list, as they arrive.
 *
 * The page structure it was drawn with is LpPage (width presets, one primary
 * action), LpSection `level="eyebrow"`, LpStat `variant="tile"` in an
 * LpStatGroup, LpPersonRow / LpObjectRow and LpFilterBar; it works without
 * them, and they work under any look.
 *
 * graphiteTheme / graphiteLightTheme are the palettes it was drawn against:
 * near black (or near white) with one step of fill per level of depth, hairline
 * lines at 6 %, a single blue, 20px cards and 12px controls and tiles.
 */
import type { Look } from "./looks/look"

export const graphiteLook: Look = {
  name: "graphite",
  motion: "spring",
  pill: "slide",
  toasts: "list",
  selection: "fill",
  shape: "pill",
  ui: {
    button: { root: "rounded-pill" },
    card: { root: "border-transparent shadow-none" },
    segmented: { root: "rounded-pill", item: "rounded-pill", pill: "rounded-pill" },
    tabs: { list: "rounded-pill", trigger: "rounded-pill", indicator: "rounded-pill" },
    sortableList: { row: "border-transparent bg-surface-inset" },
    sidebar: {
      rail: "border-transparent",
      section: "normal-case tracking-normal text-xs font-medium",
      group: "normal-case tracking-normal text-[13px] font-medium",
    },
  },
}

/** The palettes the graphite look was drawn against; also in `presets` (graphite, graphiteLight). */
export { graphite as graphiteTheme, graphiteLight as graphiteLightTheme } from "./theme/presets"

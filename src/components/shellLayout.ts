/*
 * The application frame as a grid of named areas, so a layout is a map and
 * not a nesting of wrappers: the header, the sidebar, the page and its aside
 * keep their places in the markup whatever the arrangement, and nothing is
 * remounted when it changes.
 *
 *   sidebar        the rail beside everything, the header beside the page (the kit's default)
 *   header-first   the header across the whole width, the rail under it
 *   topbar         no rail: the navigation lives in the header (and a drawer on a phone)
 *
 * `side` puts the rail on the right. Rows: header, the row of sub-pages
 * (context), the page, a music player's bar, the bottom bar. An area nothing fills takes no room,
 * so one map serves a shell with or without an aside, sub-pages or a bar.
 *
 * Shared by LpAppShell and the LpShell parts an app composes its own frame from.
 */

export type ShellLayout = "sidebar" | "header-first" | "topbar"
export type ShellSide = "left" | "right"

export const SHELL_ROWS = "auto auto minmax(0,1fr) auto auto"

/** grid-template-areas and grid-template-columns for a layout. */
export function shellGrid(layout: ShellLayout, side: ShellSide): { areas: string; columns: string } {
  if (layout === "topbar") {
    return { areas: `"header header" "context context" "main aside" "player player" "bottom bottom"`, columns: "minmax(0,1fr) auto" }
  }
  const across = layout === "header-first"
  if (side === "right") {
    return {
      areas: [
        across ? `"header header header"` : `"header header sidebar"`,
        `"context context sidebar"`,
        `"main aside sidebar"`,
        `"player player sidebar"`,
        `"bottom bottom sidebar"`,
      ].join(" "),
      columns: "minmax(0,1fr) auto auto",
    }
  }
  return {
    areas: [
      across ? `"header header header"` : `"sidebar header header"`,
      `"sidebar context context"`,
      `"sidebar main aside"`,
      `"sidebar player player"`,
      `"sidebar bottom bottom"`,
    ].join(" "),
    columns: "auto minmax(0,1fr) auto",
  }
}

/**
 * Where the rail stays while the window scrolls the page: the full height of
 * the window beside a header that starts after it, or the height under a
 * header that runs across it.
 */
export function railSticky(layout: ShellLayout, windowScrolls: boolean): string {
  if (!windowScrolls) return "flex min-h-0"
  return layout === "header-first"
    ? "sticky top-(--lp-shell-header) flex h-[calc(100dvh-var(--lp-shell-header))] self-start transition-[top,height] duration-[var(--duration-medium)] ease-[var(--ease-settle)]"
    : "sticky top-0 flex h-dvh self-start"
}

/**
 * The page standing as a card beside the rail (`inset`): the header is its
 * top, the page its body, both on the raised surface with a margin of the
 * frame's colour around them. Sides follow the rail.
 */
export function insetClasses(side: ShellSide, layout: ShellLayout = "sidebar"): { header: string; main: string } {
  const away = side === "right" ? "ms-2" : "me-2"
  // A header across the whole width is the frame's, not the card's: the page alone is the card.
  if (layout === "header-first") return { header: "", main: `m-2 ${side === "right" ? "me-0" : "ms-0"} rounded-card border border-line bg-surface-raised` }
  return {
    header: `mt-2 ${away} rounded-t-card border-x border-t border-line bg-surface-raised`,
    main: `mb-2 ${away} rounded-b-card border-x border-b border-line bg-surface-raised`,
  }
}

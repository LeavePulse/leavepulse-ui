/*
 * Shared sidebar types. Lives in its own module so LpSidebar and its internal
 * LpSidebarNav body can both import them without a component-to-component cycle.
 * Re-exported from LpSidebar.vue for back-compat with existing import sites.
 */

import { inject, type Component, type ComputedRef, type InjectionKey } from "vue"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import type { LinkTarget } from "./link"
import type { MeterTone } from "./meter"
import type { StatusKind } from "./status"

/** One of an app's contexts in the rail header switcher (LpContextSwitcher). */
export interface AppContext {
  id: string
  label: string
  icon?: string
}

export interface SidebarItem {
  id: string
  label: string
  icon?: string
  /**
   * Render as a link instead of a button. An app-relative path goes through
   * the link component from provideLpConfig (NuxtLink under the Nuxt module),
   * so it navigates client-side; other URLs render a plain anchor.
   */
  href?: string
  /** Router destination (rendered through the configured link component). */
  to?: string | Record<string, unknown>
  /** Count chip on the right (number or short string). */
  badge?: number | string
  disabled?: boolean
  /** Right-click menu for this item (e.g. "Open in new tab", "Pin"). */
  menu?: ContextMenuItemDef[]
  /**
   * Heading of that menu. Defaults to `label` (with `icon` beside it), so the
   * menu says which item it acts on; an empty string drops the heading.
   */
  menuTitle?: string
  /**
   * Extra terms the sidebar's filter should match, beyond the label. For the
   * item people look for under a name it does not carry — "Billing" found by
   * "invoice", a page found by the feature it used to be called.
   */
  keywords?: string[]
  /**
   * Pages under this one, one level deep: folded under the row and opened
   * while one of them is the current page, so a section's tabs are a click
   * away without opening the section first. In a compact sidebar they open in
   * a card beside the icon.
   */
  /** One level: search, the active row and the rail stop at these pages, nothing under them is drawn. */
  children?: SidebarItem[]
  /** A dot instead of a count: something new here that has no number to it. */
  dot?: boolean
  /**
   * What state the thing behind this row is in (a server, a bot): a light on
   * the corner of its icon in the open and the compact sidebar, as LpStatus
   * draws it, with the word in the compact card and for a screen reader.
   */
  status?: { state: StatusKind; label?: string; tone?: MeterTone }
  /**
   * The keys that open this page ("G D"), shown at the row's end on hover and
   * in the compact card. Display only: the app binds the keys.
   */
  hotkey?: string
  /**
   * What the page holds, shown in a card beside the row once the pointer has
   * rested on it (`previewDelay`): a glance before going there.
   */
  preview?: Component
  /**
   * The hint-system page (or pages) this row opens. With the sidebar's
   * `hints`, the row carries a dot while that page has news nobody has read,
   * and loses it once the news is read there.
   */
  hintPage?: string | string[]
  /**
   * Work started on this page is still running (a publish, a deploy): a thin
   * bar along the row's foot, sweeping while `true`, filled to a fraction
   * while a number from 0 to 1. Leaving the page no longer hides that it is
   * not done.
   */
  busy?: boolean | number
}

export interface SidebarSection {
  /** Optional heading above the group. */
  title?: string
  items: SidebarItem[]
  /**
   * The heading folds the group away when clicked. Needs a `title` — there is
   * nothing to click otherwise.
   *
   * A long nav is read by scanning headings, not items: past a certain length
   * every item is equally far from the eye, and folding the groups that are
   * not today's work restores that. Which groups start folded is the app's
   * call (see `collapsedIds`), not this component's.
   */
  collapsible?: boolean
  /**
   * Stable key for remembering this group's folded state. Defaults to `title`;
   * set it when the title is translated, so the memory survives a language
   * change.
   */
  key?: string
  /** Icon for the heading — shown when the group is collapsible. */
  icon?: string
  /**
   * A count or short word at the heading's end ("3", "new"), for the group as
   * a whole. On a folding group it takes the place of the item count shown
   * while folded; in a compact rail it marks the group's icon with a dot.
   */
  badge?: number | string
  /**
   * One action for the group, a "+" at the heading's end: a new project, a
   * new channel. Shown while the heading is hovered or focused (always on
   * touch), and as an icon under the group's rows in a compact rail. Needs a
   * `title`.
   */
  action?: SidebarSectionAction
}

/** A section heading's action: a link (`to`, `href`) or a button (`onSelect`). */
export interface SidebarSectionAction {
  /** What it does ("New project"): its accessible name and tooltip. */
  label: string
  /** Defaults to a plus. */
  icon?: string
  to?: LinkTarget
  href?: string
  onSelect?: () => void
}

/**
 * Row size of the rail. `md` is the default; `lg` gives a short nav (four to
 * eight pages, a small app) taller rows, larger text and more air between
 * groups, so it fills the rail instead of huddling at its top; `sm` packs a
 * long one.
 */
export type SidebarSize = "sm" | "md" | "lg"

/**
 * What a sidebar tells the blocks in its slots: whether the rail is down to
 * icons, and whether those are the labelled rail's wider tiles.
 */
export interface SidebarScope {
  compact: ComputedRef<boolean>
  labelled: ComputedRef<boolean>
}

export const SIDEBAR_SCOPE: InjectionKey<SidebarScope> = Symbol.for("@leavepulse/ui:sidebar")

/**
 * A block's place in the rail: its own `compact` prop, else the sidebar's.
 * `start` is the block's start padding: 6px, or 16px in the labelled rail's
 * wider column, so a 36px icon stays centred where the rows' icons are.
 */
export function useSidebarScope(own: () => boolean | undefined): { compact: () => boolean; start: () => string } {
  const scope = inject(SIDEBAR_SCOPE, null)
  const compact = () => own() ?? scope?.compact.value ?? false
  return { compact, start: () => (compact() && scope?.labelled.value ? "ps-4" : "ps-1.5") }
}

/**
 * Something on this page or a page under it is waiting: a count, news, a dot.
 * A row or a group whose pages are out of sight shows it for them.
 */
export function waiting(item: SidebarItem): boolean {
  return item.badge != null || !!item.dot || !!item.children?.some(waiting)
}

/**
 * Wording of the sidebar's footer blocks (LpSidebarMeta, and the same words in
 * LpSidebarAccount's menu). `{version}` is the version given.
 */
export type SidebarMetaLabels = {
  version: string
  update: string
  restart: string
  help: string
}

export const SIDEBAR_META_LABELS: SidebarMetaLabels = {
  version: "Version {version}",
  update: "Update ready",
  restart: "Restart to update",
  help: "Help",
}

/*
 * The add-on catalogue's shapes and the logic its components share: one search
 * hit, an install plan, an installed add-on, and the pure helpers over them
 * (keys, initials, which side a hit runs on, the plan's groups and totals, the
 * filter state). Provider-neutral: a provider is a plain string ("modrinth",
 * "hangar", "curseforge", …) and nothing here fetches; the app does, and
 * hands the results in.
 */
import type { LightboxItem } from "./lightbox"
import { compactNumber } from "./format"

/** Which catalogue an add-on comes from: "modrinth", "hangar", "curseforge", … */
export type AddonProvider = string

/** One project in one catalogue. */
export interface AddonRef {
  provider: AddonProvider
  id: string
}

/** One version (file) of one project in one catalogue. */
export interface AddonVersionRef {
  provider: AddonProvider
  projectId: string
  versionId: string
}

/** Whether a project runs on that side. */
export type AddonSideSupport = "required" | "optional" | "unsupported"

/** One search result. */
export interface AddonHit {
  ref: AddonRef
  title: string
  author?: string
  icon?: string
  summary?: string
  downloads?: number
  follows?: number
  updatedAt?: string
  categories?: string[]
  clientSide?: AddonSideSupport
  serverSide?: AddonSideSupport
  /**
   * Whether the author lets a third party download the file. "blocked" (a
   * CurseForge project that opted out) is shown, but cannot be added.
   */
  distribution?: "allowed" | "blocked" | "unknown"
  licence?: string
  sourceUrl?: string
}

/** One file an install plan brings in. */
export interface AddonPlanItem {
  ref: AddonVersionRef
  name: string
  kind: string
  reason: "selected" | "dependency"
  size?: number
}

/** What installing the picked add-ons comes to, worked out by the backend. */
export interface AddonPlan {
  planId?: string
  items: AddonPlanItem[]
  conflicts: { a: AddonVersionRef; b: AddonVersionRef; reason: string }[]
  unsatisfied: { ref: AddonVersionRef | AddonRef; reason: string }[]
  blocked: { ref: AddonRef; reason: string }[]
  totalSize?: number
}

/** One add-on already in place. */
export interface InstalledAddon {
  ref: AddonRef
  name: string
  version: string
  enabled: boolean
  /** A newer version the catalogue offers; the row shows an Update action for it. */
  updateAvailable?: AddonVersionRef
  /** "manual": a file placed by hand, which the catalogue neither updates nor removes. */
  source: "catalog" | "manual"
  icon?: string
  /**
   * Where the add-on stands on the server, for a host that applies changes at
   * the next start: "pending" (installs then), "removing" (goes then; its
   * Update and Remove wait), "failed" (the install did not take). Unset or
   * "applied": in place, nothing shown.
   */
  state?: InstalledAddonState
}

/** Where an installed add-on stands: in place, waiting for the next start, or failed. */
export type InstalledAddonState = "applied" | "pending" | "failed" | "removing"

/** One version on a project's profile. */
export interface AddonVersion {
  ref: AddonVersionRef
  /** The release's name ("Sodium 0.6.0 for Fabric"). */
  name: string
  /** The version number ("0.6.0"), when the name is not just that. */
  number?: string
  channel?: "release" | "beta" | "alpha"
  publishedAt?: string
  downloads?: number
  size?: number
  /** Game versions, loaders or platforms it is made for, shown as tags. */
  targets?: string[]
  /** Fits the server or instance it would go into. false is listed only when the compatible filter is off. */
  compatible?: boolean
  /** Already installed. */
  installed?: boolean
}

/** One dependency on a project's profile. */
export interface AddonDependency {
  ref: AddonRef
  name: string
  kind: "required" | "optional" | "incompatible" | "embedded"
  icon?: string
}

/** A link on a project's profile (issues, wiki, a donation page). */
export interface AddonLink {
  label: string
  url: string
  icon?: string
}

/** A project's whole profile: the hit, and what the detail page adds. */
export interface AddonProject extends AddonHit {
  /** The long description, as plain text. A `#description` slot renders markdown or HTML instead. */
  description?: string
  gallery?: LightboxItem[]
  links?: AddonLink[]
}

/** The browser's filter state (v-model:filters). */
export interface AddonFilters {
  /** Category values, any of which a hit may have; for the app's query. */
  categories: string[]
  /** The order, one of the `sorts` values; for the app's query. */
  sort?: string
  /** Hits that run on this side ("any": all). Applied to the hits shown as well. */
  side: AddonSideFilter
  /** Show hits whose author blocks third-party downloads. Off hides them from the list. */
  showBlocked: boolean
}

export type AddonSideFilter = "any" | "client" | "server"

export const DEFAULT_ADDON_FILTERS: AddonFilters = { categories: [], sort: undefined, side: "any", showBlocked: true }

/** One choice of a category or an order. */
export interface AddonOption {
  value: string
  label: string
}

/* ------------------------------------------------------------------ keys */

/** "modrinth:AANobbMI": one string per project, for keys and sets. */
export function addonKey(ref: AddonRef | AddonVersionRef): string {
  return `${ref.provider}:${"projectId" in ref ? ref.projectId : ref.id}`
}

/** "modrinth:AANobbMI@mc1.21-0.6.0": one string per version. */
export function addonVersionKey(ref: AddonVersionRef): string {
  return `${ref.provider}:${ref.projectId}@${ref.versionId}`
}

/** The project a version belongs to. */
export function projectOf(ref: AddonVersionRef | AddonRef): AddonRef {
  return "projectId" in ref ? { provider: ref.provider, id: ref.projectId } : ref
}

export function sameAddon(a: AddonRef | AddonVersionRef, b: AddonRef | AddonVersionRef): boolean {
  return addonKey(a) === addonKey(b)
}

/* ------------------------------------------------------------- display */

/**
 * Two letters for a project without a logo. Catalogue names are often slugs
 * ("fabric-api", "worldedit_bukkit") or run together ("WorldEdit"), so words
 * are split at spaces, dashes, underscores, dots and a lower-to-upper step.
 * Split by code point, so an emoji or an astral letter is not cut in half.
 */
export function addonInitials(title: string): string {
  const words = title
    .replace(/([\p{Ll}\d])(\p{Lu})/gu, "$1 $2")
    .split(/[\s\-_.:/]+/)
    .map((word) => word.replace(/[^\p{L}\p{N}]/gu, ""))
    .filter(Boolean)
  if (!words.length) return "?"
  const first = Array.from(words[0]!)
  const letters = words.length > 1 ? [first[0], Array.from(words[1]!)[0]] : first.slice(0, 2)
  return letters.join("").toLocaleUpperCase()
}

/** A count as a catalogue shows it: 1 234 567 → "1.2M", in the locale's decimal mark. */
export function formatAddonCount(value: number | undefined, locale?: string): string {
  if (value === undefined || !Number.isFinite(value)) return "—"
  return compactNumber(Math.max(0, value), { locale, plainDecimals: 0 })
}

/** Where a hit runs: "both", "client", "server", or null when the catalogue does not say. */
export function addonSide(hit: Pick<AddonHit, "clientSide" | "serverSide">): "both" | "client" | "server" | null {
  const runs = (side: AddonSideSupport | undefined) => side === "required" || side === "optional"
  const client = runs(hit.clientSide)
  const server = runs(hit.serverSide)
  if (client && server) return "both"
  if (client) return "client"
  if (server) return "server"
  return null
}

/** Whether a hit can be added: not when its author blocks third-party downloads. */
export function addonBlocked(hit: Pick<AddonHit, "distribution">): boolean {
  return hit.distribution === "blocked"
}

/* ------------------------------------------------------------- filters */

/** How many filters are in force, for a badge on a Filters button. The order is not one. */
export function activeAddonFilters(filters: AddonFilters): number {
  return filters.categories.length + (filters.side !== "any" ? 1 : 0) + (filters.showBlocked ? 0 : 1)
}

/** The filters cleared, keeping the order. */
export function clearAddonFilters(filters: AddonFilters): AddonFilters {
  return { ...DEFAULT_ADDON_FILTERS, sort: filters.sort }
}

/** The filter state with a category ticked or unticked. */
export function toggleAddonCategory(filters: AddonFilters, value: string): AddonFilters {
  const categories = filters.categories.includes(value)
    ? filters.categories.filter((c) => c !== value)
    : [...filters.categories, value]
  return { ...filters, categories }
}

/** Whether a hit passes the filters the list applies itself: the side and the blocked switch. */
export function addonMatches(hit: AddonHit, filters: AddonFilters): boolean {
  if (!filters.showBlocked && addonBlocked(hit)) return false
  if (filters.side === "any") return true
  const side = addonSide(hit)
  // A catalogue that does not say (CurseForge) is not hidden for it.
  if (side === null) return true
  return side === "both" || side === filters.side
}

/** A version passes the compatible filter: anything not marked incompatible. */
export function addonVersionsShown(versions: AddonVersion[], compatibleOnly: boolean): AddonVersion[] {
  return compatibleOnly ? versions.filter((v) => v.compatible !== false) : versions
}

/* ---------------------------------------------------------------- plan */

export interface AddonPlanGroups {
  selected: AddonPlanItem[]
  dependencies: AddonPlanItem[]
  /** The plan's own total, else the sum of the sizes known. */
  totalSize: number | undefined
  /** Some item's size is not known, so the total is a floor. */
  partialSize: boolean
  /** Anything that stops the install: a conflict, an unsatisfied dependency or a blocked file. */
  problems: number
}

/** The plan split into what was picked and what it brings with it, with the total. */
export function groupAddonPlan(plan: AddonPlan | null | undefined): AddonPlanGroups {
  const items = plan?.items ?? []
  const selected = items.filter((i) => i.reason === "selected")
  const dependencies = items.filter((i) => i.reason === "dependency")
  const sized = items.filter((i) => typeof i.size === "number")
  const sum = sized.length ? sized.reduce((total, i) => total + (i.size ?? 0), 0) : undefined
  return {
    selected,
    dependencies,
    totalSize: plan?.totalSize ?? sum,
    partialSize: plan?.totalSize === undefined && sized.length > 0 && sized.length < items.length,
    problems: (plan?.conflicts.length ?? 0) + (plan?.unsatisfied.length ?? 0) + (plan?.blocked.length ?? 0),
  }
}

/**
 * The name a plan gives a ref: the item for that project, else the names the
 * app knows (`known`: hits it has shown), else the bare id.
 */
export function addonPlanName(
  plan: AddonPlan | null | undefined,
  ref: AddonRef | AddonVersionRef,
  known?: (ref: AddonRef) => string | undefined,
): string {
  const key = addonKey(ref)
  const item = plan?.items.find((i) => addonKey(i.ref) === key)
  if (item) return item.name
  const project = projectOf(ref)
  return known?.(project) ?? project.id
}

/** Whether a plan holds a project (as either reason). */
export function addonInPlan(plan: AddonPlan | null | undefined, ref: AddonRef): boolean {
  const key = addonKey(ref)
  return !!plan?.items.some((i) => addonKey(i.ref) === key)
}

/* ----------------------------------------------------------- installed */

/** The add-ons an Update all would update: catalogue ones with a newer version, not on their way out. */
export function updatableAddons(list: InstalledAddon[]): InstalledAddon[] {
  return list.filter((a) => a.source === "catalog" && !!a.updateAvailable && !addonLocked(a))
}

/** An add-on going at the next start: nothing more can be done to it until then. */
export function addonLocked(addon: Pick<InstalledAddon, "state">): boolean {
  return addon.state === "removing"
}

/** The badge a state shows after the name: its label key and tone. None for an add-on in place. */
export interface AddonStateBadge {
  label: "statePending" | "stateRemoving" | "stateFailed"
  tone: "info" | "neutral" | "danger"
}

const STATE_BADGES: Record<Exclude<InstalledAddonState, "applied">, AddonStateBadge> = {
  pending: { label: "statePending", tone: "info" },
  removing: { label: "stateRemoving", tone: "neutral" },
  failed: { label: "stateFailed", tone: "danger" },
}

export function addonStateBadge(addon: Pick<InstalledAddon, "state">): AddonStateBadge | null {
  return addon.state && addon.state !== "applied" ? STATE_BADGES[addon.state] : null
}

/** The add-ons named by `keys` (addonKey), in the list's order. */
export function addonsByKey(list: InstalledAddon[], keys: readonly (string | number)[]): InstalledAddon[] {
  const wanted = new Set(keys.map(String))
  return list.filter((a) => wanted.has(addonKey(a.ref)))
}

/* -------------------------------------------------------------- labels */

/** The words of the add-on components (scope "addons"). */
export const ADDON_LABELS = {
  // A hit
  by: "by {author}",
  downloads: "{count} downloads",
  follows: "{count} followers",
  updated: "Updated",
  add: "Add",
  inPlan: "In plan",
  remove: "Remove",
  blocked: "Not downloadable",
  blockedReason: "The author does not allow downloads outside the catalogue's own site, so it cannot be installed from here.",
  sideClient: "Client",
  sideServer: "Server",
  sideBoth: "Client and server",
  openDetails: "Details",
  openSource: "Open source page",
  copyName: "Copy name",
  // The browser
  search: "Search add-ons",
  searchShortcut: "Search the catalogue",
  shortcutsGroup: "Add-ons",
  filters: "Filters",
  categories: "Categories",
  anyCategory: "Any category",
  sort: "Sort",
  side: "Runs on",
  sideAny: "Any",
  showBlocked: "Show not downloadable",
  clearFilters: "Clear filters",
  loadMore: "Load more",
  results: "Results",
  resultCount: "{count} results",
  empty: "Nothing matches",
  emptyHint: "Try other words, or fewer filters.",
  error: "The catalogue did not answer",
  retry: "Try again",
  // The profile
  loading: "Loading…",
  description: "Description",
  noDescription: "No description.",
  gallery: "Gallery",
  noGallery: "No pictures.",
  versions: "Versions",
  compatibleOnly: "Compatible only",
  noVersions: "No versions to show.",
  pickVersion: "Pick this version",
  installed: "Installed",
  copyVersion: "Copy version number",
  channelRelease: "Release",
  channelBeta: "Beta",
  channelAlpha: "Alpha",
  dependencies: "Dependencies",
  noDependencies: "No dependencies.",
  depRequired: "Required",
  depOptional: "Optional",
  depIncompatible: "Incompatible",
  depEmbedded: "Embedded",
  licence: "Licence: {licence}",
  source: "Source",
  links: "Links",
  addVersion: "Add to plan",
  // The plan
  plan: "Install plan",
  selected: "Selected",
  dependency: "Dependency",
  dependenciesGroup: "Brought in as dependencies",
  dependencyHint: "Comes with what was picked; remove that to drop it.",
  planEmpty: "Nothing picked yet",
  planEmptyHint: "Add add-ons from the catalogue to see what installing them takes.",
  summary: "{selected} picked, {dependencies} dependencies",
  total: "Total {size}",
  totalAtLeast: "At least {size}",
  conflicts: "Conflicts",
  conflict: "{a} conflicts with {b}",
  unsatisfied: "Missing dependencies",
  blockedGroup: "Not downloadable",
  // The installed list
  name: "Name",
  version: "Version",
  enabled: "On",
  enable: "Enable",
  disable: "Disable",
  update: "Update",
  updateAvailable: "Update available",
  updateAll: "Update all ({count})",
  updateSelected: "Update selected",
  enableSelected: "Enable",
  disableSelected: "Disable",
  catalogue: "Catalogue",
  manual: "Placed by hand",
  manualHint: "A file put there by hand: the catalogue does not update or remove it.",
  removeConfirm: "Remove {name}?",
  removeConfirmHint: "The file is deleted. It can be installed again from the catalogue.",
  installedEmpty: "No add-ons installed",
  statePending: "Installs at next start",
  stateRemoving: "Removed at next start",
  stateFailed: "Failed to install",
} as const

export type AddonLabels = { [K in keyof typeof ADDON_LABELS]: string }


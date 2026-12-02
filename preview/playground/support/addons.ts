/*
 * Fake catalogue data for the add-on entries and the browser scenario: about
 * three hundred hits across three providers, a plan with a conflict, a
 * dependency and a blocked CurseForge file, a profile with versions and an
 * installed list with hand-placed files and updates. Seeded, so every load
 * is the same.
 */
import type {
  AddonDependency,
  AddonHit,
  AddonOption,
  AddonPlan,
  AddonProject,
  AddonVersion,
  InstalledAddon,
  LightboxItem,
} from "../../../src"

const NAMES = [
  "Sodium", "Lithium", "Iris Shaders", "Fabric API", "Mod Menu", "EssentialsX", "LuckPerms", "WorldEdit",
  "WorldGuard", "Chunky", "Spark", "Vault", "CoreProtect", "Geyser", "Floodgate", "ViaVersion",
  "Just Enough Items", "Create", "Farmer's Delight", "Xaero's Minimap", "Journey Map", "AppleSkin",
  "Clumps", "FerriteCore", "Krypton", "Starlight", "Entity Culling", "Dynamic Lights", "Simple Voice Chat", "BlueMap",
]
const AUTHORS = ["jellysquid3", "IMS", "coolmineman", "modmuss50", "Prospector", "md_5", "Luck", "sk89q", "pop4959", "lucko"]
const CATS = ["optimization", "utility", "library", "worldgen", "adventure", "management", "decoration", "economy", "technology", "social"]
const SUMMARIES = [
  "A modern rendering engine that greatly improves frame rates and fixes stutter.",
  "Server-side optimisations for ticking, pathfinding and chunk loading.",
  "Permissions for every player and group, with a web editor and fast lookups.",
  "In-game map editor: select a region, copy, paste, rotate and undo.",
  "Pre-generates the world around spawn so players never wait for new chunks.",
  "A profiler that shows what the server spends its ticks on, live.",
]

let seed = 7
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
const pick = <T,>(list: T[]) => list[Math.floor(rnd() * list.length)]!

const icon = (text: string, hue: number) =>
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" rx="12" fill="hsl(${hue} 60% 45%)"/><text x="32" y="40" text-anchor="middle" font-family="Inter,sans-serif" font-size="24" font-weight="700" fill="white">${text}</text></svg>`,
  )

const DAY = 86_400_000
const NOW = Date.parse("2026-12-01T12:00:00Z")

export const addonCategories: AddonOption[] = CATS.map((value) => ({ value, label: value[0]!.toUpperCase() + value.slice(1) }))
export const addonSorts: AddonOption[] = [
  { value: "relevance", label: "Relevance" },
  { value: "downloads", label: "Downloads" },
  { value: "follows", label: "Followers" },
  { value: "updated", label: "Recently updated" },
]

export const addonHits: AddonHit[] = Array.from({ length: 300 }, (_, i) => {
  const base = NAMES[i % NAMES.length]!
  const title = i < NAMES.length ? base : `${base} ${["Extra", "Plus", "Lite", "Reforged", "Addon"][i % 5]} ${Math.floor(i / NAMES.length)}`
  const provider = i % 7 === 3 ? "curseforge" : i % 5 === 1 ? "hangar" : "modrinth"
  const sides = ["required", "optional", "unsupported"] as const
  return {
    ref: { provider, id: `${provider.slice(0, 2)}-${i.toString(36).padStart(4, "0")}` },
    title,
    author: pick(AUTHORS),
    // Every sixth hit has no logo: its initials stand in.
    icon: i % 6 === 5 ? undefined : icon(title.slice(0, 1), (i * 37) % 360),
    summary: pick(SUMMARIES),
    downloads: Math.round(rnd() ** 3 * 40_000_000),
    follows: Math.round(rnd() ** 3 * 60_000),
    updatedAt: new Date(NOW - Math.round(rnd() * 400) * DAY).toISOString(),
    categories: [pick(CATS), pick(CATS), pick(CATS), pick(CATS)].filter((c, k, all) => all.indexOf(c) === k),
    clientSide: provider === "curseforge" ? undefined : pick([...sides]),
    serverSide: provider === "curseforge" ? undefined : pick(["required", "optional"] as const),
    distribution: provider === "curseforge" ? (i % 2 ? "blocked" : "allowed") : "allowed",
    licence: pick(["MIT", "LGPL-3.0", "GPL-3.0", "ARR", "Apache-2.0"]),
    sourceUrl: `https://example.com/${provider}/${i}`,
  }
})

/** A filtered, paged search over the fake hits, the way an app's backend would answer. */
export function searchAddons(query: string, categories: string[], offset: number, limit: number) {
  const needle = query.trim().toLowerCase()
  const all = addonHits.filter(
    (hit) =>
      (!needle || hit.title.toLowerCase().includes(needle) || hit.summary?.toLowerCase().includes(needle)) &&
      (!categories.length || categories.some((c) => hit.categories?.includes(c))),
  )
  return { hits: all.slice(offset, offset + limit), total: all.length }
}

const plate = (label: string, hue: number) =>
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="675"><rect width="1200" height="675" fill="hsl(${hue} 45% 35%)"/><text x="600" y="360" text-anchor="middle" font-family="Inter,sans-serif" font-size="80" font-weight="700" fill="rgba(255,255,255,.9)">${label}</text></svg>`,
  )

export const addonProject: AddonProject = {
  ...addonHits[0]!,
  description:
    "Sodium is a powerful rendering engine for Minecraft which greatly improves frame rates and micro-stutter, while fixing many graphical issues.\n\nIt is compatible with most mods and works on both the client and the server's integrated world.",
  gallery: [
    { src: plate("Before", 210), title: "Before", description: "Vanilla, 64 fps" },
    { src: plate("After", 140), title: "After", description: "Sodium, 310 fps" },
    { src: plate("Settings", 30), title: "Video settings" },
  ] as LightboxItem[],
  links: [
    { label: "Issues", url: "https://example.com/issues", icon: "lucide:circle-alert" },
    { label: "Wiki", url: "https://example.com/wiki", icon: "lucide:file-text" },
  ],
}

export const addonVersions: AddonVersion[] = [
  { ref: { provider: "modrinth", projectId: "mo-0000", versionId: "v6" }, name: "Sodium 0.6.3", number: "0.6.3", channel: "release", publishedAt: new Date(NOW - 3 * DAY).toISOString(), downloads: 812_000, size: 1_234_567, targets: ["1.21.4", "fabric"], compatible: true },
  { ref: { provider: "modrinth", projectId: "mo-0000", versionId: "v5" }, name: "Sodium 0.6.3 beta 2", number: "0.6.3-beta.2", channel: "beta", publishedAt: new Date(NOW - 9 * DAY).toISOString(), downloads: 40_100, size: 1_230_001, targets: ["1.21.4", "fabric"], compatible: true },
  { ref: { provider: "modrinth", projectId: "mo-0000", versionId: "v4" }, name: "Sodium 0.6.2", number: "0.6.2", channel: "release", publishedAt: new Date(NOW - 40 * DAY).toISOString(), downloads: 2_900_000, size: 1_201_000, targets: ["1.21.1", "fabric"], compatible: true, installed: true },
  { ref: { provider: "modrinth", projectId: "mo-0000", versionId: "v3" }, name: "Sodium 0.6.2 for NeoForge", number: "0.6.2", channel: "release", publishedAt: new Date(NOW - 40 * DAY).toISOString(), downloads: 300_000, targets: ["1.21.1", "neoforge"], compatible: false },
  { ref: { provider: "modrinth", projectId: "mo-0000", versionId: "v2" }, name: "Sodium 0.5.11", number: "0.5.11", channel: "release", publishedAt: new Date(NOW - 200 * DAY).toISOString(), downloads: 9_100_000, targets: ["1.20.1", "fabric"], compatible: false },
]

export const addonDependencies: AddonDependency[] = [
  { ref: { provider: "modrinth", id: "mo-0003" }, name: "Fabric API", kind: "required", icon: addonHits[3]!.icon },
  { ref: { provider: "modrinth", id: "mo-0004" }, name: "Mod Menu", kind: "optional", icon: addonHits[4]!.icon },
  { ref: { provider: "modrinth", id: "of" }, name: "OptiFine", kind: "incompatible" },
]

export const addonPlan: AddonPlan = {
  planId: "plan-1",
  items: [
    { ref: { provider: "modrinth", projectId: "mo-0000", versionId: "v6" }, name: "Sodium", kind: "mod", reason: "selected", size: 1_234_567 },
    { ref: { provider: "modrinth", projectId: "mo-0002", versionId: "i9" }, name: "Iris Shaders", kind: "mod", reason: "selected", size: 2_800_000 },
    { ref: { provider: "hangar", projectId: "ha-0006", versionId: "lp5" }, name: "LuckPerms", kind: "plugin", reason: "selected", size: 1_950_000 },
    { ref: { provider: "modrinth", projectId: "mo-0003", versionId: "f1" }, name: "Fabric API", kind: "library", reason: "dependency", size: 2_100_000 },
    { ref: { provider: "modrinth", projectId: "mo-0019", versionId: "x1" }, name: "Xaero's Minimap", kind: "mod", reason: "selected" },
  ],
  conflicts: [
    { a: { provider: "modrinth", projectId: "mo-0000", versionId: "v6" }, b: { provider: "modrinth", projectId: "of", versionId: "HD_U_J1" }, reason: "Both replace the chunk renderer." },
  ],
  unsatisfied: [{ ref: { provider: "modrinth", id: "mo-0017" }, reason: "Create needs Flywheel 1.0, which no catalogue has for 1.21.4." }],
  blocked: [{ ref: { provider: "curseforge", id: "cu-0003" }, reason: "The author blocks third-party downloads; download it from CurseForge and place it by hand." }],
}

export const addonNames = (ref: { provider: string; id: string }) =>
  ref.id === "of" ? "OptiFine" : ref.id === "mo-0017" ? "Create" : ref.id === "cu-0003" ? "Just Enough Items" : addonHits.find((h) => h.ref.provider === ref.provider && h.ref.id === ref.id)?.title

export const installedAddons: InstalledAddon[] = [
  { ref: { provider: "modrinth", id: "mo-0000" }, name: "Sodium", version: "0.6.2", enabled: true, source: "catalog", icon: addonHits[0]!.icon, updateAvailable: { provider: "modrinth", projectId: "mo-0000", versionId: "v6" } },
  { ref: { provider: "modrinth", id: "mo-0003" }, name: "Fabric API", version: "0.110.0", enabled: true, source: "catalog", icon: addonHits[3]!.icon },
  { ref: { provider: "hangar", id: "ha-0006" }, name: "LuckPerms", version: "5.4.140", enabled: true, source: "catalog", updateAvailable: { provider: "hangar", projectId: "ha-0006", versionId: "lp5" } },
  { ref: { provider: "hangar", id: "ha-0007" }, name: "WorldEdit", version: "7.3.8", enabled: false, source: "catalog", icon: addonHits[7]!.icon },
  { ref: { provider: "manual", id: "OptiFine_1.21.4_HD_U_J3.jar" }, name: "OptiFine", version: "HD U J3", enabled: false, source: "manual" },
  { ref: { provider: "manual", id: "server-utils-2.1.jar" }, name: "server-utils", version: "2.1", enabled: true, source: "manual" },
]

/** Plugins on a host that applies changes at the next start: one waiting to install, one on its way out, one that failed. */
export const stagedAddons: InstalledAddon[] = [
  { ref: { provider: "hangar", id: "ha-0006" }, name: "LuckPerms", version: "5.4.140", enabled: true, source: "catalog", state: "applied", updateAvailable: { provider: "hangar", projectId: "ha-0006", versionId: "lp5" } },
  { ref: { provider: "hangar", id: "ha-0020" }, name: "Geyser", version: "2.4.1", enabled: true, source: "catalog", state: "pending" },
  { ref: { provider: "hangar", id: "ha-0021" }, name: "EssentialsX", version: "2.20.1", enabled: true, source: "catalog", state: "removing", updateAvailable: { provider: "hangar", projectId: "ha-0021", versionId: "ess221" } },
  { ref: { provider: "modrinth", id: "mo-0030" }, name: "Chunky", version: "1.4.16", enabled: true, source: "catalog", state: "failed" },
  { ref: { provider: "manual", id: "server-utils-2.1.jar" }, name: "server-utils", version: "2.1", enabled: true, source: "manual" },
]

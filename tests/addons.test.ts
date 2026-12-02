import { describe, expect, test } from "bun:test"
import {
  ADDON_LABELS,
  DEFAULT_ADDON_FILTERS,
  activeAddonFilters,
  addonBlocked,
  addonInitials,
  addonInPlan,
  addonKey,
  addonLocked,
  addonMatches,
  addonPlanName,
  addonSide,
  addonsByKey,
  addonStateBadge,
  addonVersionKey,
  addonVersionsShown,
  clearAddonFilters,
  formatAddonCount,
  groupAddonPlan,
  projectOf,
  sameAddon,
  toggleAddonCategory,
  updatableAddons,
  type AddonHit,
  type AddonPlan,
  type InstalledAddon,
} from "../src/components/addons"

const ref = (id: string, provider = "modrinth") => ({ provider, id })
const vref = (projectId: string, versionId = "v1", provider = "modrinth") => ({ provider, projectId, versionId })
const hit = (over: Partial<AddonHit> = {}): AddonHit => ({ ref: ref("sodium"), title: "Sodium", ...over })

describe("keys", () => {
  test("a project and its versions share a project key", () => {
    expect(addonKey(ref("AANobbMI"))).toBe("modrinth:AANobbMI")
    expect(addonKey(vref("AANobbMI", "abc"))).toBe("modrinth:AANobbMI")
    expect(addonVersionKey(vref("AANobbMI", "abc"))).toBe("modrinth:AANobbMI@abc")
    expect(sameAddon(ref("x"), vref("x"))).toBe(true)
    expect(sameAddon(ref("x", "hangar"), vref("x"))).toBe(false)
    expect(projectOf(vref("x", "2", "curseforge"))).toEqual({ provider: "curseforge", id: "x" })
  })
})

describe("addonInitials", () => {
  test("splits words, slugs and camel case", () => {
    expect(addonInitials("Fabric API")).toBe("FA")
    expect(addonInitials("fabric-api")).toBe("FA")
    expect(addonInitials("worldedit_bukkit")).toBe("WB")
    expect(addonInitials("WorldEdit")).toBe("WE")
    expect(addonInitials("Sodium")).toBe("SO")
    expect(addonInitials("  ")).toBe("?")
    expect(addonInitials("[EMI]")).toBe("EM")
  })
})

describe("formatAddonCount", () => {
  test("shortens big counts and shows a dash for none", () => {
    expect(formatAddonCount(1_234_567)).toBe("1.2M")
    expect(formatAddonCount(950)).toBe("950")
    expect(formatAddonCount(12_400)).toBe("12.4k")
    expect(formatAddonCount(undefined)).toBe("—")
    expect(formatAddonCount(-3)).toBe("0")
  })
})

describe("sides and filters", () => {
  test("addonSide reads both sides", () => {
    expect(addonSide({ clientSide: "required", serverSide: "optional" })).toBe("both")
    expect(addonSide({ clientSide: "required", serverSide: "unsupported" })).toBe("client")
    expect(addonSide({ serverSide: "required" })).toBe("server")
    expect(addonSide({})).toBeNull()
  })

  test("blocked hits hide only when the switch is off", () => {
    const blocked = hit({ distribution: "blocked" })
    expect(addonBlocked(blocked)).toBe(true)
    expect(addonMatches(blocked, DEFAULT_ADDON_FILTERS)).toBe(true)
    expect(addonMatches(blocked, { ...DEFAULT_ADDON_FILTERS, showBlocked: false })).toBe(false)
  })

  test("the side filter keeps both-sided hits and hits that do not say", () => {
    const server = { ...DEFAULT_ADDON_FILTERS, side: "server" as const }
    expect(addonMatches(hit({ clientSide: "required", serverSide: "unsupported" }), server)).toBe(false)
    expect(addonMatches(hit({ clientSide: "required", serverSide: "required" }), server)).toBe(true)
    expect(addonMatches(hit(), server)).toBe(true)
  })

  test("counting, clearing and toggling filters", () => {
    const f = { categories: ["a", "b"], sort: "downloads", side: "client" as const, showBlocked: false }
    expect(activeAddonFilters(DEFAULT_ADDON_FILTERS)).toBe(0)
    expect(activeAddonFilters(f)).toBe(4)
    expect(clearAddonFilters(f)).toEqual({ ...DEFAULT_ADDON_FILTERS, sort: "downloads" })
    expect(toggleAddonCategory(f, "a").categories).toEqual(["b"])
    expect(toggleAddonCategory(f, "c").categories).toEqual(["a", "b", "c"])
  })

  test("versions: compatible only hides those marked incompatible", () => {
    const list = [
      { ref: vref("x", "1"), name: "1", compatible: true },
      { ref: vref("x", "2"), name: "2", compatible: false },
      { ref: vref("x", "3"), name: "3" },
    ]
    expect(addonVersionsShown(list, true).map((v) => v.name)).toEqual(["1", "3"])
    expect(addonVersionsShown(list, false)).toHaveLength(3)
  })
})

describe("groupAddonPlan", () => {
  const plan: AddonPlan = {
    items: [
      { ref: vref("sodium"), name: "Sodium", kind: "mod", reason: "selected", size: 1000 },
      { ref: vref("fapi"), name: "Fabric API", kind: "mod", reason: "dependency", size: 2000 },
      { ref: vref("iris"), name: "Iris", kind: "mod", reason: "selected" },
    ],
    conflicts: [{ a: vref("sodium"), b: vref("optifine"), reason: "Both replace the renderer" }],
    unsatisfied: [],
    blocked: [{ ref: ref("jei", "curseforge"), reason: "Distribution blocked" }],
  }

  test("splits picked from dependencies and sums what is known", () => {
    const g = groupAddonPlan(plan)
    expect(g.selected.map((i) => i.name)).toEqual(["Sodium", "Iris"])
    expect(g.dependencies.map((i) => i.name)).toEqual(["Fabric API"])
    expect(g.totalSize).toBe(3000)
    expect(g.partialSize).toBe(true)
    expect(g.problems).toBe(2)
  })

  test("the plan's own total wins and is not partial", () => {
    const g = groupAddonPlan({ ...plan, totalSize: 9000 })
    expect(g.totalSize).toBe(9000)
    expect(g.partialSize).toBe(false)
  })

  test("an empty or missing plan", () => {
    expect(groupAddonPlan(null)).toEqual({ selected: [], dependencies: [], totalSize: undefined, partialSize: false, problems: 0 })
  })

  test("names come from the items, then the app, then the id", () => {
    expect(addonPlanName(plan, vref("sodium", "other"))).toBe("Sodium")
    expect(addonPlanName(plan, ref("jei", "curseforge"), (r) => (r.id === "jei" ? "Just Enough Items" : undefined))).toBe("Just Enough Items")
    expect(addonPlanName(plan, vref("optifine"))).toBe("optifine")
    expect(addonInPlan(plan, ref("fapi"))).toBe(true)
    expect(addonInPlan(plan, ref("fapi", "hangar"))).toBe(false)
  })
})

describe("installed", () => {
  const list: InstalledAddon[] = [
    { ref: ref("a"), name: "A", version: "1", enabled: true, source: "catalog", updateAvailable: vref("a", "2") },
    { ref: ref("b"), name: "B", version: "1", enabled: true, source: "catalog" },
    { ref: ref("c"), name: "C", version: "1", enabled: false, source: "manual", updateAvailable: vref("c", "2") },
  ]

  test("only catalogue add-ons with a newer version are updatable", () => {
    expect(updatableAddons(list).map((a) => a.name)).toEqual(["A"])
  })

  test("picks by key in the list's order", () => {
    expect(addonsByKey(list, ["modrinth:c", "modrinth:a"]).map((a) => a.name)).toEqual(["A", "C"])
  })

  test("an add-on on its way out is locked and left out of Update all", () => {
    const going: InstalledAddon = { ...list[0]!, state: "removing" }
    expect(addonLocked(going)).toBe(true)
    expect(addonLocked({ state: "pending" })).toBe(false)
    expect(addonLocked({ state: "failed" })).toBe(false)
    expect(addonLocked({})).toBe(false)
    expect(updatableAddons([going, list[1]!])).toEqual([])
    expect(updatableAddons([{ ...list[0]!, state: "pending" }]).map((a) => a.name)).toEqual(["A"])
  })

  test("a badge per state, none for an add-on in place", () => {
    expect(addonStateBadge({})).toBeNull()
    expect(addonStateBadge({ state: "applied" })).toBeNull()
    expect(addonStateBadge({ state: "pending" })).toEqual({ label: "statePending", tone: "info" })
    expect(addonStateBadge({ state: "removing" })).toEqual({ label: "stateRemoving", tone: "neutral" })
    expect(addonStateBadge({ state: "failed" })).toEqual({ label: "stateFailed", tone: "danger" })
    for (const state of ["pending", "removing", "failed"] as const) expect(ADDON_LABELS[addonStateBadge({ state })!.label].length).toBeGreaterThan(0)
  })
})

test("every label is a non-empty string", () => {
  for (const [key, text] of Object.entries(ADDON_LABELS)) expect(text.length, key).toBeGreaterThan(0)
})

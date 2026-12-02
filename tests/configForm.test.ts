import { describe, expect, test } from "bun:test"
import {
  CONFIG_FORM_LABELS,
  coerceConfigValue,
  configControlOf,
  configFieldId,
  configFieldLabel,
  configKey,
  configValueEquals,
  filterConfigFields,
  formatConfigValue,
  groupConfigSections,
  humanizeKey,
  isModified,
  listToStrings,
  mapRowsError,
  mapToRows,
  parseConfigBool,
  parseConfigFieldId,
  parseConfigNumber,
  pruneConfigChanges,
  rowsToMap,
  stringsToList,
  validateConfigValue,
  withConfigChange,
  type ConfigField,
} from "../src/components/configForm"

const field = (over: Partial<ConfigField> & Pick<ConfigField, "path" | "type">): ConfigField => ({ value: undefined, ...over })

describe("names", () => {
  test("an id per path that a dot inside a segment cannot collide with", () => {
    const a = configFieldId(["worlds", "my.world", "seed"])
    const b = configFieldId(["worlds", "my", "world", "seed"])
    expect(a).not.toBe(b)
    expect(parseConfigFieldId(a)).toEqual(["worlds", "my.world", "seed"])
    expect(configKey(["worlds", "my.world", "seed"])).toBe("worlds.my.world.seed")
  })

  test("humanises dashes, underscores and camel case, keeps capitals", () => {
    expect(humanizeKey("view-distance")).toBe("View distance")
    expect(humanizeKey("view_distance")).toBe("View distance")
    expect(humanizeKey("maxTickTime")).toBe("Max tick time")
    expect(humanizeKey("enable-MOTD")).toBe("Enable MOTD")
    expect(humanizeKey("")).toBe("")
    expect(configFieldLabel({ path: ["a", "spawn-protection"] })).toBe("Spawn protection")
    expect(configFieldLabel({ path: ["a"], label: "Own" })).toBe("Own")
  })
})

describe("reading values", () => {
  test("numbers from numbers and numeric text; empty is null; the rest undefined", () => {
    expect(parseConfigNumber(20)).toBe(20)
    expect(parseConfigNumber(" 0.5 ")).toBe(0.5)
    expect(parseConfigNumber("-3")).toBe(-3)
    expect(parseConfigNumber("1e3")).toBe(1000)
    expect(parseConfigNumber("")).toBeNull()
    expect(parseConfigNumber(null)).toBeNull()
    expect(parseConfigNumber("abc")).toBeUndefined()
    expect(parseConfigNumber("12px")).toBeUndefined()
    expect(parseConfigNumber(Number.NaN)).toBeUndefined()
    expect(parseConfigNumber(true)).toBeUndefined()
  })

  test("yes and no in the spellings files use", () => {
    expect(parseConfigBool(true)).toBe(true)
    expect(parseConfigBool("TRUE")).toBe(true)
    expect(parseConfigBool("off")).toBe(false)
    expect(parseConfigBool(0)).toBe(false)
    expect(parseConfigBool("maybe")).toBeUndefined()
    expect(parseConfigBool(2)).toBeUndefined()
  })

  test("coerces by type and leaves what it cannot read", () => {
    expect(coerceConfigValue("int", "20")).toBe(20)
    expect(coerceConfigValue("int", "abc")).toBe("abc")
    expect(coerceConfigValue("bool", "false")).toBe(false)
    expect(coerceConfigValue("list", undefined)).toEqual([])
    expect(coerceConfigValue("string", "20")).toBe("20")
  })

  test("formats values for copying and for the in-force line", () => {
    expect(formatConfigValue("hello")).toBe("hello")
    expect(formatConfigValue(20)).toBe("20")
    expect(formatConfigValue(true)).toBe("true")
    expect(formatConfigValue(["a", 1])).toBe('["a",1]')
    expect(formatConfigValue(undefined)).toBe("")
  })
})

describe("equality", () => {
  test("deep for lists and maps, key order free, NaN equal", () => {
    expect(configValueEquals([1, [2, 3]], [1, [2, 3]])).toBe(true)
    expect(configValueEquals([1, 2], [2, 1])).toBe(false)
    expect(configValueEquals({ a: 1, b: { c: 2 } }, { b: { c: 2 }, a: 1 })).toBe(true)
    expect(configValueEquals({ a: 1 }, { a: 1, b: undefined })).toBe(false)
    expect(configValueEquals(Number.NaN, Number.NaN)).toBe(true)
    expect(configValueEquals("1", 1)).toBe(false)
    expect(configValueEquals([], {})).toBe(false)
  })

  test("modified compares as the type reads, and needs a default", () => {
    const int = field({ path: ["a"], type: "int", default: 20 })
    expect(isModified(int, "20")).toBe(false)
    expect(isModified(int, 21)).toBe(true)
    expect(isModified(field({ path: ["a"], type: "int" }), 21)).toBe(false)
    const list = field({ path: ["l"], type: "list", default: [] })
    expect(isModified(list, undefined)).toBe(false)
    expect(isModified(list, ["x"])).toBe(true)
  })
})

describe("controls", () => {
  test("by type, and the raw box for a value the type cannot read", () => {
    expect(configControlOf(field({ path: ["a"], type: "bool", value: "true" }))).toBe("switch")
    expect(configControlOf(field({ path: ["a"], type: "bool", value: "sometimes" }))).toBe("raw")
    expect(configControlOf(field({ path: ["a"], type: "int", value: "20" }))).toBe("number")
    expect(configControlOf(field({ path: ["a"], type: "int", value: "lots" }))).toBe("raw")
    expect(configControlOf(field({ path: ["a"], type: "list", value: "a,b" }))).toBe("raw")
    expect(configControlOf(field({ path: ["a"], type: "map", value: { a: 1 } }))).toBe("map")
    expect(configControlOf(field({ path: ["a"], type: "map", value: [1] }))).toBe("raw")
    expect(configControlOf(field({ path: ["a"], type: "string", value: "§aHi", markup: "legacy" }))).toBe("mctext")
    expect(configControlOf(field({ path: ["a"], type: "string", value: { a: 1 }, markup: "legacy" }))).toBe("raw")
  })

  test("enum: segmented for a few short choices, select, then search", () => {
    const opts = (n: number, label = "x") => Array.from({ length: n }, (_, i) => ({ value: `v${i}`, label }))
    expect(configControlOf(field({ path: ["a"], type: "enum", options: opts(3) }))).toBe("segmented")
    expect(configControlOf(field({ path: ["a"], type: "enum", options: opts(3, "A rather long label") }))).toBe("select")
    expect(configControlOf(field({ path: ["a"], type: "enum", options: opts(8) }))).toBe("select")
    expect(configControlOf(field({ path: ["a"], type: "enum", options: opts(31) }))).toBe("search")
    expect(configControlOf(field({ path: ["a"], type: "enum", options: opts(2), search: async () => [] }))).toBe("search")
  })
})

describe("lists and maps", () => {
  test("a number list stays numbers where the tag still reads as one", () => {
    expect(listToStrings([1, "a", true])).toEqual(["1", "a", "true"])
    expect(stringsToList(["1", "x"], [5, 6])).toEqual([1, "x"])
    expect(stringsToList(["1"], ["a"])).toEqual(["1"])
  })

  test("map rows round trip, keep value types, drop keyless rows", () => {
    const original = { port: 25565, motd: "hi", online: true }
    const rows = mapToRows(original)
    expect(rows).toEqual([
      { key: "port", value: "25565" },
      { key: "motd", value: "hi" },
      { key: "online", value: "true" },
    ])
    expect(rowsToMap(rows, original)).toEqual(original)
    expect(rowsToMap([...rows, { key: " ", value: "" }, { key: "new", value: "5" }], original)).toEqual({ ...original, new: "5" })
  })

  test("map row errors: a duplicate key, a value without a key", () => {
    expect(mapRowsError([{ key: "a", value: "1" }, { key: "a ", value: "2" }], CONFIG_FORM_LABELS)).toBe("“a” is listed twice")
    expect(mapRowsError([{ key: "", value: "2" }], CONFIG_FORM_LABELS)).toBe("Every entry needs a key")
    expect(mapRowsError([{ key: "", value: "" }, { key: "b", value: "" }], CONFIG_FORM_LABELS)).toBeUndefined()
  })
})

describe("validation", () => {
  const int = field({ path: ["a"], type: "int", min: 2, max: 32 })
  test("numbers: whole, in range; empty is fine", () => {
    expect(validateConfigValue(int, 10)).toBeUndefined()
    expect(validateConfigValue(int, "")).toBeUndefined()
    expect(validateConfigValue(int, 1.5)).toBe("Enter a whole number")
    expect(validateConfigValue(int, "x")).toBe("Enter a whole number")
    expect(validateConfigValue(int, 1)).toBe("At least 2")
    expect(validateConfigValue(int, 33)).toBe("At most 32")
    expect(validateConfigValue(field({ path: ["f"], type: "float" }), "x")).toBe("Enter a number")
    expect(validateConfigValue(field({ path: ["f"], type: "float" }), 0.25)).toBeUndefined()
  })

  test("strings match the whole pattern; a broken pattern checks nothing", () => {
    const s = field({ path: ["s"], type: "string", pattern: "[a-z]+" })
    expect(validateConfigValue(s, "abc")).toBeUndefined()
    expect(validateConfigValue(s, "abc1")).toBe("Does not match the expected format")
    expect(validateConfigValue(s, "")).toBeUndefined()
    expect(validateConfigValue(field({ path: ["s"], type: "string", pattern: "[" }), "x")).toBeUndefined()
  })
})

describe("filter and sections", () => {
  const fields: ConfigField[] = [
    field({ path: ["view-distance"], type: "int", section: "World", description: "How far chunks are sent" }),
    field({ path: ["motd"], type: "string", label: "Message of the day" }),
    field({ path: ["rcon", "port"], type: "int", section: "Network" }),
    field({ path: ["seed"], type: "string", section: "World" }),
  ]

  test("every term in the key, the label or the description", () => {
    expect(filterConfigFields(fields, "chunks").map((f) => configKey(f.path))).toEqual(["view-distance"])
    expect(filterConfigFields(fields, "MESSAGE day").map((f) => configKey(f.path))).toEqual(["motd"])
    expect(filterConfigFields(fields, "rcon.port").map((f) => configKey(f.path))).toEqual(["rcon.port"])
    expect(filterConfigFields(fields, "view nothing")).toEqual([])
    expect(filterConfigFields(fields, "  ")).toHaveLength(4)
  })

  test("sections in first-seen order, the unnamed group first", () => {
    const sections = groupConfigSections(fields)
    expect(sections.map((s) => s.name)).toEqual(["", "World", "Network"])
    expect(sections[1]!.fields.map((f) => configKey(f.path))).toEqual(["view-distance", "seed"])
    expect(groupConfigSections(fields.filter((f) => f.section)).map((s) => s.name)).toEqual(["World", "Network"])
  })
})

describe("changes", () => {
  const a = field({ path: ["a"], type: "int", value: 20 })
  const b = field({ path: ["b"], type: "list", value: ["x"] })

  test("a change back to the file's value is no change", () => {
    let changes = withConfigChange({}, a, 21)
    expect(changes).toEqual({ [configFieldId(["a"])]: 21 })
    changes = withConfigChange(changes, b, ["x", "y"])
    changes = withConfigChange(changes, a, "20")
    expect(changes).toEqual({ [configFieldId(["b"])]: ["x", "y"] })
  })

  test("prune drops changes the file caught up with, and fields that left", () => {
    const changes = { [configFieldId(["a"])]: 21, [configFieldId(["b"])]: ["x", "y"], [configFieldId(["gone"])]: 1 }
    const after = pruneConfigChanges([{ ...a, value: 21 }, b], changes)
    expect(after).toEqual({ [configFieldId(["b"])]: ["x", "y"] })
    const kept = { [configFieldId(["b"])]: ["x", "y"] }
    expect(pruneConfigChanges([a, b], kept)).toBe(kept)
  })
})

import { describe, expect, test } from "bun:test"
import { shallowRef } from "vue"
import { MENU_LABELS, menuItemBuilders, type MenuItemContext } from "../src/components/menuItems"
import { dayFromText, formatDay, monthOf, weekOf } from "../src/components/dateRange"
import { copyItem, useRepeater } from "../src/composables/useRepeater"

function context(files: File[] | null = []) {
  const log: string[] = []
  const ctx: MenuItemContext = {
    labels: () => MENU_LABELS,
    copy: (text) => log.push(`copy:${text}`),
    readText: async () => "2026-12-24",
    readFiles: async () => files,
    pasteRefused: () => log.push("refused"),
    openLink: () => {},
    download: () => {},
  }
  return { log, items: menuItemBuilders(ctx) }
}

describe("picker menu builders", () => {
  test("toggleItem runs its action and carries disabled", () => {
    const { items } = context()
    let flips = 0
    const item = items.toggleItem(() => flips++)
    item.onSelect?.()
    expect(flips).toBe(1)
    expect(item.label).toBe("Toggle")
    expect(items.toggleItem(() => {}, true).disabled).toBe(true)
  })

  test("choiceItems ticks the one in force, as radio items for one choice", () => {
    const { items } = context()
    const picked: string[] = []
    const list = items.choiceItems(
      [{ value: "a", label: "A" }, { value: "b" }, { value: "c", disabled: true }],
      (v) => v === "b",
      (v) => picked.push(v),
    )
    expect(list.map((i) => [i.label, i.selected, i.disabled])).toEqual([
      ["A", false, undefined],
      ["b", true, undefined],
      ["c", false, true],
    ])
    expect(list.every((i) => i.checked === undefined)).toBe(true)
    list[0]!.onSelect?.()
    expect(picked).toEqual(["a"])
  })

  test("choiceItems for several are tick-boxes, so the menu stays open", () => {
    const { items } = context()
    const list = items.choiceItems([{ value: 1 }, { value: 2 }], (v) => v === 2, () => {}, true)
    expect(list.map((i) => i.checked)).toEqual([false, true])
    expect(list.every((i) => i.selected === undefined)).toBe(true)
  })

  test("boundItems name the bounds and are off at them", () => {
    const { items } = context()
    const set: number[] = []
    const [low, high] = items.boundItems(0, 10, 10, (n) => `${n}%`, (n) => set.push(n))
    expect(low!.label).toBe("Set to minimum (0%)")
    expect(high!.label).toBe("Set to maximum (10%)")
    expect(low!.disabled).toBe(false)
    expect(high!.disabled).toBe(true)
    low!.onSelect?.()
    expect(set).toEqual([0])
  })

  test("dayItems: Today, the two copies, Paste date and Clear, in groups", () => {
    const { items, log } = context()
    let cleared = 0
    const pasted: string[] = []
    const list = items.dayItems({
      shown: "24 December 2026",
      iso: "2026-12-24",
      today: () => {},
      paste: (text) => pasted.push(text),
      clear: () => cleared++,
    })
    expect(list.map((i) => i.label)).toEqual(["Today", "Copy", "Copy as ISO 8601", "Paste date", "Clear"])
    expect(list.filter((i) => i.separatorBefore).map((i) => i.label)).toEqual(["Copy"])
    list[1]!.onSelect?.()
    list[2]!.onSelect?.()
    expect(log).toEqual(["copy:24 December 2026", "copy:2026-12-24"])
    list[4]!.onSelect?.()
    expect(cleared).toBe(1)
  })

  test("dayItems with nothing picked cannot copy or clear", () => {
    const { items } = context()
    const list = items.dayItems({ shown: "", clear: () => {} })
    expect(list.map((i) => [i.label, i.disabled])).toEqual([
      ["Copy", true],
      ["Clear", true],
    ])
  })

  test("pasteFilesItem hands the clipboard's files on, or says it cannot", async () => {
    const file = new File(["x"], "a.png", { type: "image/png" })
    const ok = context([file])
    const got: File[] = []
    ok.items.pasteFilesItem((files) => got.push(...files)).onSelect?.()
    await new Promise((r) => setTimeout(r))
    expect(got).toEqual([file])

    const refused = context(null)
    refused.items.pasteFilesItem(() => got.push(file)).onSelect?.()
    await new Promise((r) => setTimeout(r))
    expect(refused.log).toEqual(["refused"])
    expect(got.length).toBe(1)
  })
})

describe("days read from pasted text", () => {
  test("ISO, with or without a time after it", () => {
    expect(dayFromText("2026-12-02")).toBe("2026-12-02")
    expect(dayFromText(" 2026-1-5T10:00 ")).toBe("2026-01-05")
  })
  test("day first with dots", () => {
    expect(dayFromText("02.12.2026")).toBe("2026-12-02")
  })
  test("a month name", () => {
    expect(dayFromText("Dec 2, 2026")).toBe("2026-12-02")
  })
  test("no day: a bare number, junk, a day that does not exist", () => {
    expect(dayFromText("2026")).toBeNull()
    expect(dayFromText("hello")).toBeNull()
    expect(dayFromText("2026-02-30")).toBeNull()
    expect(dayFromText("31.04.2026")).toBeNull()
  })
  test("formatDay writes the day out; junk gives nothing", () => {
    expect(formatDay("2026-12-02", "en-GB")).toBe("2 December 2026")
    expect(formatDay("nope", "en-GB")).toBe("")
  })
})

describe("the week and the month around a day", () => {
  test("weekOf runs Monday to Sunday", () => {
    expect(weekOf("2026-12-02")).toEqual({ start: "2026-11-30", end: "2026-12-06" })
    expect(weekOf("2026-12-06")).toEqual({ start: "2026-11-30", end: "2026-12-06" })
    expect(weekOf("2026-11-30")).toEqual({ start: "2026-11-30", end: "2026-12-06" })
  })
  test("monthOf runs first to last", () => {
    expect(monthOf("2026-02-14")).toEqual({ start: "2026-02-01", end: "2026-02-28" })
    expect(monthOf("bad")).toBeUndefined()
  })
})

describe("repeater rows from the menu", () => {
  function repeater(start: { n: number }[], disabled = false) {
    const value = shallowRef(start)
    const list = useRepeater({
      value: () => value.value,
      set: (items) => (value.value = items),
      createItem: () => ({ n: 0 }),
      itemKey: () => undefined,
      disabled: () => disabled,
    })
    return { list, get: () => value.value }
  }

  test("move keeps the item, and its key, at the new place", () => {
    const { list, get } = repeater([{ n: 1 }, { n: 2 }, { n: 3 }])
    const key = list.rows.value[0]!.key
    list.move(0, 2)
    expect(get().map((i) => i.n)).toEqual([2, 3, 1])
    expect(list.rows.value[2]!.key).toBe(key)
  })

  test("move out of range or while disabled does nothing", () => {
    const { list, get } = repeater([{ n: 1 }, { n: 2 }])
    list.move(0, 5)
    list.move(-1, 0)
    expect(get().map((i) => i.n)).toEqual([1, 2])
    const off = repeater([{ n: 1 }, { n: 2 }], true)
    off.list.move(0, 1)
    expect(off.get().map((i) => i.n)).toEqual([1, 2])
  })

  test("duplicate puts the copy right after, under a key of its own", () => {
    const { list, get } = repeater([{ n: 1 }, { n: 2 }])
    list.duplicate(0, copyItem(get()[0]!))
    expect(get().map((i) => i.n)).toEqual([1, 1, 2])
    const keys = list.rows.value.map((r) => r.key)
    expect(new Set(keys).size).toBe(3)
  })

  test("copyItem copies deeply, and never hands back the same object", () => {
    const item = { n: 1, tags: ["a"] }
    const copy = copyItem(item)
    expect(copy).toEqual(item)
    expect(copy).not.toBe(item)
    expect(copy.tags).not.toBe(item.tags)
    const withFn = { n: 1, run: () => 1 }
    const shallow = copyItem(withFn)
    expect(shallow).not.toBe(withFn)
    expect(shallow.run).toBe(withFn.run)
  })
})

import { describe, expect, test } from "bun:test"
import { joinMenus, MENU_LABELS, menuItemBuilders, pasteKeys, type MenuItemContext } from "../src/components/menuItems"
import { fieldMenuPlan, selectedOrAll, type FieldMenuState } from "../src/composables/useFieldMenu"
import { isNativeRequest, isTouchRequest, type LastPress } from "../src/composables/menuRoot"
import { codeFromText } from "../src/components/otp"
import { de, es, pl, ru } from "../src/locales"
import { uk } from "../src/locales/uk"

function context(clipboard: string | null = "pasted") {
  const log: string[] = []
  const ctx: MenuItemContext = {
    labels: () => MENU_LABELS,
    copy: (text) => log.push(`copy:${text}`),
    readText: async () => clipboard,
    pasteRefused: () => log.push("refused"),
    openLink: (href, newTab) => log.push(`${newTab ? "tab" : "open"}:${href}`),
    download: (url, name) => log.push(`download:${url}:${name ?? ""}`),
  }
  return { ctx, log, items: menuItemBuilders(ctx) }
}

describe("menuItemBuilders", () => {
  test("copyItem copies the text, a getter read when picked", () => {
    const { items, log } = context()
    let value = "one"
    const item = items.copyItem(() => value)
    value = "two"
    item.onSelect?.()
    expect(log).toEqual(["copy:two"])
    expect(item.label).toBe("Copy")
    expect(item.icon).toBe("lucide:copy")
  })

  test("copyItem with empty text is disabled and copies nothing", () => {
    const { items, log } = context()
    const item = items.copyItem("", "Copy all")
    expect(item.disabled).toBe(true)
    expect(item.label).toBe("Copy all")
    item.onSelect?.()
    expect(log).toEqual([])
  })

  test("pasteItem hands the clipboard's text on", async () => {
    const { items } = context("hello")
    const got: string[] = []
    items.pasteItem((t) => got.push(t)).onSelect?.()
    await Promise.resolve()
    await Promise.resolve()
    expect(got).toEqual(["hello"])
  })

  test("pasteItem says so when the clipboard cannot be read", async () => {
    const { items, log } = context(null)
    const got: string[] = []
    items.pasteItem((t) => got.push(t)).onSelect?.()
    await Promise.resolve()
    await Promise.resolve()
    expect(got).toEqual([])
    expect(log).toEqual(["refused"])
  })

  test("clear, reset and select all run their action and carry disabled", () => {
    const { items } = context()
    let ran = 0
    expect(items.clearItem(() => ran++, true).disabled).toBe(true)
    items.resetItem(() => ran++).onSelect?.()
    items.selectAllItem(() => ran++).onSelect?.()
    expect(ran).toBe(2)
    expect(items.resetItem(() => {}).label).toBe("Reset to default")
    expect(items.selectAllItem(() => {}).shortcut).toBe("Ctrl+A")
  })

  test("linkItems open, open in a new tab and copy the link", () => {
    const { items, log } = context()
    const list = items.linkItems("https://example.com/a")
    expect(list.map((i) => i.label)).toEqual(["Open", "Open in new tab", "Copy link"])
    for (const item of list) item.onSelect?.()
    expect(log).toEqual(["open:https://example.com/a", "tab:https://example.com/a", "copy:https://example.com/a"])
  })

  test("downloadItem downloads under the given name", () => {
    const { items, log } = context()
    items.downloadItem("/f.csv", "report.csv").onSelect?.()
    expect(log).toEqual(["download:/f.csv:report.csv"])
  })

  test("labels follow the context", () => {
    const items = menuItemBuilders({ ...context().ctx, labels: () => ru.menu })
    expect(items.copyItem("x").label).toBe(ru.menu.copy)
  })
})

describe("joinMenus", () => {
  test("puts a separator between non-empty groups only", () => {
    const out = joinMenus([{ label: "a" }], [], null, undefined, false, [{ label: "b" }, { label: "c" }], [{ label: "d", separatorBefore: true }])
    expect(out.map((i) => [i.label, !!i.separatorBefore])).toEqual([
      ["a", false],
      ["b", true],
      ["c", false],
      ["d", true],
    ])
  })

  test("does not change the items it is given", () => {
    const group = [{ label: "b" }]
    joinMenus([{ label: "a" }], group)
    expect(group[0]).toEqual({ label: "b" })
  })
})

test("pasteKeys names the platform's keys", () => {
  expect(pasteKeys(true)).toBe("⌘V")
  expect(pasteKeys(false)).toBe("Ctrl+V")
})

describe("fieldMenuPlan", () => {
  const base: FieldMenuState = { editable: true, copyable: true, history: true, canUndo: true, canRedo: false, empty: false, hasDefault: false, atDefault: false }
  const keys = (s: Partial<FieldMenuState>) => fieldMenuPlan({ ...base, ...s }).map((step) => step.key)

  test("an editable field with history has everything, in groups", () => {
    const plan = fieldMenuPlan({ ...base, hasDefault: true })
    expect(plan.map((s) => s.key)).toEqual(["undo", "redo", "cut", "copy", "paste", "selectAll", "clear", "reset"])
    expect(plan.filter((s) => s.separatorBefore).map((s) => s.key)).toEqual(["cut", "selectAll", "clear"])
    expect(plan.find((s) => s.key === "redo")?.disabled).toBe(true)
    expect(plan.find((s) => s.key === "undo")?.disabled).toBe(false)
  })

  test("no history, no undo and redo", () => {
    expect(keys({ history: false })).toEqual(["cut", "copy", "paste", "selectAll", "clear"])
  })

  test("a read-only field only copies and selects", () => {
    expect(keys({ editable: false })).toEqual(["copy", "selectAll"])
  })

  test("a masked password neither cuts nor copies", () => {
    expect(keys({ copyable: false, history: false })).toEqual(["paste", "selectAll", "clear"])
  })

  test("an empty field cannot cut, copy, select or clear", () => {
    const plan = fieldMenuPlan({ ...base, empty: true, history: false })
    expect(plan.filter((s) => s.disabled).map((s) => s.key)).toEqual(["cut", "copy", "selectAll", "clear"])
  })

  test("reset is off at the default; clear can be left out", () => {
    const plan = fieldMenuPlan({ ...base, history: false, hasDefault: true, atDefault: true, clearable: false })
    expect(plan.map((s) => [s.key, s.disabled])).toEqual([
      ["cut", false],
      ["copy", false],
      ["paste", false],
      ["selectAll", false],
      ["reset", true],
    ])
  })
})

describe("selectedOrAll", () => {
  test("the selection when there is one", () => {
    expect(selectedOrAll("hello world", 6, 11)).toEqual({ text: "world", start: 6, end: 11 })
  })
  test("a backward selection reads the same", () => {
    expect(selectedOrAll("hello world", 11, 6)).toEqual({ text: "world", start: 6, end: 11 })
  })
  test("the whole value when nothing is selected", () => {
    expect(selectedOrAll("hello", 2, 2)).toEqual({ text: "hello", start: 0, end: 5 })
  })
  test("a stale selection past the end is clamped", () => {
    expect(selectedOrAll("abc", 1, 40)).toEqual({ text: "bc", start: 1, end: 3 })
  })
})

describe("Shift+right-click and long presses", () => {
  const press = (p: Partial<LastPress>): LastPress => ({ type: "mouse", right: true, shift: true, down: false, at: 1000, ...p })

  test("a Shift+right-click asks for the browser's menu", () => {
    expect(isNativeRequest(press({}), { isTrusted: true, shiftKey: true }, 1500)).toBe(true)
  })
  test("Shift+F10 (no pointer press before it) does not", () => {
    expect(isNativeRequest(undefined, { isTrusted: true, shiftKey: true }, 1500)).toBe(false)
    expect(isNativeRequest(press({ right: false }), { isTrusted: true, shiftKey: true }, 1500)).toBe(false)
  })
  test("a plain right-click, a stale press or a script's event does not", () => {
    expect(isNativeRequest(press({ shift: false }), { isTrusted: true, shiftKey: false }, 1500)).toBe(false)
    expect(isNativeRequest(press({}), { isTrusted: true, shiftKey: true }, 60_000)).toBe(false)
    expect(isNativeRequest(press({}), { isTrusted: false, shiftKey: true }, 1500)).toBe(false)
  })
  test("a long press is told by the event's pointer, else the press before it", () => {
    expect(isTouchRequest(undefined, { isTrusted: true, pointerType: "touch" })).toBe(true)
    expect(isTouchRequest(undefined, { isTrusted: true, pointerType: "mouse" })).toBe(false)
    expect(isTouchRequest(press({ type: "pen" }), { isTrusted: true }, 1500)).toBe(true)
    expect(isTouchRequest(press({ type: "touch" }), { isTrusted: true }, 60_000)).toBe(false)
    expect(isTouchRequest(press({ type: "touch" }), { isTrusted: false, pointerType: "touch" })).toBe(false)
  })
})

test("codeFromText picks the code out of a message", () => {
  expect(codeFromText("Your code: 123 456.", 6)).toBe("123456")
  expect(codeFromText("1234567890", 6)).toBe("123456")
  expect(codeFromText("ab-12 cd", 6, true)).toBe("ab12cd")
  expect(codeFromText("no digits", 6)).toBe("")
})

test("every pack translates the menu scope, placeholders kept", () => {
  for (const pack of [uk, ru, pl, de, es]) {
    expect(Object.keys(pack.menu).sort()).toEqual(Object.keys(MENU_LABELS).sort())
    expect(pack.menu.pasteKeys).toContain("{keys}")
    expect(pack.menu.setMin).toContain("{value}")
  }
})

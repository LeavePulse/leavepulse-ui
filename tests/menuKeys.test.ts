import { describe, expect, test } from "bun:test"
import { MENU_KEYS } from "../src/composables/menuRoot"
import { matchesCombo } from "../src/composables/useHotkeys"
import { directiveElement } from "../src/composables/useHints"

const press = (key: string, code: string, mods: Partial<Record<"shiftKey" | "ctrlKey" | "altKey" | "metaKey", boolean>> = {}) => ({
  key,
  code,
  shiftKey: false,
  ctrlKey: false,
  altKey: false,
  metaKey: false,
  ...mods,
})

describe("MENU_KEYS", () => {
  test("Shift+F10 and the menu key ask for a menu", () => {
    expect(matchesCombo(press("F10", "F10", { shiftKey: true }), MENU_KEYS)).toBe(true)
    expect(matchesCombo(press("ContextMenu", "ContextMenu"), MENU_KEYS)).toBe(true)
  })

  test("F10 alone, or with another modifier, does not", () => {
    expect(matchesCombo(press("F10", "F10"), MENU_KEYS)).toBe(false)
    expect(matchesCombo(press("F10", "F10", { shiftKey: true, ctrlKey: true }), MENU_KEYS)).toBe(false)
    expect(matchesCombo(press("ArrowDown", "ArrowDown", { shiftKey: true }), MENU_KEYS)).toBe(false)
  })
})

describe("directiveElement", () => {
  test("an element is itself", () => {
    const el = { nodeType: 1 } as unknown as Node
    expect(directiveElement(el)).toBe(el as HTMLElement)
  })

  test("a fragment's start anchor stands for the element after it", () => {
    const trigger = { nodeType: 1 }
    const anchor = { nodeType: 3, nextElementSibling: trigger } as unknown as Node
    expect(directiveElement(anchor)).toBe(trigger as unknown as HTMLElement)
  })

  test("an anchor with nothing after it gives no element", () => {
    const anchor = { nodeType: 3, nextElementSibling: null } as unknown as Node
    expect(directiveElement(anchor)).toBeNull()
  })
})

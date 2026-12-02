import { expect, test } from "bun:test"
import { matchesCombo, parseCombo } from "../src/composables/useHotkeys"

function press(key: string, init: Partial<KeyboardEvent> = {}): KeyboardEvent {
  return { code: "", ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, key, ...init } as KeyboardEvent
}

test("a letter matches by its place on a Cyrillic layout", () => {
  expect(matchesCombo(press("я", { code: "KeyZ", ctrlKey: true }), "Ctrl+Z")).toBe(true)
  expect(matchesCombo(press("z", { code: "KeyZ", ctrlKey: true }), "Ctrl+Z")).toBe(true)
  expect(matchesCombo(press("я", { code: "KeyZ" }), "Ctrl+Z")).toBe(false)
  expect(matchesCombo(press("к", { code: "KeyR" }), "R")).toBe(true)
  expect(matchesCombo(press("x", { code: "KeyX", ctrlKey: true }), "Ctrl+Z")).toBe(false)
})

test("Cmd counts as Ctrl, and Cmd is a way to write it", () => {
  expect(matchesCombo(press("z", { code: "KeyZ", metaKey: true }), "Ctrl+Z")).toBe(true)
  expect(matchesCombo(press("z", { code: "KeyZ", ctrlKey: true }), "Cmd+Z")).toBe(true)
  expect(matchesCombo(press("z", { code: "KeyZ", metaKey: true }), "Z")).toBe(false)
})

test("Shift and Alt on a letter must be asked for", () => {
  const shifted = press("Z", { code: "KeyZ", ctrlKey: true, shiftKey: true })
  expect(matchesCombo(shifted, "Ctrl+Shift+Z")).toBe(true)
  expect(matchesCombo(shifted, "Ctrl+Z")).toBe(false)
  expect(matchesCombo(press("z", { code: "KeyZ", ctrlKey: true }), "Ctrl+Shift+Z")).toBe(false)
  expect(matchesCombo(press("з", { code: "KeyP", altKey: true }), "Alt+P")).toBe(true)
  expect(matchesCombo(press("p", { code: "KeyP" }), "Alt+P")).toBe(false)
})

test("an array matches any of its combos", () => {
  const redo = ["Ctrl+Y", "Ctrl+Shift+Z"]
  expect(matchesCombo(press("н", { code: "KeyY", ctrlKey: true }), redo)).toBe(true)
  expect(matchesCombo(press("Z", { code: "KeyZ", ctrlKey: true, shiftKey: true }), redo)).toBe(true)
  expect(matchesCombo(press("z", { code: "KeyZ", ctrlKey: true }), redo)).toBe(false)
  expect(matchesCombo(press("z"), [])).toBe(false)
})

test("a named key with a modifier: Shift+F10, Ctrl+Enter", () => {
  expect(matchesCombo(press("F10", { code: "F10", shiftKey: true }), "Shift+F10")).toBe(true)
  expect(matchesCombo(press("F10", { code: "F10" }), "Shift+F10")).toBe(false)
  expect(matchesCombo(press("Enter", { ctrlKey: true }), "Ctrl+Enter")).toBe(true)
  expect(matchesCombo(press("Enter"), "Ctrl+Enter")).toBe(false)
  expect(matchesCombo(press("Enter"), "Enter")).toBe(true)
})

test("a symbol takes Shift either way, and + can be the key itself", () => {
  expect(matchesCombo(press("+", { shiftKey: true }), "+")).toBe(true)
  expect(matchesCombo(press("+"), "+")).toBe(true)
  expect(matchesCombo(press("?", { shiftKey: true }), "?")).toBe(true)
  expect(matchesCombo(press("=", { ctrlKey: true }), "=")).toBe(false)
  expect(matchesCombo(press("+", { ctrlKey: true, shiftKey: true }), "Ctrl++")).toBe(true)
  expect(parseCombo("Ctrl++")).toEqual({ key: "+", ctrl: true })
})

test("a digit matches by its place where the layout puts a symbol there", () => {
  // AZERTY: the 0 key types "à" without Shift.
  expect(matchesCombo(press("à", { code: "Digit0" }), "0")).toBe(true)
  expect(matchesCombo(press("0", { code: "Digit0", shiftKey: true }), "0")).toBe(true)
  expect(matchesCombo(press("1", { code: "Digit1" }), "0")).toBe(false)
})

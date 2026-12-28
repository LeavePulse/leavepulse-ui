import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test"
import { warnUnknownSlots } from "../src/composables/devWarn"

let warn: ReturnType<typeof spyOn<Console, "warn">>
beforeEach(() => void (warn = spyOn(console, "warn").mockImplementation(() => {})))
afterEach(() => warn.mockRestore())

describe("warnUnknownSlots", () => {
  test("names the slot that is not drawn and the ones that are", () => {
    warnUnknownSlots("LpSection", { title: () => [], footer: () => [] }, ["default", "title"])
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0]![0]).toContain('LpSection has no slot "footer"')
    expect(warn.mock.calls[0]![0]).toContain("default, title")
  })
  test("says nothing about known slots and Vue's own keys", () => {
    warnUnknownSlots("LpSection", { default: () => [], _: 1, $stable: true }, ["default"])
    expect(warn).not.toHaveBeenCalled()
  })
})

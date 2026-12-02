import { expect, test } from "bun:test"
import { badgeOf, descriptionOf } from "../src/components/options"
import { stepIsNavigable, stepValue } from "../src/components/stepper"
import { ownRequiredMark, type FieldContext } from "../src/composables/useField"

test("badgeOf reads words alone as a neutral badge and keeps a given tone", () => {
  expect(badgeOf(undefined)).toBeNull()
  expect(badgeOf("")).toBeNull()
  expect(badgeOf("Recommended")).toEqual({ text: "Recommended", tone: "neutral" })
  expect(badgeOf({ text: "Beta", tone: "warning" })).toEqual({ text: "Beta", tone: "warning" })
  expect(badgeOf({ text: "New" })).toEqual({ text: "New", tone: "neutral" })
})

test("descriptionOf falls back to the disabled reason only when there is no description", () => {
  expect(descriptionOf({ description: "Own" })).toBe("Own")
  expect(descriptionOf({ description: "Own", disabled: true, disabledReason: "Why" })).toBe("Own")
  expect(descriptionOf({ disabled: true, disabledReason: "Why" })).toBe("Why")
  // An enabled option has nothing to explain, even with a reason left on it.
  expect(descriptionOf({ disabledReason: "Why" })).toBeUndefined()
  expect(descriptionOf({})).toBeUndefined()
})

test("stepIsNavigable: completed steps under true and \"completed\", every other step under \"all\"", () => {
  for (const mode of [true, "completed"] as const) {
    expect(stepIsNavigable(mode, "completed", true)).toBe(true)
    expect(stepIsNavigable(mode, "current", true)).toBe(false)
    expect(stepIsNavigable(mode, "pending", true)).toBe(false)
  }
  expect(stepIsNavigable("all", "completed", true)).toBe(true)
  expect(stepIsNavigable("all", "pending", true)).toBe(true)
  expect(stepIsNavigable("all", "current", true)).toBe(false)
})

test("stepIsNavigable: nothing without v-model:current or with navigable off", () => {
  for (const mode of [true, "completed", "all"] as const) expect(stepIsNavigable(mode, "completed", false)).toBe(false)
  expect(stepIsNavigable(false, "completed", true)).toBe(false)
  expect(stepIsNavigable(undefined, "completed", true)).toBe(false)
})

test("stepValue hands back a key for a keyed stepper and an index otherwise", () => {
  const steps = [{ key: "plan" }, { key: "region" }, {}]
  expect(stepValue(1, steps, 0)).toBe(0)
  expect(stepValue("region", steps, 0)).toBe("plan")
  // A step without a key falls back to its index.
  expect(stepValue("region", steps, 2)).toBe(2)
})

const field = (over: Partial<FieldContext>): FieldContext => ({ id: "f", invalid: false, required: false, disabled: false, ...over })

test("ownRequiredMark: a labelled required control draws its mark unless a required, labelled field already does", () => {
  expect(ownRequiredMark(true, true, null)).toBe(true)
  expect(ownRequiredMark(false, true, null)).toBe(false)
  expect(ownRequiredMark(true, false, null)).toBe(false)
  expect(ownRequiredMark(true, true, field({ required: true, label: "Consent" }))).toBe(false)
  // A field that is not required, or has no label to carry the mark, leaves it to the control.
  expect(ownRequiredMark(true, true, field({ label: "Consent" }))).toBe(true)
  expect(ownRequiredMark(true, true, field({ required: true }))).toBe(true)
})

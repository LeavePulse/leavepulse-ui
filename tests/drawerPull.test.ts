import { expect, test } from "bun:test"
import { anywhereLock, cssPx, ownsSideways, pullStarts } from "../src/components/drawerPull"

test("from the edge a pull starts within edgeSize past the system's strip", () => {
  expect(pullStarts("edge", 10, 72, 0)).toBe(true)
  expect(pullStarts("edge", 80, 72, 0)).toBe(false)
  expect(pullStarts("edge", 20, 72, 32)).toBe(false)
  expect(pullStarts("edge", 40, 72, 32)).toBe(true)
  expect(pullStarts("edge", 104, 72, 32)).toBe(true)
  expect(pullStarts("edge", 105, 72, 32)).toBe(false)
})

test("from anywhere a pull starts at any point past the system's strip", () => {
  expect(pullStarts("anywhere", 300, 72, 0)).toBe(true)
  expect(pullStarts("anywhere", 20, 72, 32)).toBe(false)
  expect(pullStarts("anywhere", 600, 72, 32)).toBe(true)
})

test("an anywhere pan pulls only once clearly sideways and lets a scroll go", () => {
  expect(anywhereLock({ x: 6, y: 1 })).toBe("wait")
  expect(anywhereLock({ x: 12, y: 2 })).toBe("pull")
  expect(anywhereLock({ x: -12, y: 2 })).toBe("pull")
  expect(anywhereLock({ x: 12, y: 10 })).toBe("wait")
  expect(anywhereLock({ x: 4, y: 12 })).toBe("reject")
  expect(anywhereLock({ x: 12, y: 12 })).toBe("reject")
})

test("the system's inset reads as px from px, rem or a bare number", () => {
  expect(cssPx("")).toBe(0)
  expect(cssPx(" 24px ")).toBe(24)
  expect(cssPx("1.5rem", 16)).toBe(24)
  expect(cssPx("20")).toBe(20)
  expect(cssPx("env(safe-area-inset-left)")).toBe(0)
  expect(cssPx("10vw")).toBe(0)
})

test("an element whose touch-action leaves no sideways pan owns the gesture", () => {
  expect(ownsSideways("auto")).toBe(false)
  expect(ownsSideways("manipulation")).toBe(false)
  expect(ownsSideways("pan-x pan-y")).toBe(false)
  expect(ownsSideways("pan-y")).toBe(true)
  expect(ownsSideways("none")).toBe(true)
  expect(ownsSideways("pinch-zoom")).toBe(true)
})

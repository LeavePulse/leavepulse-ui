import { expect, test } from "bun:test"
import { mixWedges, type Wedge } from "../src/components/pieWedges"

function lay(slices: [string, number][]): Wedge[] {
  let at = 0
  return slices.map(([key, size]) => {
    const w = { key, from: at, to: at + size, color: "red" }
    at = w.to
    return w
  })
}

function closed(ws: Wedge[]) {
  expect(ws[0]?.from ?? 0).toBe(0)
  for (let i = 1; i < ws.length; i++) expect(ws[i].from).toBeCloseTo(ws[i - 1].to, 9)
  expect(ws.at(-1)!.to).toBeCloseTo(1, 9)
}

test("a re-sort keeps the circle closed at every frame", () => {
  const before = lay([["a", 0.1], ["b", 0.4], ["c", 0.2], ["d", 0.3]])
  const after = lay([["b", 0.4], ["d", 0.3], ["c", 0.2], ["a", 0.1]])
  for (const t of [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1]) closed(mixWedges(before, after, t))
})

test("the ends of a re-sort are the two drawings", () => {
  const before = lay([["a", 0.1], ["b", 0.4], ["c", 0.5]])
  const after = lay([["c", 0.5], ["b", 0.4], ["a", 0.1]])
  const sized = (ws: Wedge[]) => ws.filter((w) => w.to - w.from > 1e-9).map((w) => [w.key.replace(/~.*$/, ""), +(w.to - w.from).toFixed(6)])
  expect(sized(mixWedges(before, after, 0))).toEqual(sized(before))
  expect(sized(mixWedges(before, after, 1))).toEqual(sized(after))
})

test("a slice that moves closes under a key of its own, so keys stay unique", () => {
  const before = lay([["a", 0.5], ["b", 0.5]])
  const after = lay([["b", 0.5], ["a", 0.5]])
  const keys = mixWedges(before, after, 0.5).map((w) => w.key)
  expect(new Set(keys).size).toBe(keys.length)
})

test("with the order kept, it eases the edges as before", () => {
  const before = lay([["a", 0.5], ["b", 0.5]])
  const after = lay([["a", 0.2], ["b", 0.8]])
  const mid = mixWedges(before, after, 0.5)
  expect(mid.map((w) => w.key)).toEqual(["a", "b"])
  expect(mid[0].to).toBeCloseTo(0.35, 9)
})

test("a new slice opens and a gone one closes in place", () => {
  const before = lay([["a", 0.5], ["gone", 0.5]])
  const after = lay([["a", 0.5], ["new", 0.5]])
  const mid = mixWedges(before, after, 0.5)
  expect(mid.map((w) => w.key)).toEqual(["a", "gone", "new"])
  closed(mid)
})

test("a move that is interrupted carries on from the drawing in flight", () => {
  const a = lay([["a", 0.1], ["b", 0.9]])
  const b = lay([["b", 0.9], ["a", 0.1]])
  const mid = mixWedges(a, b, 0.4)
  const back = mixWedges(mid, a, 0.5)
  closed(back)
  const keys = back.map((w) => w.key)
  expect(new Set(keys).size).toBe(keys.length)
})

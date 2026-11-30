import { describe, expect, test } from "bun:test"
import { de, es, extendLocale, pl, ru } from "../src/locales"
import { uk } from "../src/locales/uk"

const tokens = (text: string) => [...text.matchAll(/\{[a-zA-Z]+\}/g)].map((m) => m[0]).sort()

describe.each([["ru", ru], ["pl", pl], ["de", de], ["es", es]] as const)("%s label pack", (_code, pack) => {
  test("has every scope and key the Ukrainian pack has, and nothing else", () => {
    const shape = (p: object) => Object.entries(p).flatMap(([scope, labels]) => Object.keys(labels as object).map((k) => `${scope}.${k}`)).sort()
    expect(shape(pack)).toEqual(shape(uk))
  })

  test("keeps every placeholder of every label", () => {
    const wrong: string[] = []
    for (const [scope, labels] of Object.entries(uk)) {
      for (const [key, text] of Object.entries(labels as Record<string, string>)) {
        const mine = (pack as unknown as Record<string, Record<string, string>>)[scope]?.[key] ?? ""
        if (tokens(mine).join() !== tokens(text).join()) wrong.push(`${scope}.${key}: ${mine}`)
      }
    }
    expect(wrong).toEqual([])
  })
})

test("extendLocale changes the given labels and keeps the rest of the scope", () => {
  const mine = extendLocale(ru, { table: { empty: "Серверов нет" } })
  expect(mine.table.empty).toBe("Серверов нет")
  expect(Object.keys(mine.table)).toEqual(Object.keys(ru.table))
  expect(mine.modal).toBe(ru.modal)
})

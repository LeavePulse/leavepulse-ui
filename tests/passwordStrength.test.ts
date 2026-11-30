import { describe, expect, test } from "bun:test"
import { defaultPasswordRules, PASSWORD_STRENGTH_LABELS, passwordStrength } from "../src/components/passwordStrength"

const rules = defaultPasswordRules(PASSWORD_STRENGTH_LABELS)
const score = (value: string) => passwordStrength(value, rules).score

describe("passwordStrength", () => {
  test("an empty password has no level", () => {
    expect(passwordStrength("", rules)).toMatchObject({ score: 0, level: null })
  })

  test("shorter than the minimum is weak whatever else it has", () => {
    expect(score("Ab1!")).toBe(1)
  })

  test("more rules met reads stronger", () => {
    expect(score("abcdefgh")).toBeLessThan(score("abcdEFGH"))
    expect(score("abcdEFGH")).toBeLessThan(score("abcdEFG1"))
    expect(score("abcdEF1!")).toBe(4)
  })

  test("a long passphrase scores on its length", () => {
    expect(score("correct horse battery")).toBeGreaterThan(score("correcth"))
  })

  test("the checklist follows the rules, and the minimum length is worded in", () => {
    const { checks } = passwordStrength("abc1", rules)
    expect(checks.map((c) => [c.rule.id, c.met])).toEqual([["length", false], ["cases", false], ["digit", true], ["symbol", false]])
    expect(defaultPasswordRules(PASSWORD_STRENGTH_LABELS, 12)[0]!.label).toBe("At least 12 characters")
  })

  test("an app's own rules replace the defaults", () => {
    const own = [{ id: "pin", label: "Six digits", test: (v: string) => /^\d{6}$/.test(v) }]
    expect(passwordStrength("123456", own, 6).score).toBe(4)
    expect(passwordStrength("12345a", own, 6).score).toBe(1)
  })

  test("letters outside Latin count as cases", () => {
    expect(passwordStrength("пароль", rules).checks.find((c) => c.rule.id === "cases")!.met).toBe(false)
    expect(passwordStrength("ПарОль", rules).checks.find((c) => c.rule.id === "cases")!.met).toBe(true)
  })
})

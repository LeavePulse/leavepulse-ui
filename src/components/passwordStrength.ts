/*
 * How strong a password reads, from one table of rules. Each rule is a row:
 * what it asks for and the test that says it is met. The score, the meter's
 * segments, its word and the checklist all come from the same rows, so a rule
 * an app adds counts, shows and ticks without a second edit.
 *
 * It is a nudge, not a guarantee: a long passphrase of plain words can be
 * stronger than a short soup of symbols, which is why length past the minimum
 * scores on its own. The server still decides what it accepts.
 */

/** One requirement a password is checked against. */
export interface PasswordRule {
  /** Stable key, for the checklist's rows. */
  id: string
  /** What the rule asks for, as the checklist shows it. */
  label: string
  test: (value: string) => boolean
}

/** Wording of the default rules and of the strength levels. `{n}` is the minimum length. */
export type PasswordStrengthLabels = {
  length: string
  cases: string
  digit: string
  symbol: string
  weak: string
  fair: string
  good: string
  strong: string
  /** Read before the level by a screen reader: "Password strength: {level}". */
  summary: string
  /** Read after a checklist rule that is met. */
  met: string
}

export const PASSWORD_STRENGTH_LABELS: PasswordStrengthLabels = {
  length: "At least {n} characters",
  cases: "Upper and lower case letters",
  digit: "A number",
  symbol: "A symbol",
  weak: "Weak",
  fair: "Fair",
  good: "Good",
  strong: "Strong",
  summary: "Password strength: {level}",
  met: "met",
}

/** The kit's default rules, worded by `labels`. */
export function defaultPasswordRules(labels: PasswordStrengthLabels, minLength = 8): PasswordRule[] {
  return [
    { id: "length", label: labels.length.replace("{n}", String(minLength)), test: (v) => [...v].length >= minLength },
    { id: "cases", label: labels.cases, test: (v) => /\p{Ll}/u.test(v) && /\p{Lu}/u.test(v) },
    { id: "digit", label: labels.digit, test: (v) => /\p{Nd}/u.test(v) },
    { id: "symbol", label: labels.symbol, test: (v) => /[^\p{L}\p{Nd}\s]/u.test(v) },
  ]
}

/** The levels, weakest first: a score of 1 is `weak`, 4 is `strong`. */
export const PASSWORD_LEVELS = [
  { id: "weak", tone: "danger" },
  { id: "fair", tone: "warning" },
  { id: "good", tone: "brand" },
  { id: "strong", tone: "ok" },
] as const

export type PasswordLevel = (typeof PASSWORD_LEVELS)[number]

export interface PasswordStrength {
  /** 0 for an empty password, else 1 (weak) to 4 (strong). */
  score: number
  level: PasswordLevel | null
  /** Each rule with whether the value meets it. */
  checks: { rule: PasswordRule; met: boolean }[]
}

/*
 * The rules met, spread over four levels, plus one for length well past the
 * minimum. A password shorter than the minimum is weak whatever else it has:
 * three symbols are not a password.
 */
export function passwordStrength(value: string, rules: readonly PasswordRule[], minLength = 8): PasswordStrength {
  const checks = rules.map((rule) => ({ rule, met: !!value && rule.test(value) }))
  if (!value) return { score: 0, level: null, checks }
  const met = checks.filter((c) => c.met).length
  const long = [...value].length >= minLength + 6 ? 1 : 0
  const share = rules.length ? (met + long) / rules.length : 1
  let score = Math.max(1, Math.min(4, Math.round(share * 4)))
  if ([...value].length < minLength) score = 1
  return { score, level: PASSWORD_LEVELS[score - 1]!, checks }
}

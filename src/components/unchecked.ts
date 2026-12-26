/*
 * A prop type Vue's compiler cannot name. It knows no runtime type for RegExp,
 * so `RegExp | false` compiles to a prop declared Boolean, and a consumer's dev
 * build warns "Expected Boolean, got RegExp" about a value that is right.
 * Wrapped in this, the prop is declared without a runtime type and TypeScript
 * still checks it.
 */
export type Unchecked<T> = T extends unknown ? T : never

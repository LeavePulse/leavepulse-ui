declare const process: { env: { NODE_ENV?: string } }

/*
 * Written as the literal `process.env.NODE_ENV` so the consumer's bundler
 * replaces it (Vite and webpack both do for dependencies); where nothing
 * replaces it and no `process` exists, warnings simply stay off.
 */
export function isDev(): boolean {
  try {
    return process.env.NODE_ENV !== "production"
  } catch {
    return false
  }
}

/** A warning for the developer only. */
export function devWarn(message: string): void {
  if (isDev()) console.warn(`[@leavepulse/ui] ${message}`)
}

/**
 * Says so when a component was handed content for a slot it does not draw: Vue
 * drops it without a word, and the content is simply missing from the page.
 */
export function warnUnknownSlots(component: string, slots: object, known: readonly string[]): void {
  if (!isDev()) return
  for (const name of Object.keys(slots)) {
    if (known.includes(name) || name.startsWith("_") || name.startsWith("$")) continue
    devWarn(`${component} has no slot "${name}", so what was passed to it is not drawn. Its slots: ${known.join(", ")}.`)
  }
}

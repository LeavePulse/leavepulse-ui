import { de } from "./de"
import { es } from "./es"
import { pl } from "./pl"
import { ru } from "./ru"
import { uk, type KitLabels } from "./uk"

/*
 * The kit's language packs, and two helpers for an app's own.
 *
 *   app.use(lpConfig({ labels: ru }))
 *   const myRu = extendLocale(ru, { table: { empty: "Серверов нет" } })   // change a few
 *   const fr = defineLocale({ ... })                                       // a whole new one, checked complete
 *
 * English is the components' own default, so it needs no pack.
 */
export { de, es, pl, ru, uk }

/** Every pack shipped, by language code, with the language's own name. */
export const KIT_LOCALES = {
  en: { name: "English", labels: undefined },
  uk: { name: "Українська", labels: uk },
  ru: { name: "Русский", labels: ru },
  pl: { name: "Polski", labels: pl },
  de: { name: "Deutsch", labels: de },
  es: { name: "Español", labels: es },
} as const satisfies Record<string, { name: string; labels: KitLabels | undefined }>

export type KitLocaleCode = keyof typeof KIT_LOCALES

/** A complete pack of the app's own: the type checks that no scope or key is missing. */
export function defineLocale(labels: KitLabels): KitLabels {
  return labels
}

type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? Partial<T[K]> : T[K] }

/** A pack with some labels changed, scope by scope; the rest come from `base`. */
export function extendLocale(base: KitLabels, overrides: DeepPartial<KitLabels>): KitLabels {
  const out = { ...base } as Record<string, Record<string, string>>
  for (const [scope, labels] of Object.entries(overrides)) {
    if (labels) out[scope] = { ...(out[scope] ?? {}), ...(labels as Record<string, string>) }
  }
  return out as unknown as KitLabels
}

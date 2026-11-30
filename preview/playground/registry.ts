import type { ComponentEntry, EntryDef } from "./entries/shared"
import sectionTable from "./sections.json"

/*
 * The preview's catalogue, read off the file tree: every entry is its own file,
 * entries/<section>/<id>.ts, so adding one is adding a file. The section is the
 * folder (described once, in sections.json, which the README catalogue reads
 * too), the id is the file name, and a section lists its entries by name.
 */

export type { ComponentEntry } from "./entries/shared"

export interface Section {
  id: string
  title: string
  icon: string
  /** One line for the index: what the section is for. */
  lead: string
  entries: ComponentEntry[]
}

const files = import.meta.glob<EntryDef>("./entries/*/*.ts", { eager: true, import: "default" })

const bySection = new Map<string, ComponentEntry[]>()
for (const [path, def] of Object.entries(files)) {
  const [, section, id] = /^\.\/entries\/([^/]+)\/([^/]+)\.ts$/.exec(path)!
  if (!sectionTable.some((s) => s.id === section)) console.error(`preview: entries/${section}/ has no row in sections.json`)
  const list = bySection.get(section!) ?? []
  list.push({ ...def, id: id! })
  bySection.set(section!, list)
}

const byName = (a: ComponentEntry, b: ComponentEntry) => a.name.localeCompare(b.name, "en")

export const sections: Section[] = sectionTable.map(({ id, title, icon, lead }) => ({
  id,
  title,
  icon,
  lead,
  entries: (bySection.get(id) ?? []).sort(byName),
}))

export const sectionOf = new Map(sections.flatMap((s) => s.entries.map((e) => [e.id, s] as const)))

export const registry: ComponentEntry[] = sections.flatMap((s) => s.entries)

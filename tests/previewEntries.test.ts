import { expect, test } from "bun:test"
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"

/*
 * The preview reads its catalogue off the file tree (preview/playground/registry.ts):
 * entries/<section>/<id>.ts, one entry per file, the section described in
 * sections.json. A folder without a row, or a row without a folder, would
 * leave entries unlisted or a section empty without anything failing.
 */
const playground = join(import.meta.dir, "..", "preview/playground")
const entries = join(playground, "entries")
const sections: { id: string }[] = JSON.parse(readFileSync(join(playground, "sections.json"), "utf8"))
const folders = readdirSync(entries).filter((name) => statSync(join(entries, name)).isDirectory())

test("every entries folder is a section in sections.json, and every section has a folder", () => {
  expect(folders.sort()).toEqual(sections.map((s) => s.id).sort())
})

test("every entry file is one default-exported entry named by its file", () => {
  for (const folder of folders) {
    for (const file of readdirSync(join(entries, folder))) {
      expect(file, `${folder}/${file}`).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*\.ts$/)
      const source = readFileSync(join(entries, folder, file), "utf8")
      expect(source, `${folder}/${file}`).toContain("export default {")
      expect(source, `${folder}/${file} takes its id from the file name`).not.toMatch(/^  id:\s*"/m)
    }
  }
})

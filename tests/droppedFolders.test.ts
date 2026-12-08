import { describe, expect, it } from "bun:test"
import { splitDrop } from "../src/composables/droppedFolders"

type Fake = { name: string; isFile: boolean; isDirectory: boolean; file?: (ok: (f: File) => void) => void; createReader?: () => { readEntries: (ok: (e: Fake[]) => void) => void } }

const file = (name: string): Fake => ({ name, isFile: true, isDirectory: false, file: (ok) => ok(new File(["x"], name)) })
function dir(name: string, kids: Fake[], size = 2): Fake {
  return {
    name,
    isFile: false,
    isDirectory: true,
    createReader: () => {
      let at = 0
      return { readEntries: (ok) => { const next = kids.slice(at, at + size); at += size; ok(next) } }
    },
  }
}
function drop(entries: Fake[], files: File[]): DataTransfer {
  const items = entries.map((entry) => ({ kind: "file", webkitGetAsEntry: () => entry }))
  return { items, files } as unknown as DataTransfer
}

describe("splitDrop", () => {
  it("leaves a drop without folders as its files", () => {
    const a = new File(["a"], "a.txt")
    const split = splitDrop(drop([file("a.txt")], [a]))
    expect(split.hasFolders).toBe(false)
    expect(split.files).toEqual([a])
  })

  it("reads a folder through every batch with paths, and keeps the folder itself out of the loose files", async () => {
    const loose = new File(["l"], "loose.png")
    const tree = dir("mods", [file("a.jar"), file("b.jar"), dir("cfg", [file("c.toml")]), file("d.jar")])
    const split = splitDrop(drop([tree, file("loose.png")], [new File([], "mods"), loose]))
    expect(split.hasFolders).toBe(true)
    expect(split.files).toEqual([loose])
    const [folder] = await split.folders
    expect(folder!.name).toBe("mods")
    expect(folder!.files.map((f) => f.path)).toEqual(["mods/a.jar", "mods/b.jar", "mods/cfg/c.toml", "mods/d.jar"])
  })
})

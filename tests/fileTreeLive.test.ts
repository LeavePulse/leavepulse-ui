import { expect, test } from "bun:test"
import {
  applyFileTreeDelta,
  fileDropTarget,
  fileTreeArrivals,
  nearestSurvivor,
  type FileNode,
  type FileTreeIndex,
} from "../src/components/fileTree"

function tree(): FileNode[] {
  return [
    {
      id: "src",
      name: "src",
      kind: "dir",
      children: [
        { id: "src/a.ts", name: "a.ts", kind: "file", size: 1 },
        { id: "src/lib", name: "lib", kind: "dir", children: [{ id: "src/lib/x.ts", name: "x.ts", kind: "file" }] },
        { id: "src/lazy", name: "lazy", kind: "dir" },
      ],
    },
    { id: "docs", name: "docs", kind: "dir", children: [{ id: "docs/a.md", name: "a.md", kind: "file" }] },
    { id: "README.md", name: "README.md", kind: "file", size: 10 },
  ]
}

function indexOf(nodes: FileNode[]): FileTreeIndex {
  const byId = new Map<string, FileNode>()
  const parentOfId = new Map<string, string>()
  const walk = (list: FileNode[], parent?: string) => {
    for (const node of list) {
      byId.set(node.id, node)
      if (parent !== undefined) parentOfId.set(node.id, parent)
      if (node.children) walk(node.children, node.id)
    }
  }
  walk(nodes)
  return { byId, parentOfId }
}

test("an empty delta hands back the same array", () => {
  const nodes = tree()
  expect(applyFileTreeDelta(nodes, {})).toBe(nodes)
  expect(applyFileTreeDelta(nodes, { removed: ["missing"] })).toBe(nodes)
})

test("a change deep down renews only the path to it", () => {
  const nodes = tree()
  const next = applyFileTreeDelta(nodes, { changed: [{ id: "src/lib/x.ts", size: 42 }] })
  expect(next).not.toBe(nodes)
  expect(next[0]).not.toBe(nodes[0])
  expect(next[0].children![1]).not.toBe(nodes[0].children![1])
  expect(next[0].children![1].children![0]).toEqual({ id: "src/lib/x.ts", name: "x.ts", kind: "file", size: 42 })
  // Untouched siblings and branches are the same objects.
  expect(next[0].children![0]).toBe(nodes[0].children![0])
  expect(next[0].children![2]).toBe(nodes[0].children![2])
  expect(next[1]).toBe(nodes[1])
  expect(next[2]).toBe(nodes[2])
  // The input is left as it was.
  expect(nodes[0].children![1].children![0].size).toBeUndefined()
})

test("a change cannot move an entry to another id", () => {
  const next = applyFileTreeDelta(tree(), { changed: [{ id: "README.md", name: "README.txt" }] })
  expect(next[2]).toEqual({ id: "README.md", name: "README.txt", kind: "file", size: 10 })
})

test("removing drops the entry and what is under it, sharing the rest", () => {
  const nodes = tree()
  const next = applyFileTreeDelta(nodes, { removed: ["src/lib", "README.md"] })
  expect(next.map((n) => n.id)).toEqual(["src", "docs"])
  expect(next[0].children!.map((n) => n.id)).toEqual(["src/a.ts", "src/lazy"])
  expect(next[1]).toBe(nodes[1])
})

test("adding lands under a loaded parent, last; an unloaded or missing parent is skipped", () => {
  const nodes = tree()
  const next = applyFileTreeDelta(nodes, {
    added: [
      { parent: "src", node: { id: "src/b.ts", name: "b.ts", kind: "file" } },
      { parent: null, node: { id: "new", name: "new", kind: "dir", children: [] } },
      { parent: "src/lazy", node: { id: "src/lazy/c.ts", name: "c.ts", kind: "file" } },
      { parent: "nowhere", node: { id: "nowhere/d.ts", name: "d.ts", kind: "file" } },
    ],
  })
  expect(next.map((n) => n.id)).toEqual(["src", "docs", "README.md", "new"])
  expect(next[0].children!.map((n) => n.id)).toEqual(["src/a.ts", "src/lib", "src/lazy", "src/b.ts"])
  expect(next[0].children![2]).toBe(nodes[0].children![2])
  expect(next[1]).toBe(nodes[1])
})

test("adding an id already there replaces it and keeps its loaded children", () => {
  const nodes = tree()
  const next = applyFileTreeDelta(nodes, { added: [{ parent: "src", node: { id: "src/lib", name: "lib", kind: "dir", modified: 5 } }] })
  const lib = next[0].children![1]
  expect(next[0].children!.length).toBe(3)
  expect(lib.modified).toBe(5)
  expect(lib.children).toBe(nodes[0].children![1].children)
})

test("removed and added together: a rename", () => {
  const next = applyFileTreeDelta(tree(), {
    removed: ["docs/a.md"],
    added: [{ parent: "docs", node: { id: "docs/b.md", name: "b.md", kind: "file" } }],
  })
  expect(next[1].children!.map((n) => n.id)).toEqual(["docs/b.md"])
})

test("arrivals: only entries of folders loaded before and after", () => {
  const before = tree()
  const after = applyFileTreeDelta(before, {
    removed: ["src/lib", "README.md"],
    added: [
      { parent: "docs", node: { id: "docs/b.md", name: "b.md", kind: "file" } },
      { parent: null, node: { id: "top", name: "top", kind: "file" } },
    ],
    // A folder read for the first time is a fold, not arrivals.
    changed: [{ id: "src/lazy", children: [{ id: "src/lazy/c.ts", name: "c.ts", kind: "file" }] }],
  })
  const { added, removed } = fileTreeArrivals(indexOf(before), indexOf(after))
  expect(added.sort()).toEqual(["docs/b.md", "top"])
  // Of a removed folder only its row counts: x.ts leaves with it.
  expect(removed.sort()).toEqual(["README.md", "src/lib"])
})

test("arrivals: a first listing and a folder unloaded are not motion", () => {
  expect(fileTreeArrivals(indexOf([]), indexOf(tree()))).toEqual({ added: [], removed: [] })
  const unloaded = applyFileTreeDelta(tree(), { changed: [{ id: "docs", children: undefined }] })
  expect(fileTreeArrivals(indexOf(tree()), indexOf(unloaded))).toEqual({ added: [], removed: [] })
})

test("focus heir: next for a gone entry, previous for a hidden one", () => {
  const before = ["a", "b", "c", "d"]
  expect(nearestSurvivor(before, new Set(["a", "c", "d"]), "b")).toBe("c")
  expect(nearestSurvivor(before, new Set(["a", "b"]), "d")).toBe("b")
  expect(nearestSurvivor(before, new Set(["a", "d"]), "c", "previous")).toBe("a")
  expect(nearestSurvivor(before, new Set(["x"]), "q")).toBe("x")
  expect(nearestSurvivor([], new Set(), "q")).toBeUndefined()
})

test("drop target: a folder itself, a file's folder, the top level", () => {
  const { byId, parentOfId } = indexOf(tree())
  expect(fileDropTarget(null, byId, parentOfId)).toBeNull()
  expect(fileDropTarget(byId.get("src/lib")!, byId, parentOfId)?.id).toBe("src/lib")
  expect(fileDropTarget(byId.get("src/a.ts")!, byId, parentOfId)?.id).toBe("src")
  expect(fileDropTarget(byId.get("README.md")!, byId, parentOfId)).toBeNull()
})

test("drop target: a disabled folder refuses, and `decide` overrides", () => {
  const nodes: FileNode[] = [
    { id: "ro", name: "ro", kind: "dir", disabled: true, children: [{ id: "ro/f", name: "f", kind: "file" }] },
    { id: "ok", name: "ok", kind: "dir", children: [] },
  ]
  const { byId, parentOfId } = indexOf(nodes)
  expect(fileDropTarget(byId.get("ro")!, byId, parentOfId)).toBeUndefined()
  expect(fileDropTarget(byId.get("ro/f")!, byId, parentOfId)).toBeUndefined()
  const decide = (node: FileNode) => (node.id === "ok" ? null : byId.get("ok")!)
  expect(fileDropTarget(byId.get("ok")!, byId, parentOfId, decide)).toBeUndefined()
  expect(fileDropTarget(byId.get("ro/f")!, byId, parentOfId, decide)?.id).toBe("ok")
  // The empty space is the top level whatever `decide` says.
  expect(fileDropTarget(null, byId, parentOfId, decide)).toBeNull()
})

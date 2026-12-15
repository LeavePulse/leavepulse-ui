import { describe, expect, test } from "bun:test"
import { pickElement, renderSnapshot, type UiNode } from "../src/composables/uiTree"

const node = (role: string, name: string, children: UiNode[] = []): UiNode => ({ id: `${role}-${name}`, role, name, states: [], children })
const launcher = () =>
  node("document", "LeavePulse", [
    node("group", "", [
      node("main", "Library", [node("button", "Play"), node("button", "Play now"), node("button", "Install selected version"), node("tab", "Library")]),
    ]),
  ])

describe("renderSnapshot", () => {
  test("one line per element with role, name, value, states, centre and id; nameless wrappers fold", () => {
    const tree = launcher()
    const play = tree.children[0]!.children[0]!.children[0]!
    play.states = ["focused"]
    play.bounds = [0.8, 0.1, 0.1, 0.04]
    tree.children[0]!.children[0]!.children.push({ id: "e9", role: "textbox", name: "Search", value: "a\nb", states: [], children: [] })
    const text = renderSnapshot(tree)
    expect(text.startsWith('- document "LeavePulse" #document-LeavePulse\n')).toBe(true)
    expect(text).toContain('    - button "Play" [focused] @0.85,0.12 #button-Play\n')
    expect(text).toContain('- textbox "Search" = "a b" #e9')
    expect(text).not.toContain("- group")
    expect(renderSnapshot(tree, { bounds: false })).not.toContain("@0.85")
  })
})

describe("pickElement", () => {
  test("exact name ignoring case before a unique partial one, and by id", () => {
    const tree = launcher()
    expect(pickElement(tree, { role: "Button", name: "play" }).name).toBe("Play")
    expect(pickElement(tree, { role: "button", name: "install" }).name).toBe("Install selected version")
    expect(pickElement(tree, { id: "tab-Library" }).role).toBe("tab")
  })
  test("a miss names what it could have meant", () => {
    const tree = launcher()
    const miss = (role: string, name: string) => {
      try {
        pickElement(tree, { role, name })
      } catch (e) {
        return (e as Error).message
      }
      return ""
    }
    expect(miss("button", "Stop")).toContain('no button named "Stop"')
    expect(miss("button", "Stop")).toContain('"Play now"')
    expect(miss("button", "pla")).toContain('2 buttons have "pla"')
    expect(miss("slider", "x")).toContain("no slider on the page")
    expect(() => pickElement(tree, { id: "gone" })).toThrow(/take a new snapshot/)
    expect(() => pickElement(tree, { role: "button", name: "Play", nth: 1 })).toThrow(/only 1 button/)
  })
})

import { describe, expect, test } from "bun:test"
import { MENU_LABELS, menuItemBuilders, type MenuItemContext } from "../src/components/menuItems"
import { fillLabel, joinMenus, jsonText, plainText, tsvLine } from "../src/components/menuText"
import { CODE_EXTENSIONS, codeFileName } from "../src/components/codeHighlight"
import { de, es, pl, ru } from "../src/locales"
import { uk } from "../src/locales/uk"

function context() {
  const log: string[] = []
  const ctx: MenuItemContext = {
    labels: () => MENU_LABELS,
    copy: (text) => log.push(`copy:${text}`),
    readText: async () => null,
    openLink: () => {},
    download: () => {},
    saveText: (name, text, type) => log.push(`save:${name}:${text}:${type ?? ""}`),
  }
  return { log, items: menuItemBuilders(ctx) }
}

describe("menu text helpers", () => {
  test("plainText writes a value the way it reads", () => {
    expect(plainText(null)).toBe("")
    expect(plainText(undefined)).toBe("")
    expect(plainText(42)).toBe("42")
    expect(plainText(false)).toBe("false")
    expect(plainText(new Date("2026-01-02T03:04:05Z"))).toBe("2026-01-02T03:04:05.000Z")
    expect(plainText(new Date("nope"))).toBe("")
    expect(plainText({ a: 1, b: [2] })).toBe('{"a":1,"b":[2]}')
  })

  test("tsvLine is one line a spreadsheet pastes as a row", () => {
    expect(tsvLine(["a", 1, null, "two\twords", "line\nbreak"])).toBe("a\t1\t\ttwo words\tline break")
  })

  test("jsonText indents, and survives a cycle and a BigInt", () => {
    expect(jsonText({ a: 1 })).toBe('{\n  "a": 1\n}')
    const loop: Record<string, unknown> = { name: "x" }
    loop.self = loop
    expect(jsonText(loop, 0)).toBe('{"name":"x","self":"[Circular]"}')
    expect(jsonText({ n: 10n }, 0)).toBe('{"n":"10"}')
    expect(jsonText(undefined)).toBe("")
  })

  test("fillLabel fills the placeholders it knows and leaves the rest", () => {
    expect(fillLabel("Copy line {line}", { line: 12 })).toBe("Copy line 12")
    expect(fillLabel("Download as {name}", {})).toBe("Download as {name}")
  })

  test("joinMenus from menuText and menuItems is one function", async () => {
    const viaItems = (await import("../src/components/menuItems")).joinMenus
    expect(viaItems).toBe(joinMenus)
    const out = joinMenus([{ label: "a" }], [], null, [{ label: "b" }])
    expect(out.map((i) => [i.label, !!i.separatorBefore])).toEqual([["a", false], ["b", true]])
  })
})

describe("display menu builders", () => {
  test("copyJsonItem copies the value as indented JSON, read when picked", () => {
    const { items, log } = context()
    let row = { id: 1 }
    const item = items.copyJsonItem(() => row)
    row = { id: 2 }
    item.onSelect?.()
    expect(item.label).toBe("Copy as JSON")
    expect(log).toEqual(['copy:{\n  "id": 2\n}'])
  })

  test("saveTextItem names the file and saves the text", () => {
    const { items, log } = context()
    const item = items.saveTextItem("server.properties", () => "motd=hi", "text/plain")
    expect(item.label).toBe("Download as server.properties")
    item.onSelect?.()
    expect(log).toEqual(["save:server.properties:motd=hi:text/plain"])
    expect(items.saveTextItem("empty.txt", "").disabled).toBe(true)
  })
})

describe("codeFileName", () => {
  test("keeps a title that is a file name", () => {
    expect(codeFileName("server.properties", "properties")).toBe("server.properties")
    expect(codeFileName("docker-compose.yml", "yaml")).toBe("docker-compose.yml")
  })
  test("adds the language's extension to a plain title, or names it code", () => {
    expect(codeFileName("Install script", "bash")).toBe("Install-script.sh")
    expect(codeFileName(undefined, "python")).toBe("code.py")
    expect(codeFileName("  ", "plain")).toBe("code.txt")
    expect(codeFileName("a/b:c", "ts")).toBe("abc.ts")
  })
  test("every language has an extension", () => {
    for (const ext of Object.values(CODE_EXTENSIONS)) expect(ext).toMatch(/^[a-z]+$/)
  })
})

describe("display menu labels", () => {
  const keys = ["copyCell", "copyRow", "copyRowTsv", "copyRowJson", "copyLine", "downloadAs", "copyStack", "exportPng", "copyColour", "focus"] as const
  test("every locale pack translates the display menu keys, placeholders kept", () => {
    for (const pack of [uk, ru, pl, de, es]) {
      const menu = pack.menu as Record<string, string>
      for (const key of keys) {
        expect(typeof menu[key]).toBe("string")
        expect(menu[key]).not.toBe(MENU_LABELS[key])
      }
      expect(menu.copyLine).toContain("{line}")
      expect(menu.downloadAs).toContain("{name}")
    }
  })
})

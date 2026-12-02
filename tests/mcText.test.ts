import { describe, expect, test } from "bun:test"
import { editMcText, mcPlainText, mcSelectionStyle, readMcText, snapMcSelection } from "../src/components/mcText"

const styles = (source: string, markup: "legacy" | "ampersand" | "minimessage") =>
  readMcText(source, markup).map((r) => [r.text, r.style.color ?? "", ...(["bold", "italic", "underlined", "strikethrough", "obfuscated"] as const).filter((d) => r.style[d]), ...(r.raw ? ["raw"] : [])])

describe("reading legacy and & codes", () => {
  test("colours, decorations, reset; a colour clears the decorations", () => {
    expect(styles("§aGreen §lbold§r plain §cred", "legacy")).toEqual([
      ["Green ", "#55ff55"],
      ["bold", "#55ff55", "bold"],
      [" plain ", ""],
      ["red", "#ff5555"],
    ])
    expect(styles("§lB§eY", "legacy")).toEqual([
      ["B", "", "bold"],
      ["Y", "#ffff55"],
    ])
  })

  test("hex: §x§r§r§g§g§b§b and &#rrggbb", () => {
    expect(styles("§x§1§2§3§4§5§6Hex", "legacy")).toEqual([["Hex", "#123456"]])
    expect(styles("&#ABCDEFHex &lb", "ampersand")).toEqual([
      ["Hex ", "#abcdef"],
      ["b", "#abcdef", "bold"],
    ])
  })

  test("an unknown code and a lone mark stay text", () => {
    expect(mcPlainText("&zA & B §", "ampersand")).toBe("&zA & B §")
    expect(mcPlainText("§zA", "legacy")).toBe("§zA")
  })
})

describe("reading MiniMessage", () => {
  test("named colours, hex, decorations and closing tags", () => {
    expect(styles("<red>R<bold>B</bold></red> <#00ff00>G</#00ff00> <color:gold>O", "minimessage")).toEqual([
      ["R", "#ff5555"],
      ["B", "#ff5555", "bold"],
      [" ", ""],
      ["G", "#00ff00"],
      [" ", ""],
      ["O", "#ffaa00"],
    ])
  })

  test("negation and <reset>", () => {
    expect(styles("<b>a<!b>b</!b>c<reset>d", "minimessage")).toEqual([
      ["a", "", "bold"],
      ["b", ""],
      ["c", "", "bold"],
      ["d", ""],
    ])
    expect(styles("<b>x<bold:false>y</bold>", "minimessage")).toEqual([
      ["x", "", "bold"],
      ["y", ""],
    ])
  })

  test("a gradient spreads its stops across the characters inside it", () => {
    const runs = readMcText("<gradient:#ff0000:#0000ff>abc</gradient>", "minimessage")
    expect(runs.map((r) => r.style.color)).toEqual(["#ff0000", "#800080", "#0000ff"])
  })

  test("tags it does not draw are kept as written, raw", () => {
    expect(styles("<click:run_command:'/spawn'><green>Go</green></click> <papi:player_name>", "minimessage")).toEqual([
      ["<click:run_command:'/spawn'>", "", "raw"],
      ["Go", "#55ff55"],
      ["</click>", "", "raw"],
      [" ", ""],
      ["<papi:player_name>", "", "raw"],
    ])
  })

  test("escapes and <newline>", () => {
    expect(mcPlainText("a \\<red> b<newline>c", "minimessage")).toBe("a <red> b\nc")
  })
})

describe("the selection", () => {
  test("snaps off the middle of a code or a tag", () => {
    expect(snapMcSelection("ab§ccd", "legacy", { from: 3, to: 5 })).toEqual({ from: 2, to: 5 })
    expect(snapMcSelection("a<red>b</red>", "minimessage", { from: 2, to: 9 })).toEqual({ from: 1, to: 13 })
  })

  test("reports a shared colour, mixed colours and decorations on all of it", () => {
    expect(mcSelectionStyle("§a§lab§cc", "legacy", { from: 4, to: 6 })).toEqual({
      color: "#55ff55",
      decorations: { bold: true, italic: false, underlined: false, strikethrough: false, obfuscated: false },
    })
    expect(mcSelectionStyle("§a§lab§cc", "legacy", { from: 4, to: 9 }).color).toBe("mixed")
  })
})

describe("changing the selection", () => {
  test("legacy: the selection gets its codes and the text after it keeps its style", () => {
    const r = editMcText("§aHello world", "legacy", { from: 8, to: 13 }, { kind: "color", color: "#ff5555" })
    expect(r.source).toBe("§aHello §cworld")
    const mid = editMcText("§aHello world", "legacy", { from: 2, to: 7 }, { kind: "decoration", decoration: "bold", on: true })
    // The selection writes its own codes in full; the ones right before it were dead and go.
    expect(mid.source).toBe("§a§lHello§a world")
    expect(mcPlainText(mid.source, "legacy")).toBe("Hello world")
    expect(readMcText(mid.source, "legacy").at(-1)!.style).toEqual({ color: "#55ff55" })
  })

  test("legacy: a gradient writes one hex colour per character", () => {
    const r = editMcText("ab", "ampersand", { from: 0, to: 2 }, { kind: "gradient", stops: ["#ff0000", "#0000ff"] })
    expect(r.source).toBe("&#ff0000a&#0000ffb")
    const legacy = editMcText("ab", "legacy", { from: 0, to: 1 }, { kind: "color", color: "#123456" })
    expect(legacy.source).toBe("§x§1§2§3§4§5§6a§rb")
  })

  test("legacy: codes left dead before the selection are dropped, and the selection follows", () => {
    const r = editMcText("§eHi", "legacy", { from: 2, to: 4 }, { kind: "color", color: "#ff5555" })
    expect(r.source).toBe("§cHi")
    expect(r.selection).toEqual({ from: 0, to: 4 })
    expect(editMcText("&e&lHi", "ampersand", { from: 4, to: 6 }, { kind: "color", color: "#123456" }).source).toBe("&#123456&lHi")
  })

  test("legacy: clear writes a reset", () => {
    expect(editMcText("§c§lAB", "legacy", { from: 4, to: 5 }, { kind: "clear" }).source).toBe("§rA§c§lB")
    expect(editMcText("x§c§lAB", "legacy", { from: 5, to: 6 }, { kind: "clear" }).source).toBe("x§rA§c§lB")
  })

  test("MiniMessage: wraps the selection and keeps what it does not draw", () => {
    const src = "Hi <click:open_url:'https://x'>there</click>"
    const r = editMcText(src, "minimessage", { from: 3, to: src.length }, { kind: "color", color: "#55ff55" })
    expect(r.source).toBe("Hi <green><click:open_url:'https://x'>there</click></green>")
    expect(r.selection).toEqual({ from: 3, to: r.source.length })
  })

  test("MiniMessage: a new colour drops the colour tags paired inside the selection", () => {
    const r = editMcText("<red>a</red>b", "minimessage", { from: 0, to: 13 }, { kind: "gradient", stops: ["#000000", "#ffffff"] })
    expect(r.source).toBe("<gradient:#000000:#ffffff>ab</gradient>")
  })

  test("MiniMessage: decoration off is written as name:false", () => {
    const r = editMcText("<b>abc</b>", "minimessage", { from: 4, to: 5 }, { kind: "decoration", decoration: "bold", on: false })
    expect(r.source).toBe("<b>a<bold:false>b</bold>c</b>")
    expect(readMcText(r.source, "minimessage").map((x) => !!x.style.bold)).toEqual([true, false, true])
  })

  test("an empty selection changes nothing", () => {
    expect(editMcText("§aA", "legacy", { from: 2, to: 2 }, { kind: "clear" }).source).toBe("§aA")
  })
})

import { expect, test } from "bun:test"
import { tokenizeLine, tokenizeLines, tokenizeProperties, type Token } from "../src/components/codeHighlight"

const colour = (kind: string, fallback: string) => `text-[color:var(--lp-code-${kind},var(--color-${fallback}))]`
const COMMENT = `${colour("comment", "muted")} italic`
const KEY = colour("property", "muted-strong")
const VALUE = colour("string", "action")
const PUNCT = colour("punct", "muted")
const ESCAPE = colour("keyword", "brand")
const NUMBER = colour("number", "accent")
const FLAG = colour("boolean", "accent")

const pairs = (tokens: Token[]) => tokens.map((t) => [t.text, t.cls])
const one = (line: string) => pairs(tokenizeProperties([line])[0]!)

test("# and ! open a comment, after blanks too", () => {
  expect(one("#Minecraft server properties")).toEqual([["#Minecraft server properties", COMMENT]])
  expect(one("! legacy comment")).toEqual([["! legacy comment", COMMENT]])
  expect(one("   # indented")).toEqual([["   ", ""], ["# indented", COMMENT]])
})

test("key=value, key: value and key value", () => {
  expect(one("motd=A Minecraft Server")).toEqual([["motd", KEY], ["=", PUNCT], ["A Minecraft Server", VALUE]])
  expect(one("level-name: world")).toEqual([["level-name", KEY], [":", PUNCT], [" ", ""], ["world", VALUE]])
  expect(one("gamemode survival")).toEqual([["gamemode", KEY], [" ", ""], ["survival", VALUE]])
  expect(one("key = value")).toEqual([["key", KEY], [" ", ""], ["=", PUNCT], [" ", ""], ["value", VALUE]])
})

test("a value that is all a flag or a number takes that colour", () => {
  expect(one("online-mode=true")).toEqual([["online-mode", KEY], ["=", PUNCT], ["true", FLAG]])
  expect(one("server-port=25565")).toEqual([["server-port", KEY], ["=", PUNCT], ["25565", NUMBER]])
  expect(one("motd=true story")).toEqual([["motd", KEY], ["=", PUNCT], ["true story", VALUE]])
})

test("an empty value and a key alone", () => {
  expect(one("level-seed=")).toEqual([["level-seed", KEY], ["=", PUNCT]])
  expect(one("lonely")).toEqual([["lonely", KEY]])
})

test("a # or = inside a value is text, a second separator too", () => {
  expect(one("motd=#1 server=best")).toEqual([["motd", KEY], ["=", PUNCT], ["#1 server=best", VALUE]])
})

test("escapes stand out, in the key (an escaped separator stays in it) and in the value", () => {
  expect(one("a\\=b=c\\td")).toEqual([
    ["a", KEY], ["\\=", ESCAPE], ["b", KEY], ["=", PUNCT], ["c", VALUE], ["\\t", ESCAPE], ["d", VALUE],
  ])
  expect(one("motd=\\u00A7aHello")).toEqual([["motd", KEY], ["=", PUNCT], ["\\u00A7", ESCAPE], ["aHello", VALUE]])
  expect(one("path=C:\\\\games")).toEqual([["path", KEY], ["=", PUNCT], ["C:", VALUE], ["\\\\", ESCAPE], ["games", VALUE]])
})

test("a trailing backslash goes on in the next line, whose blanks are dropped", () => {
  const [first, second, third] = tokenizeProperties(["fruits=apple, \\", "    banana", "next=1"])
  expect(pairs(first!)).toEqual([["fruits", KEY], ["=", PUNCT], ["apple, ", VALUE], ["\\", PUNCT]])
  // The value goes on: a `#` here is text, and a lone word is not read as a number.
  expect(pairs(second!)).toEqual([["    ", ""], ["banana", VALUE]])
  expect(pairs(third!)).toEqual([["next", KEY], ["=", PUNCT], ["1", NUMBER]])
  expect(pairs(tokenizeProperties(["a=x\\", "#not a comment"])[1]!)).toEqual([["#not a comment", VALUE]])
  expect(pairs(tokenizeProperties(["a=x\\", "  42"])[1]!)).toEqual([["  ", ""], ["42", VALUE]])
})

test("an even run of backslashes is escapes, not a continuation", () => {
  const [first, second] = tokenizeProperties(["a=b\\\\", "c=d"])
  expect(pairs(first!)).toEqual([["a", KEY], ["=", PUNCT], ["b", VALUE], ["\\\\", ESCAPE]])
  expect(pairs(second!)).toEqual([["c", KEY], ["=", PUNCT], ["d", VALUE]])
})

test("a comment line never goes on", () => {
  const [, second] = tokenizeProperties(["# note \\", "key=v"])
  expect(pairs(second!)).toEqual([["key", KEY], ["=", PUNCT], ["v", VALUE]])
})

test("a key split before its separator finds it on the next line", () => {
  const [first, second] = tokenizeProperties(["key \\", "  = value"])
  expect(pairs(first!)).toEqual([["key", KEY], [" ", ""], ["\\", PUNCT]])
  expect(pairs(second!)).toEqual([["  ", ""], ["=", PUNCT], [" ", ""], ["value", VALUE]])
})

test("blank lines stay empty, and the shared entry points route to it", () => {
  expect(tokenizeProperties(["", "  "]).map(pairs)).toEqual([[], [["  ", ""]]])
  expect(tokenizeLines(["a=1"], "properties")).toEqual(tokenizeProperties(["a=1"]))
  expect(tokenizeLine("# c", "properties")).toEqual([{ text: "# c", cls: COMMENT }])
})

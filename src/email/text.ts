import type { ChildNode, Document, Element, Text } from "domhandler"

const raw = (n: ChildNode): string => (n.type === "text" ? (n as Text).data : "children" in n ? (n.children as ChildNode[]).map(raw).join("") : "")
const said = (n: ChildNode | undefined): string => (n ? raw(n).replace(/\s+/g, " ").trim() : "")
const find = (n: ChildNode, part: string): ChildNode | undefined => {
  if (!("attribs" in n)) return undefined
  const el = n as Element
  if (el.attribs["data-part"] === part) return el
  for (const child of el.children) {
    const hit = find(child, part)
    if (hit) return hit
  }
  return undefined
}
const phrase = (el: Element): string => el.children.map((c) => ("attribs" in c && (c as Element).name === "a" ? `${said(c)} (${(c as Element).attribs.href})` : "attribs" in c && (c as Element).name === "br" ? "\n" : "children" in c ? phrase(c as Element) : raw(c))).join("")
const BLOCK = /^(p|div|dl|dt|dd|ul|ol|li|h[1-6]|table|tr|td|time|section|header)$/
/** What an element says, its separate pieces told apart: "Backup made: 26 January". */
function pieces(el: Element): string[] {
  const out: string[] = []
  let run = ""
  const flush = () => {
    if (run.trim()) out.push(run.replace(/\s+/g, " ").trim())
    run = ""
  }
  const parted = el.children.some((c) => "attribs" in c && BLOCK.test((c as Element).name)) || el.attribs["data-part"] === "header"
  for (const child of el.children) {
    if ("attribs" in child && (child as Element).attribs["aria-hidden"] === "true") continue
    if (parted && "attribs" in child) {
      flush()
      out.push(...pieces(child as Element))
    } else if ("attribs" in child && (child as Element).name !== "a") out.length || run ? (run += phrase(child as Element)) : (run = pieces(child as Element).join("\0"))
    else run += "attribs" in child ? `${said(child)} (${(child as Element).attribs.href})` : raw(child)
  }
  flush()
  return out.flatMap((p) => p.split("\0"))
}
/** Something to copy, marked `select-all`: it takes a line of its own. */
const copied = (n: ChildNode | undefined): boolean => !!n && "attribs" in n && (/(^|\s)select-all(\s|$)/.test((n as Element).attribs.class ?? "") || (n as Element).children.some(copied))
const joined = (el: Element) => pieces(el).reduce((text, piece) => (text ? `${text}${/[.!?:]$/.test(text) ? " " : ": "}${piece}` : piece), "")
const tidy = (s: string) => s.split("\n").map((l) => l.replace(/\s+/g, " ").trim()).join("\n")

/** The same letter in words, for the plain part of the message. */
export function textOf(doc: Document): string {
  const lines: [text: string, gap: number][] = []
  const put = (text: string, gap = 1) => void (text && lines.push([text, gap]))
  const go = (n: ChildNode): void => {
    if (n.type === "text") return put(said(n))
    if (!("attribs" in n)) return
    const el = n as Element
    const a = el.attribs
    if (/^(svg|style|script|template)$/.test(el.name) || a["aria-hidden"] === "true") return
    if (el.name === "img") return put(a.alt ?? "")
    if (a["data-lp-stat"] !== undefined) {
      const value = find(el, "value")
      return put(`${said(find(el, "label"))}:${copied(value) ? "\n" : " "}${said(value)}`)
    }
    if (a["data-lp-progress"] !== undefined) return put(joined(el))
    const term = el.children.find((c) => (c as Element).name === "dt")
    if (term) {
      const value = el.children.find((c) => (c as Element).name === "dd")
      return put(`${said(term)}:${copied(value) ? "\n" : " "}${said(value)}`)
    }
    if (el.name === "a") return put(`${said(el)}: ${a.href}`, 2)
    if (/^(h[1-6]|p)$/.test(el.name)) return put(tidy(phrase(el)), 2)
    if (el.name === "li") return put(`- ${joined(el)}`)
    for (const child of el.children) go(child)
  }
  doc.children.forEach(go)
  return `${lines.map(([text, gap], i) => (i ? "\n".repeat(Math.max(gap, lines[i - 1]![1])) : "") + text).join("")}\n`
}

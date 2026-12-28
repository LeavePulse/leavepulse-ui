import type { ChildNode, Element, Text } from "domhandler"
import { boxLook, escape, isBox, px, textLook, type Css, type Ground, type HeadStyles, type Look, type States } from "./emit"
import { linkOf, refuseControls } from "./safety"
import { tracksOf, widthsOf } from "./tracks"
import { hex, type Rgba } from "./value"

interface Room {
  ground: Ground
  wide: number
  phone: number
  height: number | null
  /** No shadows: a ring drawn to hide what is behind it has nothing behind it here. */
  flat?: boolean
}
type Item = { node: Text; s: null } | { node: Element; s: States }
interface Inside {
  html: string
  /** Set when the content is one run of words: whoever holds it writes the type. */
  look: Look | null
}
export interface LayoutTools {
  styles: HeadStyles
  states: (el: Element, parent: States | null, wide: number, phone: number) => States
  icon: (el: Element, s: States, ground: Ground) => string
  picture: (el: Element, s: States) => string
  lost: (what: string) => void
}

const TABLE = '<table role="presentation" cellpadding="0" cellspacing="0" border="0"'
const FULL = ' width="100%" style="width:100%;border-collapse:separate"'
const flexed = (s: States) => /flex/.test(s.light.display)
const gridded = (s: States) => /grid/.test(s.light.display)
const centered = (s: States) => (flexed(s) || gridded(s)) && /center/.test(s.light.justify || (gridded(s) ? s.light.raw["place-items"] ?? "" : ""))
const sides = (s: States["light"]) => s.padding[1]! + s.padding[3]! + (s.border[1]?.width ?? 0) + (s.border[3]?.width ?? 0)
const wordsIn = (n: ChildNode): string => (n.type === "text" ? (n as Text).data : "children" in n ? (n.children as ChildNode[]).map(wordsIn).join("") : "")

export function createLayout({ styles, states, icon, picture, lost }: LayoutTools) {
  const spacer = (h: number) => (h > 0 ? `<div style="height:${px(h)};line-height:${px(h)};font-size:1px;mso-line-height-rule:exactly">&nbsp;</div>` : "")
  const fill = (css: Css): string => (css["background-color"] ? ` bgcolor="${css["background-color"]}"` : "")

  function items(el: Element, s: States, room: Room): Item[] {
    const out: Item[] = []
    for (const node of el.children) {
      if (node.type === "text") {
        const text = node as Text
        if (text.data.trim() || (/\s/.test(text.data) && text.prev?.type === "tag" && text.next?.type === "tag" && !flexed(s) && !gridded(s))) out.push({ node: text, s: null })
        continue
      }
      if (node.type !== "tag") continue
      const child = node as Element
      const own = states(child, s, room.wide, room.phone)
      if (own.light.display === "none" || own.light.hidden) continue
      if (own.light.absolute) {
        if (isBox(own) && child.attribs["data-part"] !== "line") lost("something placed on top of its box")
        continue
      }
      if (own.light.display === "contents") {
        out.push(...items(child, own, room))
        continue
      }
      refuseControls(child)
      if (/^(svg|img|br|hr)$/.test(child.name) || isBox(own) || own.light.height || items(child, own, room).length) out.push({ node: child, s: own })
    }
    return out
  }
  const inline = (i: Item): boolean => {
    if (!i.s) return true
    if (/^(svg|hr)$/.test(i.node.name) || isBox(i.s)) return false
    return i.s.light.display === "inline" || i.node.name === "br" || (/^inline-(flex|block)$/.test(i.s.light.display) && !i.s.light.height)
  }

  function run(list: Item[], s: States, room: Room, base: Look): string {
    return list
      .map((i) => {
        if (!i.s) return escape(s.light.pre ? i.node.data : i.node.data.replace(/\s+/g, " "))
        if (i.node.name === "br") return "<br>"
        if (i.node.name === "img") return picture(i.node, i.s).replace("display:block", "display:inline-block;vertical-align:middle")
        if (i.node.name === "svg") return icon(i.node, i.s, room.ground).replace("display:block", "display:inline-block;vertical-align:middle")
        const look = textLook(i.s, room.ground)
        const body = run(items(i.node, i.s, room), i.s, room, look)
        const css = Object.fromEntries(Object.entries(look.css).filter(([k, v]) => v !== base.css[k]))
        if (i.node.name === "a") return `<a href="${escape(linkOf(i.node))}"${styles.attributes({ ...css, color: look.css.color, "text-decoration": i.s.light.underline ? "underline" : "none" }, { dark: look.dark })}>${body}</a>`
        if (i.s.light.underline) css["text-decoration"] = "underline"
        const same = !Object.keys(css).length && look.dark.color === base.dark.color
        const tag = /^(strong|em|b|i|code|sup|sub)$/.test(i.node.name) ? i.node.name : "span"
        return same && tag === "span" ? body : `<${tag}${styles.attributes(css, { dark: look.dark })}>${body}</${tag}>`
      })
      .join("")
  }

  function inside(el: Element, s: States, room: Room): Inside {
    const list = items(el, s, room)
    const only = list.length === 1 ? list[0]! : null
    if (only?.s && inline(only) && !/^(a|img|br)$/.test(only.node.name)) return inside(only.node, only.s, room)
    const row = (flexed(s) && !s.light.column) || (gridded(s) && tracksOf(s.light.grid, room.wide).length > 1)
    if (list.every(inline) && !(row && list.length > 1 && list.every((i) => i.s))) {
      const look = textLook(s, room.ground)
      return { html: run(list, s, room, look).trim(), look }
    }
    if (gridded(s) && list.some((i) => i.s && /subgrid/.test(i.s.light.grid))) return { html: pairs(list, s, room), look: null }
    if (row && list.length > 1) return { html: columns(list, s, room), look: null }
    return { html: stack(list, s, room), look: null }
  }

  function stack(list: Item[], s: States, room: Room): string {
    let after = 0
    let bunch: Item[] = []
    let html = ""
    const num = (m: number | "auto" | undefined) => (typeof m === "number" ? Math.max(0, m) : 0)
    const flush = () => {
      if (!bunch.length) return
      const look = textLook(s, room.ground)
      html += `<p${styles.attributes({ margin: after ? `${px(after)} 0 0` : "0", ...look.css, "text-align": /center/.test(s.light.textAlign) ? "center" : null }, look)}>${run(bunch, s, room, look).trim()}</p>`
      after = 0
      bunch = []
    }
    for (const item of list) {
      if (!flexed(s) && !gridded(s) && inline(item)) {
        bunch.push(item)
        continue
      }
      flush()
      const top = html ? s.light.rowGap + num(item.s?.light.margin[0]) + after : 0
      html += item.s ? block(item.node, item.s, s, room, top) : paragraph(item.node, s, room, top)
      after = num(item.s?.light.margin[2])
    }
    flush()
    return html
  }
  function paragraph(node: Text, s: States, room: Room, top: number): string {
    const look = textLook(s, room.ground)
    return `<p${styles.attributes({ margin: top ? `${px(top)} 0 0` : "0", ...look.css }, look)}>${escape(node.data.trim())}</p>`
  }

  function block(el: Element, s: States, parent: States | null, room: Room, top = 0): string {
    const c = s.light
    if (el.name === "svg") return spacer(top) + icon(el, s, room.ground)
    if (el.name === "img") return spacer(top) + picture(el, s)
    if (c.image) lost("a gradient or a background picture")
    const skin = boxLook(s, room.ground, room.flat)
    const limit = (x: States["light"], width: number) => Math.min(width, x.maxWidth ?? Infinity, x.width ?? Infinity)
    const deep: Room = { ground: skin.inner, wide: limit(c, room.wide) - sides(c), phone: limit(s.phone, room.phone) - sides(s.phone), height: c.height ?? room.height, flat: room.flat }
    const stretched = c.widthShare === "100%" || (!!parent && flexed(parent) && parent.light.column && !/start|center|end|baseline/.test(parent.light.align) && !c.width)
    if (el.name === "a" && c.background?.[3]) return spacer(top) + button(el, s, deep, skin, stretched)
    if (el.attribs["data-lp-timeline"] !== undefined) return spacer(top) + timeline(el, s, deep)
    if (el.name === "hr") return `${spacer(top)}${TABLE}${FULL}><tr><td${styles.attributes({ ...skin.css, "font-size": "1px", "line-height": "1px" }, skin)}>&nbsp;</td></tr></table>`
    const body = inside(el, s, deep)
    const align = /center/.test(c.textAlign) || centered(s) ? "center" : /right|end/.test(c.textAlign) ? "right" : null
    if (c.maxWidth && c.margin[1] === "auto") return spacer(top) + frame(skin, body, c.maxWidth)
    const tag = /^(h[1-6]|p)$/.test(el.name) ? el.name : "p"
    const text = (margin: string, look: Look) => `<${tag}${styles.attributes({ margin, ...look.css, "text-align": align }, look)}>${body.html}</${tag}>`
    if (!skin.any) return body.look ? text(top ? `${px(top)} 0 0` : "0", body.look) : spacer(top) + body.html
    const share = c.widthShare && c.widthShare !== "100%" ? c.widthShare : null
    const fixed = c.width ? Math.round(c.width) : null
    const hugging = /^inline/.test(c.display) && !fixed && !share && !stretched
    const size = share ? ` width="${share}" style="width:${share};border-collapse:separate"` : fixed ? ` width="${fixed}" style="width:${fixed}px;border-collapse:separate"` : hugging ? ' style="border-collapse:separate"' : FULL
    const tall = c.height ?? (c.fullHeight ? room.height : null)
    const empty = !body.html
    const heading = tag !== "p" && body.look
    const type: Css = empty ? { "font-size": "1px", "line-height": "1px" } : body.look && !heading ? body.look.css : {}
    const held = tall && (empty || flexed(s) || gridded(s))
    const css = { ...skin.css, ...type, ...(held ? { height: px(tall) } : {}) }
    const look = { dark: { ...skin.dark, ...(empty ? {} : body.look?.dark) }, phone: { ...skin.phone, ...(empty || heading ? {} : body.look?.phone) } }
    const attributes = `${held ? ` height="${Math.round(tall)}" valign="middle"` : ""}${align ? ` align="${align}"` : ""}${fill(skin.css)}`
    return `${spacer(top)}${TABLE}${size}><tr><td${attributes}${styles.attributes(css, look)}>${empty ? "&nbsp;" : heading ? text("0", body.look!) : body.html}</td></tr></table>`
  }

  /** The centred column. Apple Mail reads `max-width` on a div, Word only on a table, so it gets both. */
  function frame(skin: Look, body: Inside, max: number): string {
    const cell = `<td${fill(skin.css)}${styles.attributes({ ...skin.css, ...body.look?.css }, { dark: { ...skin.dark, ...body.look?.dark }, phone: { ...skin.phone, ...body.look?.phone } })}>${body.html}</td>`
    return `<!--[if mso]>${TABLE} width="${max}" align="center"><tr><td><![endif]--><div style="max-width:${max}px;margin:0 auto">${TABLE}${FULL}><tr>${cell}</tr></table></div><!--[if mso]></td></tr></table><![endif]-->`
  }

  function button(el: Element, s: States, deep: Room, skin: Look, stretched: boolean): string {
    const c = s.light
    const { padding: _, ...cell } = skin.css
    const line = Math.round(c.lineHeight)
    const height = Math.round(c.height ?? line + c.padding[0]! + c.padding[2]!)
    const body = inside(el, s, deep)
    const look = body.look ?? textLook(s, deep.ground)
    const css: Css = { display: "block", padding: `${px((height - line) / 2)} ${px(c.padding[1]!)}`, ...look.css, "text-align": "center", "text-decoration": "none" }
    return `${TABLE}${stretched ? FULL : ' style="border-collapse:separate"'}><tr><td align="center" height="${height}"${fill(cell)}${styles.attributes(cell, { dark: skin.dark })}><a href="${escape(linkOf(el))}"${styles.attributes(css, { dark: look.dark })}>${body.html}</a></td></tr></table>`
  }

  /** About how wide the longest unbreakable line inside is on a phone, with the padding around it. */
  function longest(el: Element, s: States, room: Room): number {
    const c = s.phone
    const lines = items(el, s, room).map((i) => (i.s ? longest(i.node, i.s, room) : c.nowrap ? i.node.data.trim().length * c.fontSize * 0.56 : 0))
    return Math.max(0, ...lines) + sides(c)
  }

  function columns(list: Item[], s: States, room: Room): string {
    const c = s.light
    const grid = gridded(s)
    const wide = grid ? tracksOf(c.grid, room.wide) : null
    const count = wide?.length ?? list.length
    const gap = Math.round(c.columnGap)
    const rowGap = Math.round(c.rowGap)
    const widths = wide ? widthsOf(wide, room.wide, gap) : null
    const single = (x: States["light"], width: number) => (grid ? tracksOf(x.grid, width).length === 1 : x.column)
    const share = (room.phone - gap * (count - 1)) / count
    // A figure that must stay on one line would push the letter wider than the phone.
    const cramped = grid && list.some((i) => i.s && longest(i.node, i.s, room) > share)
    const onPhone = count > 1 && (cramped || single(s.phone, room.phone))
    const onNarrow = !onPhone && count > 1 && single(s.narrow, room.phone - 70)
    const below = { display: "block", width: "100%", "box-sizing": "border-box" }
    const between = { ...below, padding: "0", height: px(rowGap || gap), "line-height": px(rowGap || gap) }
    const at = (css: Css) => ({ phone: onPhone ? css : {}, narrow: onNarrow ? css : {} })
    const gapCell = gap ? `<td${styles.attributes({ padding: `0 0 0 ${gap - 1}px`, "font-size": "1px", "line-height": "1px" }, at(between))}>&nbsp;</td>` : ""
    const valign = /center/.test(c.align) ? "middle" : /baseline/.test(c.align) ? "baseline" : "top"
    const spread = !grid && /between/.test(c.justify)
    const cell = (item: Item, i: number): string => {
      const own = widths?.[i] ?? item.s?.light.width ?? null
      const small = onPhone ? room.phone : grid ? share : (item.s?.phone.width ?? room.phone)
      const next: Room = { ground: room.ground, wide: own ?? room.wide, phone: small, height: room.height }
      const part = wide && "fr" in wide[i]! ? `${Math.floor((((own ?? 0) + (gap * (count - 1)) / count) / room.wide) * 100)}%` : item.s?.light.grow ? "100%" : own ? String(Math.round(own)) : null
      const place = `${part ? ` width="${part}"` : ""} valign="${valign}"${spread && i === count - 1 ? ' align="right"' : ""}`
      if (!item.s) return `<td${place}>${paragraph(item.node, s, next, 0)}</td>`
      const inner = grid ? states(item.node, s, next.wide, next.phone) : item.s
      const joined = grid && isBox(inner) && !inner.light.height && !/^(a|svg|img)$/.test(item.node.name)
      if (!joined) return `<td${place}${styles.attributes({}, at(below))}>${block(item.node, inner, s, next)}</td>`
      const skin = boxLook(inner, room.ground)
      const body = inside(item.node, inner, { ground: skin.inner, wide: next.wide - sides(inner.light), phone: small - sides(inner.phone), height: null })
      const move = at(below)
      return `<td${place}${fill(skin.css)}${styles.attributes({ ...skin.css, ...body.look?.css }, { dark: { ...skin.dark, ...body.look?.dark }, phone: { ...skin.phone, ...body.look?.phone, ...move.phone }, narrow: move.narrow })}>${body.html}</td>`
    }
    const lines: string[] = []
    for (let i = 0; i < list.length; i += count) {
      if (i && rowGap) lines.push(`<tr><td colspan="${count * 2 - 1}" height="${rowGap}" style="height:${rowGap}px;font-size:1px;line-height:${rowGap}px">&nbsp;</td></tr>`)
      lines.push(`<tr>${list.slice(i, i + count).map(cell).join(gapCell)}</tr>`)
    }
    const whole = grid || spread || list.some((i) => i.s?.light.grow)
    return `${TABLE}${whole ? FULL : ""}>${lines.join("")}</table>`
  }

  /** Rows that share their columns with each other: a list of labels and values. */
  function pairs(list: Item[], s: States, room: Room): string {
    const rows = list.flatMap((i) => (i.s ? [{ s: i.s, skin: boxLook(i.s, room.ground), cells: items(i.node, i.s, room) }] : []))
    const count = Math.max(...rows.map((r) => r.cells.length))
    const gap = Math.round(rows[0]!.s.light.columnGap)
    const tracks = tracksOf(s.light.grid, room.wide)
    const widths = tracks.slice(0, count - 1).map((t, i) => {
      if ("px" in t) return t.px
      if ("fr" in t) return (widthsOf(tracks, room.wide, gap)[i] ?? room.wide / count)
      const letters = Math.max(...rows.map((r) => (r.cells[i] ? wordsIn(r.cells[i].node).trim().length : 0)))
      return Math.min(letters * rows[0]!.s.light.fontSize * 0.58 + 4, t.cap ?? Infinity)
    })
    const taken = widths.reduce((a, b) => a + b, 0)
    const body = rows.map((row) => {
      const { padding: _, ...line } = row.skin.css
      const cells = row.cells.map((item, i) => {
        const own = item.s ?? row.s
        const width = widths[i] ?? room.wide - taken
        const share = Math.round((width / room.wide) * 1000) / 10
        // As wide as its words: the same px are a bigger share of a phone.
        const small = i < widths.length && !("fr" in (tracks[i] ?? {})) ? Math.min(50, Math.round((width / room.phone) * 1000) / 10) : share
        const next: Room = { ground: row.skin.inner, wide: width, phone: (room.phone * small) / 100, height: null }
        const held = item.s ? inside(item.node, item.s, next) : { html: escape(item.node.data.trim()), look: textLook(own, next.ground) }
        const padding = `${px(row.s.light.padding[0]!)} ${px(i === count - 1 ? row.s.light.padding[1]! : 0)} ${px(row.s.light.padding[2]!)} ${px(i ? gap : row.s.light.padding[3]!)}`
        return `<td${i < widths.length ? ` width="${Math.round(share)}%"` : ""} valign="top"${fill(line)}${styles.attributes({ ...line, width: i < widths.length ? `${share}%` : null, padding, ...held.look?.css }, { dark: { ...row.skin.dark, ...held.look?.dark }, phone: { ...held.look?.phone, ...(small === share ? {} : { width: `${small}%` }) } })}>${held.html}</td>`
      })
      return `<tr>${cells.join("")}</tr>`
    })
    return `${TABLE}${FULL}>${body.join("")}</table>`
  }

  /** A part below `el`, with the styles it gets on the way down. */
  function reach(el: Element, s: States, part: string, room: Room): { node: Element; s: States } | null {
    for (const node of el.children) {
      if (node.type !== "tag") continue
      const own = states(node as Element, s, room.wide, room.phone)
      if ((node as Element).attribs["data-part"] === part) return { node: node as Element, s: own }
      const deeper = reach(node as Element, own, part, room)
      if (deeper) return deeper
    }
    return null
  }
  /** Events down a line. The line is where two equal cells under each dot meet: as long as the event beside it, and in the dot's middle however a mail app stretches the columns. */
  function timeline(el: Element, s: States, room: Room): string {
    const events = items(el, s, room).flatMap((i) => (i.s ? [{ node: i.node, s: i.s }] : []))
    const rows = events.map((event) => {
      const row = event.node.attribs["data-part"] === "pending" ? items(event.node, event.s, room) : null
      const marker = row ? row[0] : reach(event.node, event.s, "marker", room)
      const content = row ? row[1] : reach(event.node, event.s, "content", room)
      if (!marker?.s || !content?.s) return ""
      const line = reach(event.node, event.s, "line", room)
      const dot = Math.round(marker.s.light.width ?? 24)
      const half = Math.round(dot / 2)
      const gap = 12
      const inner = { ...room, wide: room.wide - dot - gap, phone: room.phone - dot - gap }
      const tint = line && boxLook(line.s, room.ground).inner
      const small = { "font-size": "1px", "line-height": "1px", width: `${half}px` }
      const side = (edge: "left" | "right", height = "") => {
        const rule = (tone: Rgba) => ({ [`border-${edge}`]: `1px solid ${hex(tone)}` })
        return `<td width="${half}"${height}${styles.attributes({ ...small, ...(tint ? rule(tint.light) : {}) }, { dark: tint ? rule(tint.dark) : {} })}>&nbsp;</td>`
      }
      const below = event.s.light.padding[2]!
      return [
        `<tr><td colspan="2" width="${dot}" height="${dot}" align="center" valign="middle"${styles.attributes({ width: `${dot}px`, height: `${dot}px` })}>${block(marker.node as Element, marker.s, null, { ...room, flat: true })}</td>`,
        `<td rowspan="2" valign="top"${styles.attributes({ padding: `2px 0 ${px(below)} ${gap}px` })}>${block(content.node as Element, content.s, null, inner)}</td></tr>`,
        `<tr>${side("right")}${side("left", ` height="100%"`)}</tr>`,
      ].join("")
    })
    return `${TABLE}${FULL}>${rows.join("")}</table>`
  }

  return { inside, block }
}

import { iconLoaded } from "@iconify/vue"
import { Resvg } from "@resvg/resvg-js"
import type { Element } from "domhandler"
import { parseDocument } from "htmlparser2"
import { readFile } from "node:fs/promises"
import { extname } from "node:path"
import { createSSRApp, h, type Component } from "vue"
import { renderToString } from "vue/server-renderer"
import { lpConfig } from "../composables/useLpConfig"
import { registerIcons } from "../icons"
import { dark as darkPreset, light as lightPreset } from "../theme/presets"
import { themeEntries } from "../theme/useTheme"
import type { TokenSet } from "../theme/tokens"
import type { StyleSheet } from "./cascade"
import { escape, HeadStyles, type States } from "./emit"
import { createLayout } from "./layout"
import { drawIcon, imageOf, type EmailImage } from "./picture"
import { EmailError, leaks, probed, refuseUnfit, watchComponents, type EmailWarning } from "./safety"
import { compute, type ThemeVars } from "./style"
import { styleSheet } from "./stylesheet"
import { textOf } from "./text"
import type { EmailOptions, EmailResult } from "./types"
import { color, hex, type Rgba } from "./value"

const KB = 1024
const WIDE = 700
const PHONE = 390
const NARROW = 320
// Mail apps turn dates, addresses and numbers into links of their own. These two put the letter's look back on them.
// The letter's own links carry theirs in `style`, which outweighs the first rule, and the second names only Apple's.
const PLAIN = ["color", "font-size", "font-family", "font-weight", "line-height"]
/** Gmail puts the letter after a `<u>`; nothing else does. */
const PLAIN_GMAIL = `u+#letter a{${PLAIN.map((p) => `${p}:inherit`).join(";")};text-decoration:none}`
const PLAIN_APPLE = `a[x-apple-data-detectors]{${PLAIN.map((p) => `${p}:inherit!important`).join(";")};text-decoration:none!important}`
const printsRaw = new WeakMap<object, boolean>()

async function markup(component: Component, options: EmailOptions, props: Record<string, unknown>): Promise<string> {
  const draw = async () => {
    const unfit = new Set<string>()
    const icons = new Set<string>()
    const app = createSSRApp({ render: () => h(component, props) })
    app.use(lpConfig(options.config ?? {}))
    app.mixin(watchComponents(options.allow ?? [], unfit, icons))
    app.config.errorHandler = (error) => {
      throw error
    }
    options.setup?.(app)
    const html = await renderToString(app)
    refuseUnfit(unfit)
    return { html, missing: [...icons].filter((name) => name.startsWith("lucide:") && !iconLoaded(name)) }
  }
  const first = await draw()
  if (!first.missing.length) return first.html
  await registerIcons(first.missing)
  return (await draw()).html
}

/** Whether the component prints its data without escaping it. Asked once per component. */
async function isRaw(component: Component, options: EmailOptions): Promise<boolean> {
  const known = printsRaw.get(component)
  if (known !== undefined) return known
  let raw = false
  try {
    raw = leaks(await markup(component, options, probed(options.props ?? {}) as Record<string, unknown>))
  } catch {
    // The marked data did not suit the component; its real data is rendered and checked below.
  }
  printsRaw.set(component, raw)
  return raw
}

function vars(theme: TokenSet): ThemeVars {
  const entries = themeEntries(theme).map(([name, value]) => [name, String(value)] as const)
  return { key: entries.join(";"), values: Object.fromEntries(entries) }
}
const TYPES: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp" }

async function openFiles(files: EmailOptions["files"]): Promise<Map<string, { content: Uint8Array; type: string }>> {
  const open = new Map<string, { content: Uint8Array; type: string }>()
  for (const [name, value] of Object.entries(files ?? {})) {
    const type = TYPES[extname(name).toLowerCase()] ?? TYPES[typeof value === "string" ? extname(value).toLowerCase() : ""]
    if (!type) throw new EmailError(`"${name}" is not a picture every mail app shows. Use png, jpg, gif or webp.`)
    open.set(name, { content: typeof value === "string" ? await readFile(value) : value, type })
  }
  return open
}

export async function render(component: Component, options: EmailOptions): Promise<EmailResult> {
  const warnings = new Map<string, EmailWarning>()
  const warn = (code: EmailWarning["code"], message: string) => void warnings.set(message, { code, message })
  if (options.props && (await isRaw(component, options))) warn("raw-data", "The letter prints some of its data as raw HTML (v-html). Print it as text, or clean it before it gets here.")
  const html = await markup(component, options, options.props ?? {})
  const [sheet, files] = await Promise.all([styleSheet(html, options.css), openFiles(options.files)])
  const given = options.theme && "light" in options.theme ? options.theme : options.theme ? { light: options.theme } : { light: lightPreset, dark: darkPreset }
  const letter = compose(html, sheet, { day: vars(given.light), night: vars(given.dark ?? given.light) }, options, files, warn)
  let page = letter.html
  if (typeof options.images === "function") for (const image of letter.images) page = page.replaceAll(`cid:${image.cid}`, escape(await options.images(image)))
  const size = Buffer.byteLength(page)
  if (size > 102 * KB) throw new EmailError(`The letter is ${Math.round(size / KB)} KB. Gmail cuts a message after 102 KB, and what is below, the unsubscribe link too, is not shown.`)
  if (size > 60 * KB) warn("size", `The letter is ${Math.round(size / KB)} KB. Gmail cuts a message after 102 KB.`)
  return { html: page, text: letter.text, images: letter.images, size, warnings: [...warnings.values()] }
}

function compose(html: string, sheet: StyleSheet, theme: { day: ThemeVars; night: ThemeVars }, options: EmailOptions, files: Map<string, { content: Uint8Array; type: string }>, warn: (code: EmailWarning["code"], message: string) => void): { html: string; text: string; images: EmailImage[] } {
  const doc = parseDocument(`<div style="background-color:var(--color-surface);color:var(--color-ink);font-family:var(--font-sans)">${html}</div>`)
  const root = doc.children[0] as Element
  const images = new Map<string, EmailImage>()
  const add = (image: EmailImage) => {
    images.set(image.cid, image)
    return `cid:${image.cid}`
  }
  const styles = new HeadStyles()
  const known = new WeakMap<Element, { parent: States | null; wide: number; phone: number; s: States }>()
  const states = (el: Element, parent: States | null, wide: number, phone: number): States => {
    const last = known.get(el)
    if (last && last.parent === parent && last.wide === wide && last.phone === phone) return last.s
    const s = {
      light: compute(sheet, el, parent?.light ?? null, { scheme: "light", viewport: WIDE, container: wide }, theme.day),
      dark: compute(sheet, el, parent?.dark ?? null, { scheme: "dark", viewport: WIDE, container: wide }, theme.night),
      phone: compute(sheet, el, parent?.phone ?? null, { scheme: "light", viewport: PHONE, container: phone }, theme.day),
      narrow: compute(sheet, el, parent?.narrow ?? null, { scheme: "light", viewport: NARROW, container: phone - (PHONE - NARROW) }, theme.day),
    }
    known.set(el, { parent, wide, phone, s })
    return s
  }
  const picture = (el: Element, s: States): string => {
    const src = (el.attribs.src ?? "").trim()
    const width = Math.round(s.light.width ?? (parseFloat(el.attribs.width ?? "") || 0)) || null
    const height = Math.round(s.light.height ?? (parseFloat(el.attribs.height ?? "") || 0)) || null
    if (el.attribs.alt === undefined) warn("missing-alt", `The picture ${src.slice(0, 60)} has no alt. Say what it shows, or give an empty alt to a decoration.`)
    const data = /^data:(image\/(?:png|jpeg|gif|webp));base64,(.+)$/s.exec(src)
    const file = files.get(src)
    let address: string
    if (file) address = add(imageOf(file.content, file.type, width ?? 0, height ?? 0))
    else if (data) address = add(imageOf(Buffer.from(data[2]!, "base64"), data[1]!, width ?? 0, height ?? 0))
    else if (/^(https?:\/\/|cid:)\S+$/i.test(src)) address = src
    else throw new EmailError(`The picture "${src.slice(0, 80)}" is not a full address. Pass it in \`files\`, or use an https address.`)
    const radius = s.light.radius[0] ? `;border-radius:${Math.min(s.light.radius[0], (width ?? 999) / 2)}px` : ""
    return `<img src="${escape(address)}"${width ? ` width="${width}"` : ""}${height ? ` height="${height}"` : ""} alt="${escape(el.attribs.alt ?? "")}" style="display:block;border:0;max-width:100%${width ? "" : ";height:auto"}${radius}">`
  }
  const layout = createLayout({
    styles,
    states,
    picture,
    icon: (el, s, ground) => drawIcon(el, s, ground, Resvg, add, (text) => warn("low-contrast", text)),
    lost: (what) => warn("lost-style", `Mail apps do not show ${what}.`),
  })
  const top = states(root, null, WIDE, PHONE)
  const white: Rgba = [255, 255, 255, 1]
  const ground = { light: color(theme.day.values["--color-surface"]) ?? white, dark: color(theme.night.values["--color-surface"]) ?? white }
  const body = layout.inside(root, top, { ground, wide: WIDE, phone: PHONE, height: null })
  const paper = { "background-color": hex(ground.light) }
  const night = { dark: { "background-color": hex(ground.dark) } }
  const scheme = hex(ground.light) === hex(ground.dark) ? "light" : "light dark"
  const hidden = options.preview ? `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${escape(options.preview)}${"&#847;&zwnj;&nbsp;".repeat(40)}</div>` : ""
  const page = [
    `<!doctype html><html lang="${escape(options.lang ?? "en")}" dir="${options.dir ?? "ltr"}"><head><meta charset="utf-8">`,
    `<meta name="viewport" content="width=device-width"><meta name="color-scheme" content="${scheme}"><meta name="supported-color-schemes" content="${scheme}">`,
    `<title>${escape(options.subject ?? "")}</title>`,
    `<meta name="format-detection" content="telephone=no,date=no,address=no,email=no,url=no">`,
    `<style>:root{color-scheme:${scheme}}${PLAIN_GMAIL}${styles.toString()}</style>`,
    // Apart from the rest: Gmail knows no attribute selectors.
    `<style>${PLAIN_APPLE}${styles.outlook()}</style>`,
    `<!--[if mso]><style>td,p,a,h1,h2,h3{font-family:Arial,sans-serif!important}</style><![endif]--></head>`,
    `<body id="letter"${styles.attributes({ margin: "0", padding: "0", ...paper }, night)}>${hidden}`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%"><tr><td bgcolor="${paper["background-color"]}"${styles.attributes(paper, night)}>${body.html}</td></tr></table></body></html>`,
  ].join("")
  return { html: page, text: textOf(doc), images: [...images.values()] }
}

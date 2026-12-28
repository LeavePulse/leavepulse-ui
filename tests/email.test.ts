import { afterAll, beforeAll, expect, test } from "bun:test"
import { h, type Component } from "vue"
import { createServer, type ViteDevServer } from "vite"
import type * as Email from "../src/email"
import type * as Kit from "../src"

let server: ViteDevServer
let kit: typeof Kit
let renderEmail: typeof Email.renderEmail
beforeAll(async () => {
  server = await createServer({ server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom", logLevel: "error", optimizeDeps: { noDiscovery: true } })
  kit = (await server.ssrLoadModule("/src/index.ts")) as typeof Kit
  renderEmail = ((await server.ssrLoadModule("/src/email/index.ts")) as typeof Email).renderEmail
}, 60_000)
afterAll(() => server?.close())

const letter = (body: () => unknown): Component => ({ render: () => h("main", { class: "bg-surface p-4 text-sm text-ink" }, body() as never) })
const card = (): Component => letter(() => [
  h("div", { class: "mx-auto flex max-w-[560px] flex-col gap-4" }, [
    h(kit.LpCard, null, () => [
      h("h1", { class: "text-xl font-semibold" }, "The server works"),
      h("p", ["Read ", h("a", { href: "https://example.com/help", class: "text-brand underline" }, "the guide"), " first."]),
      h(kit.LpStatGroup, { surface: "none", columns: 2 }, () => [h(kit.LpStat, { label: "Due", value: "8.80" }), h(kit.LpStat, { label: "Works until", value: "2 February" })]),
      h(kit.LpDataList, { divided: true, items: [{ label: "Address", value: "203.0.113.10" }, { label: "Memory", value: "4 GB" }] }),
      h(kit.LpIcon, { name: "lucide:check", size: 20 }),
      h(kit.LpButton, { href: "https://example.com/open", variant: "solid" }, () => "Open"),
    ]),
  ]),
])
const bodyOf = (html: string) => html.slice(html.indexOf("<body"))

test("a letter is tables and inline styles, nothing a mail app drops", async () => {
  const { html, text, images, warnings, size } = await renderEmail(card(), { subject: "Ready", preview: "It works", lang: "en-GB" })
  const body = bodyOf(html)
  expect(body.replace(/box-shadow:[^;"]*/g, "")).not.toMatch(/var\(|display:\s*(flex|grid)|rgba?\(|color-mix|<svg|<script|data-part|<button/)
  expect(body.match(/<table/g)!.length).toBe(body.match(/role="presentation"/g)!.length)
  expect(html).toContain('<html lang="en-GB" dir="ltr">')
  expect(html).toContain("<title>Ready</title>")
  expect(body.match(/<h1/g)).toHaveLength(1)
  expect(html).toContain("prefers-color-scheme:dark")
  expect(images.length).toBeGreaterThan(0)
  for (const image of images) expect(html).toContain(`cid:${image.cid}`)
  expect(size).toBe(Buffer.byteLength(html))
  expect(text).toContain("Due: 8.80\nWorks until: 2 February")
  expect(text).toContain("Read the guide (https://example.com/help) first.")
  expect(text).toContain("Open: https://example.com/open")
  expect(warnings).toEqual([])
}, 30_000)

test("the reader's own theme and look reach the letter", async () => {
  const theme = { light: kit.withBrand("light", "#7c3aed"), dark: kit.withBrand("dark", "#a78bfa") }
  const { html } = await renderEmail(letter(() => h("p", { class: "bg-brand" }, "Hi")), { theme })
  expect(bodyOf(html)).toContain("#7c3aed")
  expect(html).toMatch(/prefers-color-scheme:dark\)\{[^@]*#a78bfa/)
  const single = await renderEmail(letter(() => h("p", "Hi")), { theme: theme.light })
  expect(single.html).toContain('content="light"')
})

test("data is printed as text; raw HTML from data is warned about", async () => {
  const name = `<img src=x onerror=alert(1)> "A" & B`
  const safe: Component = { props: ["name"], render(this: { name: string }) { return h("p", this.name) } }
  const { html, warnings } = await renderEmail(safe, { props: { name }, subject: name, preview: name })
  expect(html).not.toContain("<img src=x")
  expect(html).toContain("&lt;img src=x onerror=alert(1)&gt; &quot;A&quot; &amp; B")
  expect(warnings).toEqual([])
  const raw: Component = { props: ["name"], render(this: { name: string }) { return h("p", { innerHTML: this.name }) } }
  expect((await renderEmail(raw, { props: { name: "A server" } })).warnings.map((w) => w.code)).toEqual(["raw-data"])
})

test("a link is http, https or mailto, anything else stops the letter", async () => {
  const link = (href: string) => renderEmail(letter(() => h("a", { href }, "Go")))
  for (const href of ["https://example.com/a?b=1&c=2", "http://example.com", "mailto:help@example.com"]) expect((await link(href)).html).toContain(href.replace("&", "&amp;"))
  for (const href of ["javascript:alert(1)", " JavaScript:alert(1)", "data:text/html,x", "/panel", "//example.com", "file:///etc/hosts", ""]) await expect(link(href)).rejects.toThrow(/http, https or mailto/)
})

test("a picture comes from the caller or an address, never from a path in the markup", async () => {
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64")
  const picture = (src: string, files?: Record<string, Uint8Array | string>) => renderEmail(letter(() => h("img", { src, alt: "", width: 10, height: 10 })), { files })
  await expect(picture("/etc/hostname")).rejects.toThrow(/not a full address/)
  await expect(picture("file:///etc/hostname")).rejects.toThrow(/not a full address/)
  await expect(picture("mark.svg", { "mark.svg": "x" })).rejects.toThrow(/png, jpg, gif or webp/)
  const { images } = await picture("mark.png", { "mark.png": png })
  expect(Buffer.from(images[0]!.content).equals(png)).toBe(true)
  const asked = globalThis.fetch
  let calls = 0
  globalThis.fetch = (() => { calls++ }) as never
  try {
    expect((await picture("https://example.com/a.png")).images).toEqual([])
    const icon = letter(() => h("svg", { viewBox: "0 0 9 9", width: 9, height: 9, "aria-label": "Logo" }, [h("image", { href: "file:///etc/hostname" }), h("path", { d: "M0 0h9v9z", fill: "url(https://example.com/x)" })]))
    expect((await renderEmail(icon)).html).toContain('alt="Logo"')
  } finally {
    globalThis.fetch = asked
  }
  expect(calls).toBe(0)
})

test("a timeline keeps its line, and progress its bar and words", async () => {
  const items = [{ id: 1, title: "Paid time ends", description: "26 January" }, { id: 2, title: "The server stops", description: "2 February" }]
  const { html, text, warnings } = await renderEmail(letter(() => [h(kit.LpTimeline, { items }), h(kit.LpProgress, { value: 60, title: "Storage", caption: "60 of 100 GB", animateOnMount: false })]))
  expect(html.match(/border-left:1px solid/g)!.length).toBeGreaterThanOrEqual(1)
  expect(html).toContain('width="60%"')
  expect(text).toContain("- Paid time ends: 26 January\n- The server stops: 2 February")
  expect(text).toContain("Storage: 60 of 100 GB")
  expect(warnings).toEqual([])
})

test("an icon keeps every shape", async () => {
  const draw = async (inner: () => unknown) => (await renderEmail(letter(() => h("svg", { viewBox: "0 0 24 24", width: 24, height: 24 }, inner() as never)))).images[0]!.content.length
  expect(await draw(() => [h("rect", { width: 20, height: 14, x: 2, y: 5 })])).toBeGreaterThan(await draw(() => []))
})

test("a figure too long for half a phone gets the whole width there", async () => {
  const stats = async (value: string) => (await renderEmail(letter(() => h(kit.LpStatGroup, { surface: "none", columns: 2 }, () => [h(kit.LpStat, { label: "Address", value }), h(kit.LpStat, { label: "Due", value: "5" })])))).html
  expect(await stats("203.0.113.10:25565 and more")).toMatch(/max-width:480px\)\{[^@]*display:block!important/)
  expect(await stats("5")).not.toMatch(/max-width:480px\)\{[^@]*display:block!important/)
})

test("a decorative icon has an empty alt and leaves nothing without pictures", async () => {
  const { html } = await renderEmail(letter(() => h(kit.LpIcon, { name: "lucide:check", size: 20 })))
  expect(html).toContain('alt=""')
  expect(html).not.toMatch(/<img[^>]*alt=""[^>]* height=/)
})

test("what cannot live in a message is refused by name", async () => {
  await expect(renderEmail(letter(() => h(kit.LpInput, { modelValue: "" })))).rejects.toThrow(/LpInput cannot be part of an email/)
  await expect(renderEmail(letter(() => h(kit.LpSwitch, { modelValue: true, label: "On" })))).rejects.toThrow(/LpSwitch/)
  await expect(renderEmail(letter(() => h(kit.LpButton, null, () => "Save")))).rejects.toThrow(/<button>/)
  await expect(renderEmail(letter(() => h("form")))).rejects.toThrow(/<form>/)
})

test("a letter Gmail would cut is not made", async () => {
  await expect(renderEmail(letter(() => Array.from({ length: 900 }, (_, i) => h("p", { class: "text-muted" }, `Line ${i}`))))).rejects.toThrow(/102 KB/)
}, 30_000)

test("the next letter of the same kind takes a few milliseconds", async () => {
  const kind: Component = { props: ["name"], render(this: { name: string }) { return h("main", { class: "p-4" }, h(kit.LpCard, null, () => h("h1", { class: "text-xl" }, this.name))) } }
  await renderEmail(kind, { props: { name: "0" } })
  const times: number[] = []
  for (let i = 0; i < 100; i++) {
    const start = performance.now()
    const { html } = await renderEmail(kind, { props: { name: `Server ${i}` } })
    times.push(performance.now() - start)
    expect(html).toContain(`Server ${i}`)
  }
  expect(times.sort((a, b) => a - b)[50]!).toBeLessThan(40)
}, 30_000)

test("automatic links keep the letter's look and its own links keep theirs", async () => {
  const mine = { render: () => h("main", { class: "bg-surface p-4" }, [h("p", ["Paid until 26 January ", h("a", { href: "https://example.com/pay", class: "text-brand underline" }, "Pay")])]) }
  const { html } = await renderEmail(mine)
  const [first, second] = [...html.matchAll(/<style>(.*?)<\/style>/gs)].map((m) => m[1]!)
  expect(html).toContain('<meta name="format-detection" content="telephone=no,date=no,address=no,email=no,url=no">')
  expect(html).toContain('<body id="letter"')
  expect(first).toContain("u+#letter a{color:inherit")
  expect(first!.split("}")[0 + 1]).not.toContain("!important")
  // Gmail reads the first sheet, so nothing it cannot parse is there.
  expect(first).not.toContain("[")
  expect(second).toContain("a[x-apple-data-detectors]{color:inherit!important")
  expect(html).toMatch(/<a href="https:\/\/example\.com\/pay"[^>]*style="[^"]*color:#[0-9a-f]{6};text-decoration:underline"/)
})

test("something to copy is bare words and has its own line in the plain text", async () => {
  const mine = { render: () => h("main", { class: "bg-surface p-4" }, [h(kit.LpStat, { label: "Address", value: "203.0.113.10:25565", ui: { value: "select-all" } })]) }
  const { html, text } = await renderEmail(mine)
  expect(html).toMatch(/user-select:all[^>]*>203\.0\.113\.10:25565</)
  expect(text).toContain("Address:\n203.0.113.10:25565\n")
})

test("a timeline's line is where two equal halves meet", async () => {
  const { html } = await renderEmail({ render: () => h(kit.LpTimeline, { items: [{ id: 1, title: "One", description: "First" }, { id: 2, title: "Two" }] }) })
  expect(html).toMatch(/<tr><td width="12"[^>]*border-right:1px solid (#\w+)"[^>]*>&nbsp;<\/td><td width="12" height="100%"[^>]*border-left:1px solid \1"/)
})

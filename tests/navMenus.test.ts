import { describe, expect, test } from "bun:test"
import {
  extrasFor,
  linkOf,
  MENU_LABELS,
  menuItemBuilders,
  savesInPlace,
  textOfParts,
  type MenuItemContext,
} from "../src/components/menuItems"
import { menuOpener } from "../src/composables/menuHost"
import { de, es, pl, ru } from "../src/locales"
import { uk } from "../src/locales/uk"

function context(copyBlob?: (blob: Blob) => Promise<boolean>) {
  const log: string[] = []
  const ctx: MenuItemContext = {
    labels: () => MENU_LABELS,
    copy: (text) => log.push(`copy:${text}`),
    copyBlob,
    readText: async () => null,
    openLink: (href, newTab) => log.push(`${newTab ? "tab" : "open"}:${href}`),
    download: (url, name) => log.push(`download:${url}:${name ?? ""}`),
  }
  return { ctx, log, items: menuItemBuilders(ctx) }
}

/* Just enough of an element for the builders: closest(), a click, attributes. */
function fakeEl(tag: string, attrs: Record<string, string> = {}, extra: Record<string, unknown> = {}) {
  const clicks: string[] = []
  const el = {
    tagName: tag.toUpperCase(),
    ...extra,
    getAttribute: (name: string) => attrs[name] ?? null,
    click: () => clicks.push(tag),
    closest(selector: string) {
      if (selector === "a[href]") return tag === "a" && attrs.href ? el : null
      if (selector === "button") return tag === "button" ? el : null
      return null
    },
  }
  return { el: el as unknown as Element, clicks }
}

describe("link items", () => {
  test("linkOf finds the link and its resolved address", () => {
    const { el } = fakeEl("a", { href: "/docs" }, { href: "https://app.test/docs" })
    expect(linkOf(el)?.href).toBe("https://app.test/docs")
    expect(linkOf(fakeEl("span").el)).toBeNull()
    expect(linkOf(null)).toBeNull()
  })

  test("linkItems: Open goes through `open` when given (the router's way), the rest through the context", () => {
    const { items, log } = context()
    let opened = 0
    const [open, newTab, copy] = items.linkItems("https://app.test/a", () => opened++)
    open!.onSelect?.()
    newTab!.onSelect?.()
    copy!.onSelect?.()
    expect(opened).toBe(1)
    expect(log).toEqual(["tab:https://app.test/a", "copy:https://app.test/a"])
    expect([open!.label, newTab!.label, copy!.label]).toEqual(["Open", "Open in new tab", "Copy link"])
  })

  test("anchorItems: Open clicks the link itself; nothing for an element that is no link", () => {
    const { items, log } = context()
    const { el, clicks } = fakeEl("a", { href: "/x" }, { href: "https://app.test/x" })
    const menu = items.anchorItems(el)
    expect(menu).toHaveLength(3)
    menu[0]!.onSelect?.()
    menu[2]!.onSelect?.()
    expect(clicks).toEqual(["a"])
    expect(log).toEqual(["copy:https://app.test/x"])
    expect(items.anchorItems(fakeEl("div").el)).toEqual([])
  })

  test("entryItems: link items for a link, Open for a live button, nothing for a disabled one", () => {
    const { items } = context()
    expect(items.entryItems(fakeEl("a", { href: "/p" }, { href: "https://app.test/p" }).el)).toHaveLength(3)
    const live = fakeEl("button", {}, { disabled: false })
    const menu = items.entryItems(live.el)
    expect(menu.map((item) => item.label)).toEqual(["Open"])
    menu[0]!.onSelect?.()
    expect(live.clicks).toEqual(["button"])
    expect(items.entryItems(fakeEl("button", {}, { disabled: true }).el)).toEqual([])
    expect(items.entryItems(fakeEl("button", { "aria-disabled": "true" }, { disabled: false }).el)).toEqual([])
  })
})

describe("copyImageItem", () => {
  test("disabled where the clipboard takes no pictures", () => {
    const { items } = context()
    expect(items.copyImageItem(async () => new Blob()).disabled).toBe(true)
  })

  test("writes the picture fetched on pick and reports the outcome", async () => {
    const written: Blob[] = []
    const { items } = context(async (blob) => (written.push(blob), true))
    const outcomes: boolean[] = []
    const blob = new Blob(["png"], { type: "image/png" })
    items.copyImageItem(async () => blob, (ok) => outcomes.push(ok)).onSelect?.()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(written).toEqual([blob])
    expect(outcomes).toEqual([true])
  })

  test("a picture that cannot be had reports a failure", async () => {
    const { items } = context(async () => true)
    const outcomes: boolean[] = []
    items.copyImageItem(() => Promise.reject(new Error("tainted")), (ok) => outcomes.push(ok)).onSelect?.()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(outcomes).toEqual([false])
  })
})

describe("helpers", () => {
  test("extrasFor: a list as is, a function of the hit, nothing as []", () => {
    const item = { label: "Pin", onSelect: () => {} }
    expect(extrasFor([item], 3)).toEqual([item])
    expect(extrasFor((n: number) => (n > 1 ? [item] : null), 2)).toEqual([item])
    expect(extrasFor((n: number) => (n > 1 ? [item] : null), 1)).toEqual([])
    expect(extrasFor(undefined, 1)).toEqual([])
  })

  test("savesInPlace: same origin, blob and data URLs save; another origin does not", () => {
    const base = "https://app.test/page"
    expect(savesInPlace("/files/a.png", base)).toBe(true)
    expect(savesInPlace("blob:https://app.test/123", base)).toBe(true)
    expect(savesInPlace("data:text/plain,hi", base)).toBe(true)
    expect(savesInPlace("https://cdn.test/a.png", base)).toBe(false)
  })

  test("textOfParts joins the parts' text, one per line, skipping empty ones", () => {
    const parts = [{ innerText: " Saved " }, { innerText: "" }, { innerText: "All good" }]
    let asked = ""
    const root = { querySelectorAll: (selector: string) => ((asked = selector), parts) } as unknown as Element
    expect(textOfParts(root, ["title", "body"])).toBe("Saved\nAll good")
    expect(asked).toBe("[data-part='title'], [data-part='body']")
    expect(textOfParts(null, ["title"])).toBe("")
  })
})

describe("menuOpener", () => {
  function event(extra: Partial<MouseEvent> = {}) {
    const calls: string[] = []
    const e = {
      target: {},
      defaultPrevented: false,
      isTrusted: false,
      shiftKey: false,
      clientX: 10,
      clientY: 20,
      preventDefault: () => calls.push("prevent"),
      stopPropagation: () => calls.push("stop"),
      ...extra,
    }
    return { e: e as unknown as MouseEvent, calls }
  }

  test("the first right-click asks for the lazy menu and keeps the browser's away", () => {
    const opener = menuOpener()
    const { e, calls } = event()
    opener.onContextMenu(e)
    expect(opener.wanted.value).toBe(true)
    expect(calls).toEqual(["prevent", "stop"])
  })

  test("disabled, it leaves the event to the browser", () => {
    const opener = menuOpener({ enabled: () => false })
    const { e, calls } = event()
    opener.onContextMenu(e)
    expect(opener.wanted.value).toBe(false)
    expect(calls).toEqual([])
  })

  test("a menu whose chunk never arrived gives this click to the browser and is fetched again", async () => {
    const opener = menuOpener()
    const realNow = Date.now
    try {
      let now = 1_000
      Date.now = () => now
      opener.onContextMenu(event().e)
      // Still loading: the next click waits for it, the browser's menu stays away.
      now += 500
      const waiting = event()
      opener.onContextMenu(waiting.e)
      expect(waiting.calls).toEqual(["prevent", "stop"])
      // Long gone: this click is the browser's, and the part is mounted afresh.
      now += 5_000
      const lost = event()
      opener.onContextMenu(lost.e)
      expect(lost.calls).toEqual([])
      expect(opener.wanted.value).toBe(false)
      await Promise.resolve()
      await new Promise((r) => setTimeout(r, 0))
      expect(opener.wanted.value).toBe(true)
      // Still not there a moment later: the browser's menu again, not a swallowed click.
      now += 100
      const stillLost = event()
      opener.onContextMenu(stillLost.e)
      expect(stillLost.calls).toEqual([])
      await new Promise((r) => setTimeout(r, 0))
      // Arrived this time: the next right-click opens it.
      const opened: string[] = []
      const anchor = { isConnected: true, ownerDocument: { defaultView: { MouseEvent: class { constructor(public type: string) {} } } }, dispatchEvent: (ev: { type: string }) => opened.push(ev.type) }
      opener.onReady(anchor as unknown as Element)
      const next = event()
      opener.onContextMenu(next.e)
      expect(next.calls).toEqual(["prevent", "stop"])
    } finally {
      Date.now = realNow
    }
  })

  test("an event another menu already took is left alone", () => {
    const opener = menuOpener()
    const { e, calls } = event({ defaultPrevented: true })
    opener.onContextMenu(e)
    expect(opener.wanted.value).toBe(false)
    expect(calls).toEqual([])
  })
})

describe("locale packs", () => {
  test("every pack words every menu label", () => {
    for (const pack of [uk, ru, pl, de, es]) {
      const menu = (pack as unknown as { menu: Record<string, string> }).menu
      for (const key of Object.keys(MENU_LABELS)) expect(menu[key], key).toBeTruthy()
    }
  })

  test("placeholders survive translation", () => {
    for (const pack of [uk, ru, pl, de, es]) {
      const menu = (pack as unknown as { menu: Record<string, string> }).menu
      expect(menu.perPage).toContain("{n}")
    }
  })
})

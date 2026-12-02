import type { ComputedRef } from "vue"
import { isAppleKeyboard } from "../composables/useHotkeys"
import { useLabels } from "../composables/useLpConfig"
import { readClipboardText, useClipboard } from "../composables/useClipboard"
import { useToast } from "../composables/useToast"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"

/*
 * The items every right-click menu keeps reaching for — Copy, Paste, Clear,
 * Reset, Select all, a link's Open / Open in new tab / Copy link, Download —
 * built once, so they read, look and translate the same in every component.
 *
 *   const items = useMenuItems()
 *   const menu = computed(() => joinMenus(
 *     [items.copyItem(() => value.value), items.clearItem(clear, !value.value)],
 *     props.menuItems,                        // the app's extras, below a separator
 *   ))
 *
 * The builders are plain functions over a context (labels, the clipboard, how
 * to open a link), so `menuItemBuilders` runs without a component or a DOM;
 * `useMenuItems` hands them the kit's own context inside a component.
 */

/**
 * Wording of the kit's shared menu items, scope "menu": the generic ones and
 * those the text fields add (show/hide, attach, min/max, …), so an app that
 * translates the scope once has every field's right-click menu in its language.
 */
export const MENU_LABELS = {
  copy: "Copy",
  cut: "Cut",
  paste: "Paste",
  selectAll: "Select all",
  clear: "Clear",
  reset: "Reset to default",
  undo: "Undo",
  redo: "Redo",
  open: "Open",
  openNewTab: "Open in new tab",
  copyLink: "Copy link",
  download: "Download",
  /** Said when the browser refuses to let the page read the clipboard. */
  pasteKeys: "Press {keys} to paste: the browser keeps the clipboard closed to this page",
  show: "Show",
  hide: "Hide",
  attachFile: "Attach file…",
  acceptSuggestion: "Accept suggestion",
  edit: "Edit",
  remove: "Remove",
  copyAll: "Copy all",
  clearAll: "Clear all",
  setMin: "Set to minimum ({value})",
  setMax: "Set to maximum ({value})",
  pasteCode: "Paste code",
  copyE164: "Copy in international format",
  copyShown: "Copy as shown",
  copyOneLine: "Copy as one line",
  copyDraft: "Copy draft",
  // Navigation, media and surfaces: links, pagers, tabs, toasts, windows.
  copyPath: "Copy path",
  copyName: "Copy name",
  copyText: "Copy text",
  copyMessage: "Copy message",
  copyImage: "Copy image",
  copySectionLink: "Copy link to section",
  openOriginal: "Open original",
  scrollTo: "Scroll to",
  firstPage: "First page",
  lastPage: "Last page",
  goToPage: "Go to page…",
  pageNumber: "Page",
  go: "Go",
  pageSize: "Page size",
  perPage: "{n} per page",
  goToStep: "Go to step",
  startOver: "Start over",
  close: "Close",
  closeOthers: "Close others",
  closeRight: "Close to the right",
  play: "Play",
  pause: "Pause",
  dismiss: "Dismiss",
  dismissAll: "Dismiss all",
  keepOpen: "Keep open",
  maximize: "Maximize",
  restore: "Restore",
  resetPlacement: "Reset size and position",
  expand: "Expand",
  collapse: "Collapse",
}

export type MenuLabels = typeof MENU_LABELS

/** What the builders need from the page: labels, and how to copy, read, open and download. */
export interface MenuItemContext {
  labels: () => MenuLabels
  copy: (text: string) => unknown
  /** Writes a picture (a PNG blob) to the clipboard; left out where the clipboard takes none. */
  copyBlob?: (blob: Blob) => Promise<boolean>
  /** The clipboard's text, or null when it cannot be read. */
  readText: () => Promise<string | null>
  /** Called when the clipboard could not be read. */
  pasteRefused?: () => void
  openLink: (href: string, newTab: boolean) => void
  download: (url: string, name?: string) => void
}

type Text = string | (() => string)
const textOf = (text: Text) => (typeof text === "function" ? text() : text)

/**
 * The app's extra items for a component whose menu is per item (a crumb, a
 * tab, a toast): the same list for every one, or a function of the one hit.
 */
export type MenuExtras<T> = readonly ContextMenuItemDef[] | ((hit: T) => readonly ContextMenuItemDef[] | null | undefined)

/** `MenuExtras` for the item hit. */
export function extrasFor<T>(extras: MenuExtras<T> | null | undefined, hit: T): readonly ContextMenuItemDef[] {
  if (!extras) return []
  return (typeof extras === "function" ? extras(hit) : extras) ?? []
}

/** The text of a component's parts as they stand (`[data-part]`, in document order), one per line: what a Copy message copies. */
export function textOfParts(root: Element | null | undefined, parts: readonly string[]): string {
  if (!root) return ""
  const selector = parts.map((part) => `[data-part='${part}']`).join(", ")
  return [...root.querySelectorAll<HTMLElement>(selector)]
    .map((el) => (el.innerText ?? el.textContent ?? "").trim())
    .filter(Boolean)
    .join("\n")
}

/** The link element at or around `el` and where it leads (resolved, as the browser follows it), or null. */
export function linkOf(el: Element | null | undefined): { href: string; el: HTMLElement } | null {
  const a = el?.closest?.("a[href]") as HTMLAnchorElement | null | undefined
  return a?.href ? { href: a.href, el: a } : null
}

/** The builders over a context; `useMenuItems` is this with the kit's own. */
export function menuItemBuilders(ctx: MenuItemContext) {
  const l = () => ctx.labels()
  /** Copies now, if there is anything to copy. */
  function copyText(text: Text): void {
    const value = textOf(text)
    if (value) void ctx.copy(value)
  }
  /** Reads the clipboard (inside the click: browsers allow it only then) and hands its text on. */
  function pasteText(onText: (text: string) => void): void {
    void ctx.readText().then((text) => {
      if (text == null) ctx.pasteRefused?.()
      else if (text) onText(text)
    })
  }
  /**
   * Open, Open in new tab, Copy link. `open` replaces how Open follows it:
   * clicking the link element itself, so the app's router takes it.
   */
  function linkItems(href: string, open?: () => void): ContextMenuItemDef[] {
    return [
      { label: l().open, icon: "lucide:arrow-right", onSelect: open ?? (() => ctx.openLink(href, false)) },
      { label: l().openNewTab, icon: "lucide:external-link", onSelect: () => ctx.openLink(href, true) },
      { label: l().copyLink, icon: "lucide:link", onSelect: () => void ctx.copy(href) },
    ]
  }
  /** linkItems for the link element at or around `el`, Open clicking it (so a router link routes); [] for anything else. */
  function anchorItems(el: Element | null | undefined): ContextMenuItemDef[] {
    const link = linkOf(el)
    return link ? linkItems(link.href, () => link.el.click()) : []
  }
  return {
    copyText,
    pasteText,
    /** Copies `text` (read when picked, so a getter copies the latest), with the kit's "Copied" toast. Disabled while it is empty. */
    copyItem(text: Text, label?: string): ContextMenuItemDef {
      const now = typeof text === "function" ? undefined : text
      return {
        label: label ?? l().copy,
        icon: "lucide:copy",
        disabled: now === "",
        onSelect: () => copyText(text),
      }
    },
    /** Reads the clipboard inside the click and hands its text on; where the browser refuses, says which keys paste instead. */
    pasteItem(onText: (text: string) => void, label?: string, disabled?: boolean): ContextMenuItemDef {
      return {
        label: label ?? l().paste,
        icon: "lucide:clipboard",
        shortcut: "Ctrl+V",
        disabled,
        onSelect: () => pasteText(onText),
      }
    },
    clearItem(fn: () => void, disabled?: boolean, label?: string): ContextMenuItemDef {
      return { label: label ?? l().clear, icon: "lucide:eraser", disabled, onSelect: fn }
    },
    resetItem(fn: () => void, disabled?: boolean, label?: string): ContextMenuItemDef {
      return { label: label ?? l().reset, icon: "lucide:history", disabled, onSelect: fn }
    },
    selectAllItem(fn: () => void, disabled?: boolean): ContextMenuItemDef {
      return { label: l().selectAll, icon: "lucide:check-check", shortcut: "Ctrl+A", disabled, onSelect: fn }
    },
    linkItems,
    anchorItems,
    /**
     * For a nav entry that is a link or a button: anchorItems for a link, Open
     * (a click on it) for a button that is not disabled, else nothing.
     */
    entryItems(el: Element | null | undefined): ContextMenuItemDef[] {
      if (linkOf(el)) return anchorItems(el)
      const button = el?.closest?.("button") as HTMLButtonElement | null | undefined
      if (!button || button.disabled || button.getAttribute("aria-disabled") === "true") return []
      return [{ label: l().open, icon: "lucide:arrow-right", onSelect: () => button.click() }]
    },
    /** Copies a picture, fetched when picked (inside the click); disabled where the clipboard takes no pictures. */
    copyImageItem(image: () => Promise<Blob>, done?: (ok: boolean) => void): ContextMenuItemDef {
      const write = ctx.copyBlob
      return {
        label: l().copyImage,
        icon: "lucide:image",
        disabled: !write,
        onSelect: () => {
          if (!write) return
          void image()
            .then(write, () => false)
            .then((ok) => done?.(ok))
        },
      }
    },
    downloadItem(url: string, name?: string): ContextMenuItemDef {
      return { label: l().download, icon: "lucide:download", onSelect: () => ctx.download(url, name) }
    },
  }
}

export type MenuItemBuilders = ReturnType<typeof menuItemBuilders>

/**
 * Groups of items as one menu, a separator between each two non-empty ones:
 * a component's own items, then the app's `menuItems`. An item that already
 * draws its own separator keeps it.
 */
export function joinMenus(...groups: (readonly ContextMenuItemDef[] | null | undefined | false)[]): ContextMenuItemDef[] {
  const out: ContextMenuItemDef[] = []
  for (const group of groups) {
    if (!group || !group.length) continue
    const [first, ...rest] = group
    out.push(out.length && !first!.separatorBefore ? { ...first!, separatorBefore: true } : first!, ...rest)
  }
  return out
}

/** "Ctrl+V" or "⌘V", for a message that names the paste keys. */
export function pasteKeys(apple = isAppleKeyboard): string {
  return apple ? "⌘V" : "Ctrl+V"
}

function openLink(href: string, newTab: boolean) {
  if (typeof window === "undefined") return
  if (newTab) window.open(href, "_blank", "noopener,noreferrer")
  else window.location.assign(href)
}

function saveAs(url: string, name?: string) {
  const a = document.createElement("a")
  a.href = url
  a.download = name ?? ""
  a.rel = "noopener"
  a.style.display = "none"
  document.body.appendChild(a)
  a.click()
  a.remove()
}

/** Whether a link's `download` is honoured for `url`: same origin, a blob or a data URL. */
export function savesInPlace(url: string, base: string): boolean {
  try {
    const target = new URL(url, base)
    return target.protocol === "blob:" || target.protocol === "data:" || target.origin === new URL(base).origin
  } catch {
    return false
  }
}

/*
 * A cross-origin `download` attribute is ignored and the link just navigates,
 * which would unload the app in favour of the file. Such a file is fetched into
 * a blob first; one that refuses CORS opens in a new tab instead.
 */
function download(url: string, name?: string) {
  if (typeof document === "undefined") return
  if (savesInPlace(url, document.baseURI)) return saveAs(url, name)
  void fetch(new URL(url, document.baseURI).href, { mode: "cors" })
    .then((response) => {
      if (!response.ok) throw new Error(String(response.status))
      return response.blob()
    })
    .then((blob) => {
      const local = URL.createObjectURL(blob)
      saveAs(local, name)
      setTimeout(() => URL.revokeObjectURL(local), 0)
    })
    .catch(() => openLink(url, true))
}

export interface UseMenuItems extends MenuItemBuilders {
  labels: ComputedRef<MenuLabels>
}

/**
 * The shared items with the kit's labels (scope "menu", over `own` when a
 * component takes a `labels` prop for them), the clipboard with its "Copied"
 * toast, and a toast that names the paste keys when the browser refuses a
 * paste. Call in a component's setup.
 */
export function useMenuItems(own?: () => Partial<MenuLabels> | undefined): UseMenuItems {
  const labels = useLabels<MenuLabels>("menu", MENU_LABELS, own)
  const { copy } = useClipboard()
  const { info } = useToast()
  const builders = menuItemBuilders({
    labels: () => labels.value,
    copy: (text) => copy(text, { toast: true, errorToast: true }),
    copyBlob: typeof ClipboardItem === "undefined" ? undefined : (blob) => copy(blob, { toast: true, errorToast: true }),
    readText: readClipboardText,
    pasteRefused: () => info(labels.value.pasteKeys.replace("{keys}", pasteKeys())),
    openLink,
    download,
  })
  return { ...builders, labels }
}

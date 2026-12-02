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
}

export type MenuLabels = typeof MENU_LABELS

/** What the builders need from the page: labels, and how to copy, read, open and download. */
export interface MenuItemContext {
  labels: () => MenuLabels
  copy: (text: string) => unknown
  /** The clipboard's text, or null when it cannot be read. */
  readText: () => Promise<string | null>
  /** Called when the clipboard could not be read. */
  pasteRefused?: () => void
  openLink: (href: string, newTab: boolean) => void
  download: (url: string, name?: string) => void
}

type Text = string | (() => string)
const textOf = (text: Text) => (typeof text === "function" ? text() : text)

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
    /** Open, Open in new tab, Copy link. */
    linkItems(href: string): ContextMenuItemDef[] {
      return [
        { label: l().open, icon: "lucide:arrow-right", onSelect: () => ctx.openLink(href, false) },
        { label: l().openNewTab, icon: "lucide:external-link", onSelect: () => ctx.openLink(href, true) },
        { label: l().copyLink, icon: "lucide:link", onSelect: () => void ctx.copy(href) },
      ]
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

function download(url: string, name?: string) {
  if (typeof document === "undefined") return
  const a = document.createElement("a")
  a.href = url
  a.download = name ?? ""
  a.rel = "noopener"
  a.style.display = "none"
  document.body.appendChild(a)
  a.click()
  a.remove()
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
    readText: readClipboardText,
    pasteRefused: () => info(labels.value.pasteKeys.replace("{keys}", pasteKeys())),
    openLink,
    download,
  })
  return { ...builders, labels }
}

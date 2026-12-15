# Behaviour to check in 0.125.0

## Right-click: the browser's menu on or off, and a page menu

Nothing changes unless an app asks: the default policy is `"allow"`.

- `NativeMenuPolicy` = `"allow" | "fallback" | "off"`, set with
  `LpAppShell`'s `nativeMenu`, `lpConfig({ nativeMenu })`, or an
  `<LpPageMenu policy>` mounted near the root by an app without the shell.
- `"fallback"` and `"off"` mount the page menu: what a right-click gets where
  nothing else has a menu. A text field without a kit menu gets the kit field
  menu, a link Open / Open in new tab / Copy link, a picture Open, Copy image,
  Copy image address, Save, selected text Copy, a bare spot Back, Forward,
  Reload, Copy page link. The app's items come last: `pageMenuItems` (a list
  or a function of `PageMenuContext`). `pageLink` replaces the address Copy
  page link copies.
- `"off"` stops the browser's menu everywhere, Shift+right-click included
  (it opens the kit menu as a plain right-click would; `wantsNativeMenu`
  returns false). `"fallback"` keeps Shift+right-click as the way to it.
- Recommended: `"off"` in an embedded app (a Discord activity, an iframe, a
  desktop shell); `isEmbedded()` tells. In a browser tab `"fallback"` keeps
  "Inspect" and spell-check one Shift away.
- Kept native under every policy: a long press of a finger on text and in
  fields (the phone's selection and paste), and any element marked
  `data-lp-native-menu`.
- What to check: an app that silenced the browser's menu with its own
  `window` contextmenu listener can drop it for `nativeMenu: "off"`. A raw
  `contenteditable` outside the kit editor gets the page menu (Copy of the
  selection, navigation), not Paste: mark it `data-lp-native-menu` if it
  needs the browser's.
- New exports: `LpPageMenu`, `usePageMenu`, `pageMenuContext`, `isEmbedded`,
  `PAGE_MENU_LABELS`, `nativeMenuPolicy`, `setNativeMenuPolicy`; types
  `NativeMenuPolicy`, `PageMenuContext`, `PageMenuItems`, `PageMenuLabels`,
  `PageMenuOptions`, `PageMenu`. Label scope `pageMenu` in every pack.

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

## Pages in the graphite look: what changes on its own

No API was removed. One default changed: LpStat inside the new LpStatGroup is
a tile. Everything else below is opt-in.

## The graphite look and its themes

- `graphiteLook`, `graphiteTheme`, `graphiteLightTheme` (main entry), and
  `presets.graphite` / `presets.graphiteLight`. The presets are in the theme
  studio's list on their own (an app that passes `themes` to the studio adds
  them itself).
- `Look.selection?: "raised" | "fill"`. `fill` draws the selected item of
  LpTabs (contained, plain), LpSegmented and the sidebar's current row as
  `bg-selected` with no border, shadow or brand, and the active sidebar icon
  stays ink. An accented LpTabs (`accent`) keeps the brand. Unset is today's
  `raised`.
- `useFillSelection()` reads it, for an app's own controls.

## New tokens

Set by every theme (derived, so a stored theme needs no change): 
`--color-surface-inset`, `--color-selected`, `--color-on-selected`,
`--radius-tile`. Kit-wide font sizes `--text-metric` (28px) and `--text-page`
(32px). Utilities: `bg-surface-inset`, `bg-selected`, `text-on-selected`,
`rounded-tile`, `text-metric`, `text-page`; the kit's class merge knows them,
so `rounded-tile` beats `rounded-card` and `text-page` beats `text-xl`.

## New components

- `LpPage`: `title`, `description`, `icon`, `width` (`read` 760 | `list`
  1040 | `grid` 1240 | `full`), `size` (`lg` 32px | `md` 20px), `as`, `menu`
  (secondary actions in a "…" menu), `labels` (`more`), `ui` (root, header,
  heading, title, description, actions, tabs, toolbar, columns, aside, body);
  slots `title`, `meta`, `description`, `actions`, `tabs`, `toolbar`,
  `aside`, default. `PAGE_WIDTH_PX`. Inside LpAppShell give the shell's page
  part no width (`:ui="{ page: 'max-w-none' }"`), or its 1152px caps `grid`.
- `LpStatGroup`: `title`, `icon`, `description`, `columns` (1-4, by the
  group's own width), `surface` (`card` | `none`), `as`; slots default and
  `actions`. LpStat inside is `variant="tile"` unless it says otherwise.
- `LpInsight`: `title`, `detail`, `icon`, `tone`, `action`, `actionIcon`,
  `busy`, `loading`, `surface` (`card` | `inset` | `plain`); event `action`;
  slots `title`, `detail`, `actions`.
- `LpObjectRow`: `title`, `sub`, `icon`, `iconTone`, `value`, `valueHint`,
  `valueTone`, `to` / `href`, `interactive`, `selected`, `pinned`, `disabled`,
  `size` (`sm` 44 | `md` 56 | `lg` 64), `loading`, `label`; event `select`;
  slots `leading`, `title`, `meta`, `sub`, `trailing`, `actions`.
- `LpPersonRow`: LpObjectRow with `name`, `handle`, `avatar`, `identicon`,
  `you` (selection fill and a "You" chip, labels scope `personRow`).
- `LpFilterBar`: `v-model` (values by filter key), `v-model:search`,
  `filters` (`{ key, label, icon, kind: 'one' | 'many' | 'toggle', options,
  inline }`), `searchable`, `searchPlaceholder`, `maxInline` (2), `chips`,
  `size`; slots `view`, `actions`; labels scope `filterBar`. Helpers
  `filterChips`, `filterBarActiveCount`, `filterIsSet`.
- `LpRatingSummary`: `counts` (by score or an array from the top down), `max`,
  `average`, `delta`, `selected`; event `select` (bars become buttons);
  labels scope `ratingSummary`. Helpers `ratingBars`, `ratingAverage`.

## Additions to existing components

- `LpStat`: `variant` (`plain` | `tile`).
- `LpSection`: `level="eyebrow"`, `count`, part `count`.
- `LpTabs`: `overflow` (`scroll` | `more`), `labels` (`more`, scope `tabs`).
  With `more` the tabs take the width they are given: in a flex row give them
  `flex-1 min-w-0`. Helpers `fitTabs`, `visibleTabCount`.
- `LpChart`: `barStyle` (`default` | `soft`): wider bars rounded at both ends,
  no grid and no y axis (whatever `showGrid` / `showYAxis` say); hovering
  eases the other bars back and lifts the hovered one, with no ring for the
  pointer (the keyboard keeps it). `future` (slot index): bars from it on are
  hatched, an empty slot shows a hatched column, and hovering it shows no
  band and no tooltip. `ChartPoint.color` paints one bar. The default style's
  hover band now has rounded corners and fades in.
- `LpSidebar` `compactLabels`, `LpAppShell` `compactLabels`: the folded rail
  as 84px tiles, icon over label.

## What to check

- An app that put `LpStat` straight into a grid keeps the plain stat; only
  stats inside `LpStatGroup` become tiles.
- Locale packs gained the scopes `page`, `tabs`, `filterBar`, `personRow`,
  `ratingSummary`; an app with its own full pack typed as `KitLabels` adds
  them.

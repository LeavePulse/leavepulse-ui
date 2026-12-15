# Behaviour to check in 0.124.0

No API was removed. Windows now place focus and answer Enter by one policy,
leave the screen as one piece, and open and close on one motion; the app
shell no longer blinks parts of its header that did not change; an opening
fold follows content that grows under it; and
`lpConfig({ time })` sets locale, zone, hour cycle and week start kit-wide.
What changes on its own, and what to check, is listed below.

## One focus policy for every window

LpModal, LpDrawer, `confirm()` / LpConfirmDialog, LpShortcutsDialog and
anything built on them place the first focus by the same rules
(`useDialogFocus`, exported for a window of the app's own):

- A confirmation (`role="alertdialog"`, every `confirm()`) opens on its
  confirm button, so Enter confirms. Before, it opened on Cancel, and Enter
  cancelled.
- With `requireText` it opens on the field; Enter there confirms only once the
  text matches. With the new `hold` (on `ConfirmOptions` and LpConfirmDialog)
  the confirm button is `confirm="hold"`: a short Enter only says to hold.
- A form whose text fields are all empty (creating something) opens on its
  first field. A form with something filled in (editing, settings) and a
  window that shows something (details, a report with pictures) open on the
  window itself: no ring, Enter does nothing by surprise, and Tab goes to the
  first control of the body. Before, a view landed on its first button, often
  the first picture of a gallery.
- The close button never takes the first focus (LpDrawer's could before; it
  is now marked `data-lp-dialog-close` like LpModal's).
- On close, focus goes back to the element that opened the window. Before,
  a window opened from `open` (not from a reka trigger) left focus on
  `<body>`.

What to check: a dialog that relied on landing on its first button (a list of
choices as buttons) now lands on the window; Tab or `initialFocus` brings
the keyboard where it was. Mark the control with `data-lp-autofocus`, or pass
`initialFocus`.

### Enter presses the primary action

- Enter in a one-line field of a window presses its primary action;
  Ctrl/Cmd+Enter presses it from anywhere in the window, a textarea included
  (plain Enter there stays a new line). An open list (select, autocomplete,
  tags with a highlighted suggestion) keeps Enter for its pick, and IME
  composition is left alone.
- The primary action is `[data-lp-primary]`, else a submit button, else the
  one filled LpButton (`solid`, `action`, `danger`) in the window's footer.
  With two filled buttons in a footer there is no guess: mark one. The press
  is the button's own click, so `disabled`, `loading`, a running `action` and
  `confirm="hold"` refuse it.
- LpButton now carries `data-variant` on its root, which the guess reads.
- Off for a window: `enterSubmits={false}` on LpModal / LpDrawer; for one
  field: `data-lp-no-enter-submit` on it or around it.

What to check: a form that handled Enter itself in a field without
`preventDefault()` now also presses the primary action. Call
`preventDefault()` in that handler, or mark the field.

### New props

- `initialFocus` on LpModal and LpDrawer: `"auto"` (default), `"primary"`,
  `"first-field"`, `"none"` (the window itself), a CSS selector, an element, a
  ref or a getter.
- `enterSubmits` on LpModal and LpDrawer (default true).
- LpModal's `autoFocus` is deprecated and maps onto `initialFocus`. Its
  `"none"` used to leave reka's behaviour (the close button); it now lands on
  the window itself.
- `hold` on `ConfirmOptions` and LpConfirmDialog.

### One focus ring, only from the keyboard

A window no longer forces the ring onto its first focus with
`data-lp-focus-ring`: the browser's `:focus-visible` decides, so a window
opened by a click shows no ring and one opened from the keyboard does.
Controls whose shell draws the ring on `focus-within` carry
`data-lp-ring-owner`, now also LpSelect (the searchable one drew a frame
inside its frame), LpTimeField, LpTextarea's attachment frame, LpChatComposer
and LpEditable; a ring marker set inside such a shell (useGamepadNav) is no
longer drawn twice.

## Windows leave as one piece, on one motion

- An app that clears what a window shows in the same tick it closes it
  (`@update:open="v => { if (!v) task = null }"`) emptied the title and body
  mid-exit, and the footer was left alone on screen for the exit. A frozen
  copy of the window now plays the exit (`leaveAsOne`, exported), for
  LpModal, LpDrawer and LpCommandPalette. The live element finishes leaving
  under `visibility: hidden`: a test that waits for `getByRole("dialog")` to be
  gone now passes at the start of the exit; wait for
  `locator("[role=dialog]")` to have count 0 where the page must be unlocked.
- Every centred window and every scrim use one motion, `.lp-dialog-motion`
  and `.lp-scrim-motion` (`DIALOG_MOTION`, `SCRIM_MOTION`). LpCommandPalette
  had its own pop, which with the palette's centring translate jumped
  sideways as it opened; LpDrawer's and LpLightbox's scrims had their own
  timing. Under reduced motion the windows fade without travelling. Drawers
  keep vaul's slide and popovers (the theme studio included) keep the popover
  drift: one motion per kind. The `pop-in` / `pop-out` keyframes stay
  published for apps that name them.

## A fold that is opening follows its content

LpCollapse (and LpDisclosure, LpAccordion and everything folding on it)
aimed an open at the content's height as it was when the fold started. A
body that grew a moment later (a lazy code block replacing its placeholder,
an image loading, an async component) stayed clipped at the placeholder's
height until the fold ended, then jumped. The content is now watched while
the fold opens, and a size change turns the fold toward the new size at once,
from wherever the box is.

## The app shell fades only what a new page changed

With `pageTransition`, LpAppShell faded the page and every part of the header
on each path change, so a search box, a bell, a theme switch or an unchanged
title blinked on every tab. Now a header part fades only when what it shows
changed (its text, or the controls in it); the page content still fades on
each path.

## Time and zone: `lpConfig({ time })`

`time: { locale?, timeZone?, hourCycle?: 12 | 24, weekStart?: 0 | 1 }`:

- `locale` is read by every component that writes dates (`useLocale`), under
  a component's own `locale` and over reka's ConfigProvider.
- `timeZone`: "today" of LpCalendar, LpRangeCalendar and LpDatePicker's
  presets, and LpRelativeTime's absolute time (its tooltip).
- `hourCycle`: the default of LpTimeField and LpTimeScrubber (their
  `hourCycle` prop now defaults to it, then 24) and of LpRelativeTime's
  absolute time.
- `weekStart`: the first column of LpCalendar and LpRangeCalendar (and the
  pickers on them) and of LpEventCalendar. LpCalendar and LpRangeCalendar take
  `weekStartsOn` too, which wins.
- `useTimeConfig()` and `intlHourCycle()` are exported for an app's own
  formatting.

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

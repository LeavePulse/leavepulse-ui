# Behaviour to check in 0.115.0

No API was removed.

## Undo in text fields

Every text field keeps its own undo history (`useTextHistory`, exported for
fields of your own): LpInput, LpTextarea and everything built on them, and the
search, number, tag, colour, palette, code, rename and signature-name fields.

- Ctrl+Z / Cmd+Z undoes a word at a time; Ctrl+Shift+Z / Cmd+Shift+Z and
  Ctrl+Y redo; the browser's own Undo and Redo go through the same history.
- A value the page writes is a step of its own: the clear button, a taken
  suggestion, a mask reformatting, a form reset. The browser's undo lost
  those, and how it grouped keystrokes varied from field to field.
- A restored value reaches the field as an `input` event (`inputType`
  `historyUndo` / `historyRedo`), so v-model, masks and counters update.
- A test that pressed Ctrl+Z and expected the whole typed phrase to vanish
  at once now sees one word go per press.

## LpLogViewer: Python tracebacks

A Python traceback folds whole: frames, code over several lines, the `^^^` /
`~~~` markers, `...<n lines>...`, blank lines and chained tracebacks ("The
above exception was the direct cause…"), up to the exception's line, whatever
its class (`socket.gaierror: …`). A traceback after an unrelated line (an info
record) is an error entry of its own, shown shut by its exception line; after
the logger's own failure message it stays under that message.

## LpLogViewer: the time column

A row without a `time` keeps the time column's width when any row in the
stream has one, so a plain stderr line lines up with the timestamped ones
around it. A stream with no times at all draws no time column.

## Forms

- **`invalid`** is a prop on LpSwitch, LpCheckbox, LpCheckboxGroup,
  LpRadioGroup, LpSegmented, LpSlider, LpRangeSlider, LpTreeSelect,
  LpCodeDisplay and LpRepeater, so `v-bind="form.field(...)"` binds whole,
  as on LpInput.
- LpSwitch, LpCheckbox, LpSlider, LpRangeSlider and LpSegmented set
  `aria-invalid` when invalid; they only described the error before.

## LpTable

- **`canSelect(row)`**: a row it turns down shows a disabled tick and stays
  out of "select all", a sweep across the ticks and Ctrl+A.
- The ticks have accessible names ("Select every row", "Select this row";
  `labels.selectRow` is new).

## LpDatePicker, LpDateRangePicker

A pick that closes the picker waits ~180ms first, so the chosen day lights
before the panel leaves (at once under reduced motion or a stepped look). A
test that checked the popover closed straight after a click should wait for it.

## Attachments: refusals and `maxFiles`

LpTextarea (`attachments`), LpChatComposer and LpRichEditor's field with
`attachmentsPlugin` treat a refused file as LpDropzone does: a chip with the
reason drops into the field, shakes and falls out, and the reason is read
out (the shared `FileRefusals`; `labels.fileRefusals` is a new scope, and each
of the three takes `refusalLabels` and the `refusals` / `refused` parts).

- **`FileRejection.cause` has a third value, `"count"`**: a file with no room
  left under `maxFiles` is now refused and reported through `rejected`
  instead of being skipped in silence. A `switch` over `cause` needs the case.
- Full, the paperclip stays focusable with `aria-disabled="true"` (it was
  `disabled`), and its tip and name say the limit ("File limit reached: 10").
  A test that expected the button `disabled` should check `aria-disabled`.
- `maxFiles` is live. Lowered under the files already attached, none is
  dropped: the last ones get `data-over` on their chip ("Over the limit" in
  place of the size), it is announced, nothing more is taken, and
  LpChatComposer holds its send until enough are removed.
- LpTextarea with `attachments` and `counter`: the counter is inside the
  frame, on the paperclip's line at the bottom end, instead of under the field.

## Attachments in fields and in the text

- **LpTextarea `attachments`** takes pasted, dropped and picked files as chips (`v-model:files`), below the
  field or inside its frame (`attachmentsPlace`). A chip is a Tab stop: Enter opens the picture large
  (LpLightbox), the right-click menu (or Shift+F10) opens, edits (LpImageEditor; the edited copy takes the
  original's place), copies, downloads or removes it.
- **Pictures inside the text:** `LpRichEditor variant="field"` with `attachmentsPlugin` looks and grows like
  LpTextarea and puts a pasted or dropped picture at the caret like a word. `v-model:files` follows the order
  in the text; `plainText()` gives "[name]" for each file. Plugins kept in reactive state work (they used to
  throw `storage.host is null` on paste).
- **`LpTextarea attachmentsPlace="inline"`** does the same without leaving LpTextarea: `v-model` stays a string
  with "[name]" for each picture, `v-model:files` holds the files in text order. The field is a small editor
  loaded on first use (its own chunk: TipTap's core and ProseMirror, about 133 KB gzip, none of the document
  editor); a plain textarea stands in until it arrives. A string set from outside turns "[name]" back into chips
  for files in `files`; other brackets stay text, and unnamed files keep their chips at the end. Its right-click menu is a
  textarea's (Undo, Redo, Cut, Copy, Paste, Select all, Clear, then `menuItems`), worked on the text with its pictures.

## Drafts

- **`draftKey`** on LpInput, LpTextarea and LpRichEditor keeps what is typed across a reload; the draft goes
  once the field is emptied (sent, cleared). Text typed after a restored draft is kept too.

## Keys in any layout

- Every key chord in the kit goes through `matchesCombo` (exported), which reads the physical key when the
  layout gives another letter: Ctrl+Z / Ctrl+Y in fields, Ctrl+A in the tree, Alt+P in the palette, the
  player and lightbox keys work on a Cyrillic layout.
- Behaviour changes: Shift+letter no longer fires a plain-letter shortcut; Ctrl+0 and Ctrl++ are left to the
  browser's zoom on the chart and map; Alt+Enter no longer sends LpChatComposer; Shift+digit matches the digit.

## LpButton

- **A caller's `aria-disabled` and `tabindex` are kept.** LpButton used to overwrite them with `undefined`
  when it was not disabled itself. Anything that passed them (a paperclip, `:tabindex="-1"`) now gets them.

## Motion

- Prop switches ease instead of cutting on about 30 components (show/hide props fold or fade; LpStatus
  variant and size, LpGauge variant and thresholds, LpPie sort and percentages). `disabled` fades kit-wide
  through the new `lp-state` / `lp-state-size` utilities, and field and button sizes ease. A test that read
  a size or opacity right after a prop change should wait for the transition or run with reduced motion.
- LpSkeletonMorph's skeleton blurs away (its root is now a wrapper around LpSkeleton).
- LpTooltip travelling between neighbours keeps the old tip until the new one is placed; a tip waits a beat
  before fading.
- LpVideoPlayer: a pressed pause holds the seek bar where it was drawn; play catches up with the picture.
  LpVideoTrim shares this.

## LpFileTree

- **Files from the desktop:** with a `@drop-files` listener, a folder row (or a file row's folder) is marked
  while files are dragged over it and opens after a hold; `drop-files { node, files, items? }`. A
  `dropTarget(node)` prop decides the target. Node drags are untouched.
- **Live listings:** `applyFileTreeDelta(nodes, { added, removed, changed })` patches the array, keeping
  untouched nodes; rows grow in and shrink out. A focused row that is removed hands focus to the next row.
- Rows no longer register palette commands; their context menus mount on first open; big folders open
  without stalls. The caller's `class` reaches the tree's root.

## Uploads

- **Chunked, resumable:** `useUploadQueue({ chunked: { target } })` with a `ChunkedTarget` adapter
  (`begin` / `putChunk` / `finish`): 8 MiB chunks, SHA-256 each, 4 at once, retries with backoff, resume after
  a reload by (scope, path, size, lastModified) in sessionStorage; `queue.interrupted`, `queue.forget(key)`.
  LpUploadList shows "N of M chunks", "Reconnecting…" and a "Resumed" tag (new `badge` part).
  `browserSessionStorage` is exported beside `browserStorage`.

## Smaller

- LpLogViewer `gap.unavailable`: the reason instead of Load, no `gap-load`. LpCodeBlock `lang="properties"`.
  `usePageGuard({ router })` takes a vue-router Router without a cast.
- LpContextMenu mounts its panel on first open. LpActionFan's tip is LpTooltip.

## Right-click menus

- LpAvatar (and a face in LpAvatarGroup) with `menuItems` is a Tab stop named by `alt` (`role="img"`), so Shift+F10 / the menu key open its menu; without items it stays out of the tab order. `v-hint` on an avatar or card that carries a menu now lands on its element.
- LpCard with `menuItems` (and no `actions`) is a Tab stop of its own, named by `menuTitle`; with `actions` the fan's buttons are the stop and the menu key on one opens the card's menu. A card without a menu adds no stop.
- LpContextMeter with `hideLegend` (or nothing in the legend) makes the meter itself the Tab stop for its menu; with the legend, its chips are.
- LpBarList: a plain row (no `href`, no `@select`) whose `itemMenu` has items is a Tab stop, as LpTimeline's events are.
- LpDiff with no `toggle` and no gap button focuses its body (named by `title`, else the +/− summary) for the menu.
- LpTerminal with no command (so no copy button) is a Tab stop of its own, named by `title` or the new `terminal.name` label.
- LpCommandPalette: Shift+F10 / the menu key in the filter box open the highlighted row's actions, as Tab and the footer's actions button do.
Each also opens with Shift+F10 or the menu key on the focused element; Shift+right-click keeps the browser's
own menu. Most load on the first right-click (`useMenuHost`, `LazyMenu`). `menu: false` turns one off,
`menuItems` adds the app's items (per-item components also take a function of the item hit). Words: scope "menu".
- LpLink: Open, Open in new tab, Copy link (Open clicks the link, so a router link routes).
- LpBreadcrumbs: per crumb, headed by it: Open, Open in new tab, Copy link (Open for an `onSelect` crumb); Copy path.
- LpBottomNav: per entry, headed by it: Open, Open in new tab, Copy link for a link page, Open for a button and "More".
- LpDock: per icon, headed by it: Open, Open in new tab, Copy link for an `href`, Open for the rest.
- LpPagination: First page, Last page, Go to page… (a number field in a popover over the pager; Enter goes, focus
  returns to the current page), Page size submenu with the new `pageSizes` prop (`v-model:pageSize`). The root is
  now `relative`.
- LpTableOfContents: per section, headed by it: Scroll to, Copy link to section.
- LpStepper: with `v-model:current` (new): Go to step (submenu, current ticked), Start over.
- LpContextSwitcher, LpWorkspaceSwitcher: the same menu on right-click (`rightClickToo`), plus Copy name; `menuItems`.
- LpMorphCard: Open (the dialog), Copy name. It opens a dialog, not a page, so there is no link to copy.
- LpBentoCard: with `href`: Open, Open in new tab, Copy link; without, only the app's `menuItems`.
- LpTabs: new `closable` (all tabs) and `TabItem.closable`: Close, Close others, Close to the right beside the tab's
  `menu`; each emits `close` once per tab.
- LpLightbox: Copy image, Copy link, Download, Open original, Close; a covered spoiler only Close.
- LpMediaGallery: Open, Copy link, Download (cross-origin files are fetched first) above `itemMenu`; new `menu`.
- LpWaveform: Play or Pause with the new `v-model:playing`, Download and Copy link with the new `src`.
- LpToaster: per toast: Copy message, Keep open (stops its timer and bar), Dismiss, Dismiss all; the panel stands
  above the toasts.
- LpAlert: Copy message; new `dismissible` (a close button and Dismiss, emitting `dismiss`).
- LpBanner: Copy text beside Dismiss; `menu`, `menuItems`.
- LpWindow: on the title bar: Maximize or Restore (with `dockable`), Reset size and position, Close. No minimize
  or keep-on-top: the window has neither.
- LpDynamicIsland: Expand or Collapse with the new `v-model:expanded`, Dismiss (`update:view` null and `dismiss`).

Display components: each takes `menu` and, where it had none, `menuItems`; their items are built when the
menu opens. A reading (badge, status, timestamp, truncated text, countdown, sparkline, category bar,
agent status) inside a row or card that has a menu leaves the right-click to it unless it has `menuItems`;
it is a Tab stop only when it has `menuItems` (or a handled action), so Shift+F10 reaches them.

- LpTable: under `rowMenu`'s items every row gets Copy cell, Copy row, Copy row as TSV, Copy row as JSON
  (`menu: false` turns them off). A right-click off a row no longer shows the last row's items.
- LpDataList: Copy value, Copy with label (over a row), Copy all.
- LpCodeBlock: Copy code, Copy line N, Wrap lines (`v-model:wrap`), Download as `<title or code.ext>`; the
  code is a Tab stop (Shift+F10 opens the menu).
- LpCodeDisplay: Copy (grouped), Copy without separators, Show / Hide when masked.
- LpLogInspector: Copy message, Copy payload as JSON, Copy stack trace; the trace, message and tree are Tab stops.
- LpTruncate: Copy full text, Show full text / Show less.
- LpRelativeTime: Copy date, Copy as ISO 8601.
- LpPipeline: per job Retry (`@retry`, on failed/cancelled/skipped), Open logs (`@open-logs`), Copy name,
  Copy ID, then `jobMenu(step, index)` (TableRowMenuResult) and `menuItems`; plain job rows became Tab stops.
- LpHeatmap: Copy value, Copy with label (over a cell, or Shift+F10 on the focused cell), Copy as CSV.
- LpChart: Copy value (the point hit, or the arrow keys' one), Export PNG, Export CSV before `menuItems`;
  `menu: false` keeps only the app's.
- LpPie: the same (Copy value of the slice, Export PNG / CSV, now also `exportPng()` / `exportCsv()` exposed);
  without a legend the circle is a Tab stop named by its summary.
- LpStat: Copy value, Copy with change.
- LpUptimeBar: Copy uptime; per slice Copy, Open day (`@open-day`), Open incident (`@open-incident`).
- LpGauge: Copy value (figure and unit).
- LpQuota: Copy value ("used / limit").
- LpCategoryBar: Copy value (with the band's name).
- LpShareBar: Copy (every part, a line each).
- LpSparkline: Copy value (the latest), Copy all.
- LpCountdown: Copy value (time left as shown), Copy as ISO 8601 (the end).
- LpStatus: Copy (the word).
- LpBadge: Copy (the words).
- LpAgentStatus: Copy (the line and the time), Stop while working when `@stop` is listened to.
- LpPaletteSwatches: Copy colour, Copy all.
- LpPaletteFacts: Copy value, Copy with label, Copy all.
- LpInspector: Copy ID (`subjectId` or the subject's `id`), Copy as JSON, Pin / Unpin (`v-model:pinned`, a pin
  marks the title), Close.
- LpTopologyCanvas: node menu (Open when `@node-activate` is listened to, Focus, Copy ID, Copy name, then
  `nodeMenu(node)`), edge menu (Focus, Copy ID, then `edgeMenu(edge)`), also on Shift+F10 on a focused node.
  `node-contextmenu` / `edge-contextmenu` still fire; a host listening to one without `nodeMenu` / `edgeMenu`
  keeps drawing its own and gets no second menu.
- New in `menuItems.ts`: `copyJsonItem`, `saveTextItem`; `plainText`, `tsvLine`, `jsonText`, `fillLabel`
  (also in the side-effect-free `menuText.ts`). New `menu` label keys (copyCell … focus) in every locale pack.

Pickers, toggles, sliders and editors: each takes `menu` and `menuItems`; `defaultValue` where Reset needs one.
- LpSelect: Copy name, Copy value, Select all / Select none (multiple), Clear (clearable), Reset (new `defaultValue`).
- LpDatePicker: Today, Copy, Copy as ISO 8601, Paste date, Clear (clearable).
- LpDateRangePicker: Presets submenu, Copy, Clear (clearable).
- LpCalendar: Today, Copy, Copy as ISO 8601, Paste date, Clear.
- LpRangeCalendar: This week, This month, Copy, Clear; the hold-to-pick right-press block stays. Its change can now be `undefined`, via `"menu"`.
- LpTimeField: Now, Copy, Paste, Clear.
- LpSegmented: the options as radio items (tick-boxes when multiple), Reset (new `defaultValue`).
- LpRadioGroup: the options as radio items, Copy, Reset (new `defaultValue`).
- LpSlider: Copy, Reset (new `defaultValue`), Set to minimum / maximum; a right press no longer moves the thumb.
- LpRangeSlider: Copy, Reset (new `defaultValue`), Full range.
- LpWheelPicker: Copy, Reset (new `defaultValue`), First, Last.
- LpEmojiPicker: on an emoji, Copy and Add to / Remove from favourites (new `favourites`, `favourite` event); Clear recent (new `recentSet`, `clearRecent` event).
- LpCheckbox, LpSwitch, LpLiquidToggle: Toggle, Reset (new `defaultValue`); inside another menu's target they leave the right-click to it.
- LpMapPicker: Pick this place, Copy coordinates, Zoom in / out, Reset view.
- LpDropzone: Browse files, Paste from clipboard, Remove refused files.
- LpReactions: on a pill, Remove my reaction or add it, Copy; Add reaction submenu.
- LpImageEditor: Rotate left / right, Zoom in / out, Aspect ratio submenu, Reset; now emits `update:aspect`.
- LpVideoCompress: Reset trim, Quality submenu; Cancel while encoding.
- LpRepeater: on a row, Duplicate (new `duplicateItem`; with an `itemKey` only when it is given), Move up / down, Remove; Add. `move(from, to)` is exposed.
- LpThemeStudio: on a row, Reset to default and Copy; Reset all, Copy as JSON.
- LpThemeStudioSection: new `value`, `reset`, `atDefault` give an app's own row a menu of its own.

## 0.116 asks

- LpRadioGroup: an option's new `badge` (words, or `{ text, tone }` with an LpBadge tone) draws a small LpBadge on its label's line, beside the label in a list and at the end of the header line in cards; new `badge` part.
- LpRadioGroup: an option's new `disabledReason` is, on a disabled option, its description when it has none, and an LpTooltip on the option.
- LpStepper: new `navigable` (`true` / `"completed"` / `"all"`), with `v-model:current`, turns finished steps (or every step but the current, under `"all"`) into buttons that move to them on click, Enter or Space.
- LpCheckbox: `required` now also marks the label with the kit's red asterisk, as LpFormField does; the box stays aria-required.
- LpSwitch: `required` now reaches the switch (it was overwritten before) and marks its label the same way.
- LpCheckbox, LpSwitch: inside a required LpFormField with a label, the field's mark is the only one.
- LpCheckbox, LpSwitch (label after the track): the error line under a labelled control now starts where the label's words do, not under the box. LpRadio has no message line of its own, so it is unchanged.
- LpCheckbox: new `description` slot, in place of the prop, for a muted line with markup (a link to the terms); it keeps the description's id, so the box is still described by it.
- LpButton: new `iconEnd`, an icon after the label ("Next →", a link out).
- LpAppShell: new `#banner` slot (part `banner`), LpBanner's place: across the content region under the header, outside the page's scroll, sticky under the header when the window scrolls. Inside a page column use LpAlert; a banner there reads as a square-cornered alert.
- LpAlert: with `busy`, its own icon turns only when it is itself a turn (refresh, rotate, loader); any other icon (wifi-off) breathes instead of spinning.
- LpLogViewer: info lines draw no level rail (it was a solid bar down the whole viewer, white where the brand is white); warn, error, success keep theirs.
- Menus (LpContextMenu, LpDropdownMenu, every built-in menu): an item's new `disabledReason` turns it off and is written under its label in a muted line that stays readable while the label dims; it describes the item (aria-describedby).

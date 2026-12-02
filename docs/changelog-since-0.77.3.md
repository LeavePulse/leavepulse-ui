# @leavepulse/ui — changes since 0.77.3 (46a2712..HEAD)

Baseline: the archive at `46a2712` (one commit past tag `v0.77.3`). New archive: `HEAD` = `c7598ca` (2026-12-02).
`package.json` at HEAD still says `0.114.0`. The 33 commits after `v0.114.0` are not released yet and will become 0.115.0.

## 1. Summary

- **Size:** 448 commits (443 plus 5 merges). 1,032 files changed, +123,521 / −15,960 lines. 84 tags (`v0.78.0` … `v0.114.0`; 36 minor versions, and `v0.84.0` was never tagged). `src/components` alone: 326 files, +43.6k / −6.2k.
- **New public surface:** 82 new `Lp*` components exported from `src/index.ts` (192 → 307 exported `Lp*`/`use*` names), plus `LpRichEditor` in the new `@leavepulse/ui/editor` entry, so 83 new components in all. 33 new `use*` composables (31 released, 2 unreleased). No public export was removed.
- **Breaking changes:** 2 API breaks, both with migration notes: `LpAppShell` `contentClass`/`asideClass` became `ui.page`/`ui.aside` (0.111.0), and `LpShift` no longer passes `resizing` to its slot (0.96.0). There are also about 25 documented behaviour changes a consumer should check (section 2).
- **Parts system (`ui` prop):** `useUi`, `lpConfig({ ui })`, `look.ui` and `data-part`. It started with LpModal in 0.111.0 and covers all 210 drawing components in 0.114.0. A new `check:parts` CI step enforces it.
- **App frame:** LpAppShell was rebuilt as a grid of named areas (`layout` sidebar/header-first/topbar, `side`, `inset`). It also gains the composable `LpShell*` parts, LpPageScrollbar, document scrolling by default (0.78.0) and LpApp, which bundles the providers.
- **0.111.0 alone (94 commits, +47k lines)** added about 60 components: forms, data, AI set, landing/decor, sound, overlays-from-code (`useOverlay`), an a11y announcer, `usePolling` and environment composables, `llms.txt` and an MCP server, and 4 more locale packs. A large "audit" series of fixes followed.
- **Rich editor:** a new entry, `@leavepulse/ui/editor` (0.99–0.104). It is TipTap 3 based, with plugins, a markdown live preview, Yjs collaboration (websocket with an HTTP polling fallback), mentions, comments and styling menus. In unreleased: `variant="field"` and `attachmentsPlugin`.
- **Video:** LpVideoTrim (0.82), LpVideoPlayer (0.83), LpVideoCompress (0.85; in-browser WebCodecs transcode through `mediabunny`), and video items in LpLightbox/LpMediaGallery.
- **Interaction engines:** `useGesture`/`gesture.ts` (0.94; drags, swipes, pinches and long presses; the kit's gestures moved onto it), `useDragDrop` (0.97–0.107), LpScrollStrip, `useWheelValue` (0.113), `useSpring` and the jelly pill (0.113).
- **Motion:** `--ease-spring` and `lp-press` (0.113), the soft look and Paper themes, looks in general (0.101; pixel look), and prop-driven show/hide that folds or fades across 26 components (unreleased). The unreleased work also makes prop switches ease (LpStatus, LpGauge, LpPie).
- **Data components grew a lot:** LpTable (resize, pin, virtual rows, grouping, inline edit, cards/list layouts, `groupOrder`, `headerCase`, `animateNextChange`, `canSelect`). Also LpLogViewer (regex, ANSI, folded stack traces, gaps, `seq`), LpChart, LpTopologyCanvas, LpFileTree and LpCommandPalette (streamed `AsyncIterable` results).
- **Mobile pass (0.88, 0.104.1):** 16px entry text, 40px touch targets (`lp-tap`), safe areas, panels that fit the viewport, `dvh` sheets.
- **Sound (0.111):** synthesised interface sounds (Web Audio, five packs, off by default), `useSound` and LpSoundToggle.
- **Unreleased 0.115 themes:** per-field undo (`useTextHistory`), attachments in any LpTextarea, inline pictures in the rich editor, a shared refusal UI and live `maxFiles`, chunked resumable uploads, LpFileTree desktop drops plus `applyFileTreeDelta`, and layout-independent key matching (`matchesCombo`, `check:keys`).
- **Large refactors:** LpCommandPalette, LpChart and LpLogViewer were split into composables and parts (0.104.1). The window-realm work makes every component work inside an LpFrame's window (0.78.0). LpTreeSelect is now built on LpFileTree, and LpConsoleInput on LpGhostInput.
- **Quality gates added:** `check:ssr`, `check:consumer`, `check:size`, `check:parts` and `check:keys`, a nightly Firefox/WebKit workflow, axe over fixtures, `lpPropCheck`, and a "fail on console error / unanimatable" browser fixture. Tests: 52 → 110 unit files, 11 → 103 Playwright specs.

## 2. Breaking changes and migrations

Notes in `docs/migrations/`: `ui-parts-and-shell-layouts.md` (0.111), `lpshift-resizing-slot.md` (0.96), and `consumer-asks-0.112/0.113/0.114/0.115.md`. The old `control-panel-repeater.patch` and `docs/migrations/README.md` were deleted.

### API breaks

| Version | Change | Action |
|---|---|---|
| 0.96.0 | `LpShift` default slot no longer carries `resizing` (it re-rendered the slot at each tween start and end). `defineExpose({ resizing })` stays. | Read it through a template ref (`shift?.resizing`). Known user: BotEco `views/Branches.vue`. |
| 0.111.0 | `LpAppShell` `contentClass` and `asideClass` were removed. | Use `:ui="{ page, aside }"`. `ui.page` merges with the default `mx-auto w-full max-w-6xl` (use `max-w-none` to fill the width). |
| 0.111.0 | `KitLabels` gained required scopes and keys (`banner`, `soundToggle`, `appShell.topNav`, `uploadList`, `treeSelect`, …). `agentStatus.elapsed` was removed. | Build packs with `extendLocale(uk, {...})`, or add the missing keys. Delete `elapsed`. |
| 0.111.0 | `SoundName` gained `done`, `drop`, `remove` and `info`. | Add these keys to any `Record<SoundName, …>`. |
| 0.115.0 (unreleased) | `FileRejection.cause` gained `"count"`. | Add the case to any exhaustive `switch`. |

### Behaviour changes to check (by version)

- **0.78.0:** LpAppShell scrolls the document by default, with the rail, header, bottom bar and aside sticky. `scroll="region"` restores the old inner frame. LpPageScrollbar replaces the browser's bar (`pageScrollbar=false` keeps the native one).
- **0.78.2:** every field control takes `error`. Inside an LpFormField the error only marks the field invalid, so the message shows once (it showed twice for LpInput, LpTextarea and LpTagsInput).
- **0.79.0:** LpNotificationBell is now LpNotificationFeed inside a wider popover.
- **0.83.1:** the packaging `./dist/*` export carries `types` again (Nuxt apps typed every component as `any` in 0.83.0).
- **0.88.0:** on touch, entry text is 16px, small controls get a 40px hit area (`lp-tap`), and panels are capped to the viewport. LpTooltip opens on press-and-hold.
- **0.91.0:** a hidden palette command surfaces only when a typed word starts a word of its label or keywords (`revealOn`).
- **0.93.2:** LpTable's English count reads "Rows: N".
- **0.95.0:** LpTooltip mounts reka lazily on first hover, focus or hold. The trigger is the caller's element. A big LpTable row change (more than 12 rows) lands at once instead of a per-row FLIP.
- **0.96.1:** the tooltip trigger state is in `data-tooltip-state`, no longer `data-state`.
- **0.100.12:** LpSkeleton waits 250ms before showing (`immediate` opts out).
- **0.104.1:** `useForm`'s `cloneRaw` has no JSON fallback any more. A value `structuredClone` cannot copy now throws. Dates, Maps and Sets are kept.
- **0.105.0:** LpTable headers follow `headerCase` and `--lp-table-header-transform`/`-tracking`.
- **0.111.0 (`ui-parts-and-shell-layouts.md`):**
  - `class` and attributes now land on the panel of LpModal, LpDrawer, LpCommandPalette, LpDropdownMenu and LpToaster (they were dropped before).
  - LpTable and LpSidebar `class` now wins over the kit's classes through tailwind-merge.
  - The LpModal and LpDrawer default slot is wrapped in `div[data-part=body]`.
  - The LpAppShell root is a CSS grid and `main` is a grid item. With `scroll="region"` the rail is a flex box.
  - LpFileTree `role="treeitem"` moved from the `<li>` to the row.
  - LpTreeSelect is an LpFileTree.
  - LpRadioGroup arrow keys select.
  - LpStat delta uses LpDelta's rule.
  - LpChatComposer honours `accept`.
  - A disabled button inside LpInput or LpTagsInput no longer dims the field.
  - Info toasts play `info`.
  - LpButton shows success/failure feedback after `action` (`:feedback=false` turns it off).
- **0.112.0 (`consumer-asks-0.112.md`):**
  - Unticking every value of a table column filter now means "no rows". It is stored as `TABLE_FILTER_NOTHING` (`"__lp_nothing__"`) in `hidden` and `query.nothing`; test with `showsNothing()`.
  - The LpBarList "+N more" line is a button.
  - LpTabs `contained` padding moved to the `row` part.
  - LpSortableList rows: target `[data-part=row]`.
  - Self-wrapped controls are named via `aria-labelledby`.
  - LpButton inside LpTooltip drops the native `title`.
- **0.113.0 (`consumer-asks-0.113.md`):**
  - LpGhostInput: 500ms debounce, streamed words, and → takes one word (`arrow="all"` restores the old behaviour).
  - Tooltips and hover cards travel between neighbours (`:travel="false"` turns it off).
  - Toasts: the calmest is evicted first, not the oldest.
  - LpFileTree: indent 22px, one gliding selection element, folders with more than 40 children mount in batches.
  - The wheel and sideways swipe now change values on sliders and similar controls.
  - LpDropzone shows refusals.
  - Markup changes: LpCheckbox (inline tick), LpCopyButton, LpUploadList rows, LpSplitPane (spring, `data-collapsed`/`data-resisting`), LpChart bars, emoji names as button names, and the `tree-row-in` keyframe.
- **0.113.2:** the docs say the calmest toast is evicted first in every layout.
- **0.114.0 (`consumer-asks-0.114.md`):**
  - `data-part` and `data-lp-*` appear on all components. Scope selectors under the component's marker.
  - Part types got renamed variants where the obvious name was taken: `TextHighlightPart`, `QuotaUiPart`, `ThemeStudioUiPart`.
  - Nuxt now auto-registers 10 components it had missed.
  - LpLogViewer `joinTraces` is on by default (stack traces fold). Gaps emit `gap-load`. `seq` lines that repeat are dropped. `origin: "input"` lines can be hidden.
- **0.115.0 unreleased (`consumer-asks-0.115.md`):**
  - Ctrl+Z undoes one word per press in all text fields.
  - `invalid` and `aria-invalid` were added on more controls.
  - LpTable `canSelect`.
  - The date pickers close about 180ms after a pick.
  - A full paperclip is `aria-disabled`, not `disabled`.
  - `maxFiles` is live, with `data-over` on chips over the limit.
  - With attachments, the LpTextarea counter moves into the frame.
  - Python tracebacks fold whole.
  - Rows without a time keep the time column.

## 3. Unreleased (0.115.0, on main after v0.114.0)

33 commits (`c642528`..`c7598ca`), 182 files, +7,435 / −1,074 (`src/`: 126 files, +4,453 / −890).

### Fields and forms
- `useTextHistory` (new, exported) gives every text field its own undo and redo history: one word per Ctrl/Cmd+Z, Ctrl+Shift+Z or Ctrl+Y to redo, and one step for each value the page writes. Restored values are dispatched as `input` events (`historyUndo`/`historyRedo`). It covers LpInput, LpTextarea and every field built on them, plus the number, tag, colour, palette, code, rename and signature fields (`991d7f6`).
- `invalid` prop added on LpSwitch, LpCheckbox, LpCheckboxGroup, LpRadioGroup, LpSegmented, LpSlider, LpRangeSlider, LpTreeSelect, LpCodeDisplay and LpRepeater. `aria-invalid` added where it was missing.
- LpDatePicker and LpDateRangePicker light the picked day for about 180ms before closing. LpRangeCalendar can drag-draw a new range inside an LpFrame.
- `draftKey` on LpInput, LpTextarea and LpRichEditor keeps the text across a reload (`useFormDraft`). Fix: a restored draft kept blocking later saves (`c5d5254`).
- `usePageGuard` accepts a vue-router `Router` as-is (`dc464ff`).

### Attachments (shared pipeline)
- LpTextarea `attachments` accepts paste, drop or pick (`v-model:files`) and shows chips with thumbnails. LpChatComposer's code was extracted into `useAttachments`, `attachmentKey` and `FileChips` (`66329fa`).
- `attachmentsPlace="inside"` puts the chips inside the field frame (`b600574`). Switching place, or removing a chip, animates (`chipLeave.ts`).
- A file chip is a Tab stop. It opens in LpLightbox, and its context menu offers open, edit (LpImageEditor; the edited copy replaces the original), copy, download and remove (`6ac04f3`, `FileChip.vue`).
- `FileRefusals` (moved out of LpDropzone) is now used by LpTextarea, LpChatComposer and the rich editor field. It adds `labels.fileRefusals`, `refusalLabels`, and the `refusals`/`refused` parts (`f70e3b5`).
- Over `maxFiles`, a file is now refused with `cause: "count"`. A full paperclip is `aria-disabled` with a tip naming the limit. `maxFiles` is reactive: chips over a lowered limit get `data-over`, and LpChatComposer holds send.

### Rich editor (`@leavepulse/ui/editor`)
- `LpRichEditor variant="field"` with `attachmentsPlugin` / `attachmentIds`: inline picture chips that sit in the line like a word (`590f910`, `src/editor/attachments.ts` 376 lines, `EditorAttachment.vue`). `RichEditorPart` is exported.
- Fix: the plugin keeps its storage raw, so pasting no longer throws (`storage.host is null`) (`5a8dca9`).

### Uploads
- `useUploadQueue({ chunked: { target } })` adds chunked, resumable uploads (`42e8de2`, new `src/composables/chunkedUpload.ts`, lazy-loaded):
  - 8 MiB chunks, each hashed with SHA-256, 4 sent in parallel, with retry and backoff.
  - The upload id is kept in `sessionStorage`, keyed by scope, path, size and `lastModified`.
  - `interrupted()` and `forget()`.
  - New types `ChunkedTarget`, `ChunkedUploadOptions`, …
  - `browserSessionStorage` exported.
- LpUploadList counts chunks, shows "Reconnecting", and tags a resumed upload (new `badge` part).

### LpFileTree
- `@drop-files` accepts files dragged from the desktop (`c7598ca`):
  - Only a drag carrying Files is taken.
  - `dropTarget(node)` can redirect the drop or refuse it (`null`).
  - Empty space means the top level.
  - A closed folder springs open after `DRAG_HOVER_OPEN_MS`.
  - Built on `useFileDrop`; the target mark is a data attribute.
- `applyFileTreeDelta(nodes, { added, removed, changed })` patches a listing with structural sharing. Rows added or removed animate (`listMotion` `rowIn`/`rowOut`; bursts over 40 land at once). Focus moves on when the focused row goes away. New types `FileTreeDelta` and `FileTreeDropFiles`.
- Perf (`590f910`): opening a big folder no longer stalls. Three causes were removed: a slider `:has` rule restyled the whole page, rows re-rendered on every batch, and context menus now mount on first open.
- Fix: the caller's class and attributes reach the root and the empty state (`205c4b2`).

### LpLogViewer and LpCodeBlock
- Python tracebacks fold whole: chained tracebacks, `^^^` markers, any exception class (`240e44b`).
- Raw ANSI lines are coloured without app parsing. Console green and yellow map to the success and warning tones (`b0161f6`).
- Rows without a `time` keep the time column (`fe7a9bd`).
- `gap.unavailable` says why a gap cannot load (no Load button, no `gap-load`) (`dc464ff`).
- LpCodeBlock highlights Java `.properties`.

### Keyboard
- `matchesCombo` is exported. Every key chord goes through it or `useHotkeys`, so letter shortcuts work on non-Latin layouts. The new CI script `scripts/check-keys.mjs` fails on hand-written letter-key comparisons.

### Motion
- Parts that a prop shows or hides now fold or fade instead of popping, across 26 components (LpCollapse, token fades) (`75c0938`).
- Prop switches ease (`eb117e2`):
  - LpStatus is one chip in both variants.
  - LpGauge tweens between semi and full.
  - LpPie re-sorts with the circle closed and its legend slides.
  - Disabled state fades kit-wide (`lp-state`, `lp-state-size`).
  - Field and button sizes ease.
- LpSkeletonMorph's skeleton blurs away. The loading pattern crossfades through it. A paused video bar holds its drawn position (`videoPlayhead`). A travelling tip has no empty frame (`21c9e4d`, `92f380e`). `growLine` is shared by the LpLink underline and the LpSplitPane divider.

### Smaller fixes
- LpActionFan uses LpTooltip for each button's name (`ui.tip`) and loads it lazily. Only one tip shows per button.
- LpSelectionActions sizes its pill including the border.
- LpContextMeter spreads over the field when over the window, and its legend folds.
- LpDropzone's link swap slides in.

### Preview (not shipped)
- Local pages from `preview/local/`, a re-ordered component page (example, behaviour, playground, API tabs, parts tab, on-this-page rail), and number-knob and playground-error fixes. Agent worktrees under `.claude/` are ignored by the Vite and Tailwind watchers.
- Not in the 0.115 migration note (additive only): chunked uploads, LpFileTree drops and delta, `draftKey`, `matchesCombo`, `attachmentsPlugin`.

### Late additions (after the changelog was written)

- `LpButton` no longer overwrites a caller's `aria-disabled` and `tabindex` with `undefined` (affected the full paperclips, LpPullToRefresh, LpPaletteTheme).
- Video: a pressed pause holds the seek bar where it was drawn while the picture eases to rest; play catches up at twice the speed (`videoPlayhead.stop/resume`).
- `FileChip` eases its width when its size line gives way to "Over the limit"; `FileChips` in a folding row no longer FLIP-moves (below → inside switch grew the field for a frame).
- LpLogViewer: an unloadable gap's reason uses LpTruncate (kit tip only when cut) instead of `title`.

- Rich editor field: pasting a picture no longer throws when the plugins sit in reactive state (`storage.host` is a function now); the browser fixture covers it.
- `docs/migrations/consumer-asks-0.115.md` now covers every 0.115 change.

- **Right-click menus everywhere** (with Shift+F10 / the menu key): every text field (`useFieldMenu`), then
  links and navigation, media and notifications, tables, code and charts, pickers, toggles, sliders and editors
  (about 75 components). Most load on the first right-click through one host (`useMenuHost` + `LazyMenu` in
  `src/composables/menuHost.ts`); shared builders in `menuItems.ts`, pure text helpers in `menuText.ts`. New props
  along the way: `pageSizes` (LpPagination), `closable` (LpTabs), `dismissible` (LpAlert), `v-model:current`
  (LpStepper), `v-model:playing` (LpWaveform), `defaultValue` (Reset on pickers), `jobMenu` (LpPipeline).
  Fix inside it: Vue skips a listener for an event stamped in the millisecond the listener was attached, so a
  lazily mounted menu opened on one first click in two; the host now hands the click over a frame later.
- Keyboard reach for menus on things with nothing to focus (avatar, card, short diff, terminal, bar list rows).
- `LpTextarea attachmentsPlace="inline"`: pictures in the text like words; a small lazily loaded editor field
  (~133 KB gzip, TipTap core only), the textarea's menu included.
- A comment at a template's root made six components fragments in dev (LpButton, LpTerminal, LpSplitButton,
  LpFileTreeNode, LpModal, LpScrollStrip), so `$el` missed the element; fixed.

### In progress

Nothing: every change is on `main`. The full browser suite passes on the dev server (963 passed, 3 skipped,
one known flaw: `v-hint` on an avatar or card with a menu, see `docs/flaws.md`). Not yet looked at by a person:
the review rounds for 0.115, including the menus.

## 4. Released versions (newest first)

### 0.114.0 (2026-12-02): 3 commits, 237 files, +12.4k / −2.3k
- **Added:** `ui` prop, `lpConfig({ ui })` key and `data-part` on all 210 drawing components. The 12 that draw nothing carry an `/* lp-ui: none */` note. `check:parts` runs in CI, and parts are listed in the preview and in `ai/llms-full.txt` (`59e84fb`).
- **Added:** LpRevealActions. The content slides or squeezes aside to uncover actions on the side the pointer entered from. Supports tiles or round buttons, hover or press, swipe, keys and a context menu.
- **Added (LpLogViewer):**
  - `joinTraces` folds Java, Node and Python stack traces (on by default).
  - `gap` lines with a Load button (`gap-load`).
  - Repeated `seq` lines are deduplicated.
  - `origin: "input"` lines get a › prompt and can be hidden (`v-model:hide-input`).
- **Fixed:** Nuxt auto-registers 10 components it had missed (LpActionFan, LpContextMeter, LpEmojiPicker, …).

### 0.113.1 – 0.113.4 (2026-12-01)
- **Fixed:**
  - The motion suite gets one retry on CI.
  - LpAppShell on a phone: a badge hanging off a header action no longer fades the strip.
  - The strip-fade mask applies only while the strip can scroll.
  - The jelly pill never leaves the bar, and lands at once under a stepped look (as does the sliding pill).
- **Docs:** the calmest toast is evicted first in every layout.

### 0.113.0 (2026-12-01): 25 commits, 188 files, +13.4k
- **Added:**
  - `--ease-spring` and the `lp-press` utility (springy press on buttons and similar controls).
  - The soft look (`softLook`) and the Paper and Paper Dark themes (`paperTheme`, `paperDarkTheme`).
  - LpButton and LpCard take `ui`.
- **Added:** `useSpring`.
- **Added:** LpToaster `layout="stack"`, with urgent toasts first and never evicted by calm news. LpImageCompare gets a soft divider.
- **Added:** LpImageAccordion and LpLiquidGlass.
- **Added ("bencho" rounds):**
  - New components: LpActionFan, LpContextMeter, LpLikeButton, LpThinkingTrace, LpSelectionActions and LpTimeScrubber (with wheel support).
  - `useJellyPill` / `usePillMode` (`pill="jelly"`) on LpSegmented, LpTabs and LpBottomNav.
  - LpOtpInput fuse animation.
  - Slider pill, rubber and wake effects.
  - Flying reactions.
  - Tooltips and hover cards travel between neighbours.
- **Added:** `useWheelValue`. Sliders, the range slider, the time field, image compare, the swipe deck, the video seek bar, the colour picker and the chart range selector take a wheel notch while focused and a sideways swipe on hover.
- **Changed:**
  - LpGhostInput streams words, and → takes one word.
  - LpFileTree: guide lines, indent 22, a gliding selection, batch mounting (`7644556`), and sweep-select via `usePaintSelect`.
  - LpSplitPane runs on a spring with resistance near its minimum.
  - LpChart bars: hover ring and regrow.
  - LpCheckbox and LpCopyButton micro-motion.
  - LpDropzone refusals.
- **Fixed:**
  - `KitLabels` is a type alias, so `lpConfig({ labels: ru })` type-checks.
  - LpKeys styles moved into the components layer.
  - The scroll strip never scrolls vertically.
  - LpSelectionActions repositions on a new selection.
  - LpTimeScrubber's readout rolls its digits.

### 0.112.0 (2026-12-01): 19 commits, 69 files, +2.8k
- **Added:**
  - `usePageGuard` (unsaved-changes guard; router optional).
  - LpEmojiPicker.
  - LpWaveform, with `audioLevels`, `decodeLevels` and `levelOf`.
  - LpShareBar.
- **Added (props):**
  - LpButton `icon` and `confirmLabel`.
  - LpDrawer `size="full"`.
  - LpModal `drawerBelow`.
  - LpQuota `goal`.
  - LpSwap `direction` and `axis`.
  - LpSplitButton `loading` and `type`.
  - Colour dots on options.
  - LpSegmented `ui` and per-option `tone`.
  - LpSection `tone="muted"`.
  - LpTabs `tablist`/`row` parts and `iconSize`.
  - LpSortableList `ui`.
  - LpCodeDisplay `label`, `hint` and `error`.
  - LpTable `emptyCell`, `update:loading` and an exposed `loading`.
  - LpDataList `monoLabels`.
  - LpDiff `sideLabels`.
  - `v-model:open` on the date pickers.
  - `usePolling().refresh({ throw: true })`.
  - A switch or checkbox `action` that returns `false` cancels.
  - `rowIn` and `rowOut` exported.
- **Added:** LpBarList share column, `#meta` and an unfolding tail.
- **Changed:** LpTable column filters can mean "nothing" (`TABLE_FILTER_NOTHING`).

### 0.111.0 (2026-12-01): 94 commits, 468 files, +47.1k / −7.8k (largest release)
- **Breaking:** LpAppShell `contentClass` and `asideClass` were replaced by `ui` (`8d5db6d`).
- **Added (frame):**
  - LpAppShell `layout` (sidebar / header-first / topbar), `side="right"`, `inset`, and the `#sidebar`, `#header`, `#header-start` and `#header-center` slots. Its grid is described in `src/components/shellLayout.ts`.
  - LpShell with LpShellHeader, LpShellSidebar, LpShellMain, LpShellAside and LpShellBottom.
  - LpSidebar `side`.
- **Added (parts):** `useUi`, `lpConfig({ ui })` and `look.ui`. The parts system started on LpModal, then spread to LpDrawer, LpToaster, LpCommandPalette, LpSelect, LpTable (`rowClass`, column classes, slots), LpTabs, menus, LpEmptyState, LpFormField, LpSection, LpAlert, LpInspector, LpBreadcrumbs, LpPagination, LpBottomNav, LpNotificationFeed and LpWindow.
- **Added (components):**
  - LpAvatarGroup, LpPasswordStrength, LpImageCompare, LpReactions and LpWheelPicker.
  - LpSortableList and LpSplitPane.
  - LpAgentStatus, LpChatComposer and LpGhostInput.
  - LpSoundToggle.
  - LpCarousel, LpRating and LpSignaturePad.
  - LpProgressiveBlur and `confetti()`.
  - LpSwipeDeck, LpPullToRefresh and LpChecklist.
  - LpImageTrail, LpRadialMenu, LpDynamicIsland, LpLiquidToggle and LpSkeletonMorph.
  - LpAccordion, LpTimeline, LpBanner, LpCheckboxGroup, LpButtonGroup and LpSplitButton.
  - LpBarList, LpCategoryBar, LpDelta, combo charts and sparkline bars.
  - LpUploadList (with `useUploadQueue`) and LpConsoleInput.
  - LpDiff and LpJsonView.
  - LpTreeSelect.
  - LpHeatmap and LpEventCalendar.
  - LpLocaleSelect.
  - LpMarquee, LpPattern, LpBentoGrid/LpBentoCard, LpDeviceFrame, LpHighlight, LpTerminal, LpAnimatedBeam, LpStickyScroll and LpMorphCard.
  - LpLiveRegion (with `useAnnounce`).
  - LpOverlayHost and LpApp (with `useOverlay`).
- **Added (composables):**
  - LpButton action feedback and `v-busy`.
  - `usePolling`, `useOnline`, `useDocumentVisible`, `useIdle` and `useDocumentTitle`.
  - `useFocusKeeper` and `focusAfter`.
  - `useFileDrop`.
  - `useSound` (synthesised packs: soft, glass, wood, minimal, retro; off by default; one sound per outcome).
- **Added:**
  - `useForm` takes a Standard Schema.
  - LpSelect groups, `load()`, `virtual` and `creatable`.
  - Locale packs `ru`, `pl`, `de` and `es` (with `KIT_LOCALES`, `defineLocale` and `extendLocale`).
  - Time on LpDateRangePicker.
  - `ai/` (`catalog.json`, `llms.txt`, `llms-full.txt`) and the `leavepulse-ui-mcp` MCP server (`ai/mcp.mjs`; new `bin`, and `ai` is in `files`).
- **Changed:**
  - LpTreeSelect is built on LpFileTree. LpConsoleInput is built on LpGhostInput. LpBanner is an LpAlert drawn as a strip. LpCheckboxGroup options are LpCheckbox.
  - Icon buttons are LpButton.
  - Shared rules for delta, tone/colour and number format (`toneColor`, `formatNumber`).
  - The overlay stack is global. LpSortableList glides through `useDragDrop`.
- **Fixed (audit series, `61200e2`…`e199bca`, plus keyboard and realm passes):**
  - Polling after unmount.
  - Upload queue stalls.
  - LpJsonView cycles and keyboard.
  - Overlay timing.
  - Radial menu keys.
  - Consumer class precedence.
  - RTL and stacking on decor components.
  - Sound context wake-up.
  - Tree select inside fields.
  - Components with a root menu keep one root element.
  - Escape and Tab handling.
  - Focus no longer falls to `<body>`.
  - Synthetic key events use the field's window.
  - Links in bento, bar list and checklist go through the router.
- **Perf:** the sound synthesiser loads on first use.

### 0.110.0 (2026-11-30)
- **Added:** LpButton `confirm="again" | "hold"` (`useConfirmPress`), LpSlideConfirm and `useActionFailure`.
- **Fixed:** LpHoverCard opens only on `:focus-visible` focus, and its trigger check is realm-safe (`isElement`).

### 0.109.0 – 0.109.2 (2026-11-25)
- **Added:** LpLogViewer keeps ANSI colours (`parseAnsi`, `LogLine.runs`). An LpBreadcrumbs crumb with `onSelect` is a button.
- **Fixed:** the LpDrawer resize grip no longer runs past the rounded corners. An editable LpCodeBlock that ends in a newline stays aligned.

### 0.108.0 (2026-11-25)
- **Added:** LpDrawer `fill` (the body is a flex column the full height of the drawer).

### 0.107.0 – 0.107.1 (2026-11-23/25)
- **Added:** `useDragDrop` `hold` (move after a held press; the strip stops scrolling).
- **Fixed:** LpScrollArea bordered corners. LpNumberFlow and LpPie never show "−0" on the first frame (`flightFraction`).

### 0.106.0 (2026-11-23)
- **Added:** LpTable `animateNextChange()` (exposed).
- **Fixed:** the LpTour hole uses a mask, so it stays sharp under rounded clipped ancestors, and it glides again. A strip leaves a press to an item that drags itself.

### 0.105.0 – 0.105.1 (2026-11-21/22)
- **Added:** LpTable `headerCase`, plus the `--lp-table-header-transform` and `--lp-table-header-tracking` tokens (`labelCase.ts`). LpTableOfContents `headingCase`.
- **Fixed:** the palette highlight follows the top of the list while streamed results land.

### 0.104.0 – 0.104.1 (2026-11-18/21)
- **Added:** `editorColors`. LpTable `groupOrder` (and `GroupOrder`). `cloneRaw` exported.
- **Changed (refactor, 0.104.1; public API unchanged):**
  - LpCommandPalette split into `palette*.ts`, PaletteRow, PalettePaneText and PaletteFooter (2092 → 1382 lines).
  - LpLogViewer split into `logFormat`, `logFreeze`, `logTail` and LogViewerToolbar (1578 → 886 lines).
  - LpChart split into `chartMotion`, `chartScales`, `chartInteraction`, `chartOverlays`, `chartBars`, `chartExport` and part components (1909 → 1002 lines).
  - `useHintSystem` split into `hintSignals`, `hintTips` and `hintRecords`.
  - LpButton reaches the palette and hints through hooks (`paletteAction.ts`), which shrank the bundle.
- **Fixed (mobile pass completion):**
  - `dvh` sheets.
  - The LayoutCanvas splitter on touch.
  - A 32px video seek bar on touch.
  - `enterkeyhint` on search fields.
  - More `lp-tap` targets.
  - LpTopologyCanvas `minZoom`, `maxZoom` and `zoomOnDoubleClick`.
  - A 24px touch band on the LpTable resize edge.
- **Fixed:** `useForm` `cloneRaw` deep-unwraps reactive values and refs; the JSON fallback was removed.
- **Chore:** `package-lock=false`; the npm lockfile was dropped (bun.lock only).

### 0.102.0 – 0.103.0 (2026-11-18)
- **Added (editor):**
  - Toolbar menus from plugins.
  - A styling plugin: font, size, text and background colour, alignment.
  - "Custom colour…" with recent picks, and `EditorMenuCustom`.
- **Added:** `iconPairs` builds a look's icon table for any iconify set.

### 0.101.0 (2026-11-17)
- **Added:**
  - Looks: a look sets the icon set, motion and default variants over any theme (`useLook`).
  - The pixel look as `@leavepulse/ui/look-pixel`, with pixelarticons and stepped motion.
  - Dither, contours, drift and vortex backdrops.
  - A grid loader and an ASCII progress bar.

### 0.100.0 – 0.100.12 (2026-11-16/17)
- **Added (editor):**
  - Triggers, mentions and comments (0.100.0).
  - Node-view helpers and the `Editor` type exported.
  - The `#peer` slot.
  - `useCollaboration` falls back to HTTP polling when the websocket cannot sync (0.100.9).
- **Added:** LpSkeleton waits 250ms before showing (`immediate` opts out) (0.100.12).
- **Fixed (editor):**
  - Syntax markers: baseline, shown only while focused, enter animation only on appear.
  - Image alignment glides (FLIP), with a realm-safe check.
  - Block handle placed per list item.
  - Presence avatars.
  - Tailwind `@source` now scans the editor.

### 0.99.0 – 0.99.1 (2026-11-16)
- **Added:** the `@leavepulse/ui/editor` entry with LpRichEditor (TipTap 3: plugins, markdown live preview, Yjs collaboration; new dependencies `@tiptap/*`, `yjs`, `y-websocket`, `y-indexeddb`, `y-protocols`). LpEditable `size="inherit"`.

### 0.98.0 – 0.98.4 (2026-11-14/16)
- **Added:**
  - `useDragDrop` sorted zones (`data-drop-sort`, a gap line, `{ before }`), nested-zone fallback, and items that are buttons.
  - `useAppUpdate` `fadeIn`.
- **Fixed:**
  - The source zone is matched by key.
  - A clipped hover card scrolls in LpScrollArea.
  - The palette highlight skips disabled rows.

### 0.97.0 – 0.97.1 (2026-11-14)
- **Added:** `useDragDrop`: `data-drag-key` items, `data-drop-zone` zones, a ghost, auto-scroll, Escape to cancel, and touch hold.
- **Changed:** `usePaintSelect` and `useDragDrop` share one press-to-sweep core, and drops ease into place.

### 0.96.0 – 0.96.3 (2026-11-13/14)
- **Breaking:** LpShift's slot no longer carries `resizing` (`7117c12`). Shift classes are applied from script.
- **Fixed:**
  - The tooltip trigger state moved to `data-tooltip-state`.
  - A hint note over a drawer no longer closes it.
  - LpContextMenu emits `update:open`.
  - Tour and scroll bring in a tall element by its start, and a tour re-finds a replaced target.

### 0.95.0 – 0.95.2 (2026-11-13)
- **Perf:**
  - LpTable lands big row changes at once.
  - LpTooltip mounts reka lazily.
  - `useShift` batches its first read.
  - LpPageScrollbar and LpScrollArea measure after layout.
  - Added a `tablePerf` browser scenario (`LP_PERF=1`).
- **Added:** `rowWindow` is public. `useAppUpdate` fades a visible reload.

### 0.94.0 – 0.94.1 (2026-11-13)
- **Added:**
  - `useAppUpdate` (reload open tabs onto a new build at a safe moment).
  - `useGesture`, `createGesture` and the pure `gesture.ts` maths. LpDrawer side drawers, LpMapPicker, LpVideoTrim, `useZoomPan`, and the LpTooltip and LpHoverCard hold moved onto it.
  - LpScrollStrip and `useScrollStrip` (a wheel maps to sideways scroll, mouse drag, edge fades, prev/next buttons), used by LpTabs, the LpAppShell rows and the LpLightbox filmstrip.
- **Fixed:**
  - LpSidebar loading skeleton.
  - The selected tab is scrolled into view.

### 0.93.0 – 0.93.3 (2026-11-12/13)
- **Added:** LpInfraNode `status` (any `StatusKind`).
- **Fixed:**
  - LpChart's last x label overlapped the one before it.
  - LpTable expandable rows open in list and card layouts, and the count reads "Rows: N".
  - LpMediaGallery thumbnail fallback and `broken`.
- **CI:** publish skips suites when the release differs from a green parent only in version.

### 0.92.0 – 0.92.1 (2026-11-12)
- **Added:** `TableColumn.list` (how a column reads in a list line); dots only between facts that are present.
- **Fixed:** block cells in list lines are no longer clipped.

### 0.91.0 (2026-11-12)
- **Changed:** a hidden palette command surfaces only when the query names it (`revealOn`).

### 0.90.0 (2026-11-12)
- **Added:** the Nuxt `icons` option registers any installed iconify set.

### 0.89.0 – 0.89.1 (2026-11-12)
- **Added:** an LpTable `#line` slot.
- **Fixed:** tests restore `window` (theme server test isolation).

### 0.88.0 (2026-11-12): phone pass
- **Fixed:**
  - LpCommandPalette is a full-screen sheet on touch, and a long press opens row actions.
  - `useReveal` is SSR-consistent.
  - 16px entry text on touch.
  - Panels fit the viewport (`PANEL_FIT`).
  - Combobox lists shrink to the room available.
  - Safe-area insets.
  - Tooltip press-and-hold (`useTouchHold`).
  - Filter "Only" buttons visible on touch.
  - `lp-tap` 40px targets.
  - LpLightbox and LpImageEditor `touch-action`.
  - Long unbroken strings wrap.
  - The slider hit area.

### 0.87.0 – 0.87.1 (2026-11-12)
- **Added:**
  - LpTable `layout` (`table` / `cards` / `list`), `layouts`, `layoutBelow`, `#card` and `variant="plain"`.
  - Menus get `selected` items (menuitemradio).
- **Fixed:** the layout switch steps aside when a list is forced.

### 0.86.0 – 0.86.2 (2026-11-12)
- **Added:** an LpTable `#toolbar` slot (one bar together with export). `useClipboard` `toast: true` uses the kit's labels.
- **Fixed:** LpTable eases its height when it loses rows (always inside LpShift). `.lp-skeleton-item` gets a default background.
- **Docs:** the README was reorganised and gained a generated catalogue (`gen:readme`).

### 0.85.0 – 0.85.2 (2026-11-12; includes the untagged 0.84.0)
- **Added:**
  - The Ukrainian pack `uk`, with `KitLabels` / `FullLabels` (0.84).
  - LpVideoCompress with `transcodeVideo`, `probeVideo`, `canTranscodeVideo`, `estimateTranscodedBytes`, `bitrateForHeight` and `transcodedName` (new dependency `mediabunny`, lazy-loaded).
- **Fixed:**
  - Nuxt `defaultTheme` typing.
  - LpVideoCompress sizes follow the locale.
  - A fitted LpVideoPlayer in full screen is no longer black.

### 0.83.0 – 0.83.1 (2026-11-09/11)
- **Added:**
  - LpVideoPlayer and `useVideoMedia`.
  - Video items in LpLightbox and LpMediaGallery (`isVideoItem`).
  - LpVideoTrim reworked on shared video parts.
  - LpDropdownMenu emits `update:open`.
  - `formatClipTime` fixed mode.
- **Fixed:** `./dist/*` export types for Nuxt (`e08f256`). 0.83.1 no longer declares the unused `mediabunny`.

### 0.82.0 (2026-11-08)
- **Added:** LpVideoTrim (`v-model:range`, `v-model:region`, a filmstrip timeline, zoom). `zoomSpan` and `shiftSpan` are shared with LpChart.

### 0.81.0 (2026-11-08)
- **Changed:** LpPageScrollbar is drawn for any fine pointer.
- **Fixed:**
  - Closing an overlay and navigating in the same tick (`overlayHistory`).
  - Palette options get an `aria-label`.

### 0.80.0 – 0.80.1 (2026-11-08)
- **Added:** LpCommandPalette fetchers may return `AsyncIterable<Command[]>` (streamed batches, a progress bar, partial-failure Retry).
- **Fixed:** LpRelativeTime short form in `ru`.

### 0.79.0 (2026-11-07)
- **Added:** LpNotificationFeed (actions, outcomes, actor, read/unread, tabs, Load more). The bell is that feed in a popover, and it opens reliably again.

### 0.78.0 – 0.78.3 (2026-11-07): 39 commits, foundation release
- **Added:**
  - LpAppShell header collapse, back-to-top, density, page transitions, safe areas and adaptive nav. The document scrolls by default (`scroll="region"` for the old behaviour). `--lp-shell-top` and `--lp-shell-bottom`.
  - LpPageScrollbar.
  - LpTable: column resize, pinning, virtual rows, multi-sort, grouping, selection tokens, presets, inline editing and row expansion.
  - LpLogViewer: regex, sources, time range, inspector (LpLogInspector), grouping and trace links.
  - LpFileTree: search, filter, breadcrumb, virtual rows, lazy loading, drag and drop, multi-select and rename.
  - LpChart: downsampling, range selector, zoom, bands, annotations, sync (`useChartSync`).
  - LpTopologyCanvas: metrics, search, paths, groups, diffs, timeline, auto layout, export and clustering (`topologyGraph.ts`).
  - `useWorkspaces`, LpWorkspaceSwitcher, LpInspector, LpWindow (`useWindowLayer`) and `useCommands`.
  - `useLinkedView`.
  - `lpPropCheck` (a development-time unknown-attribute warning; installed by the Nuxt module in dev).
  - LpNumberField leading icon.
  - LpStat `tone` and `size`.
  - `error` on every field (0.78.2).
- **Changed:** shared helpers for drags, clamping, roving focus and more. Every component works in the window it renders in (LpFrame realm safety).
- **Fixed:**
  - Theme, motion and icons: tokens read from the element's document; the theme singleton is per request on the server.
  - SSR: LpTour, LpImageEditor and LpScramble.
  - Composables: drafts, persisted values, the close guard, scroll memory, and overlay history timeouts.
  - Fields: `aria-describedby` merge, IME masking, LpCheckbox `v-model:indeterminate`.
  - Overlays: autofocus, touch hold, drawer drags, lightbox.
  - Palette: safe href schemes, iframe support.
  - LpContextMenu, LpTooltip and LpHoverCard hand attributes on to their trigger.

## 5. New components and composables since 0.77.3

The data comes from comparing the `Lp*.vue` files and the `src/index.ts` exports at `46a2712` and at HEAD. The version is the first tag that contains the commit adding the file.

### Components (83)

| Component | Since | Purpose |
|---|---|---|
| LpAccordion | 0.111.0 | Collapsible sections |
| LpActionFan | 0.113.0 | Card actions fanning out of a corner on springs |
| LpAgentStatus | 0.111.0 | AI assistant state orb + status line |
| LpAnimatedBeam | 0.111.0 | Animated connector beam between elements (landing) |
| LpApp | 0.111.0 | One tag mounting config, tooltips, toaster, confirm and overlay hosts |
| LpAvatarGroup | 0.111.0 | Overlapping avatars with +N |
| LpBanner | 0.111.0 | Strip-style alert |
| LpBarList | 0.111.0 | Ranked horizontal bar list |
| LpBentoCard | 0.111.0 | Bento grid card |
| LpBentoGrid | 0.111.0 | Bento layout grid |
| LpButtonGroup | 0.111.0 | Joined buttons |
| LpCarousel | 0.111.0 | Scroll-snap carousel with autoplay |
| LpCategoryBar | 0.111.0 | Segmented category bar |
| LpChatComposer | 0.111.0 | Chat input with files, send/stop |
| LpCheckboxGroup | 0.111.0 | Labelled group of LpCheckbox |
| LpChecklist | 0.111.0 | Task checklist with progress |
| LpConsoleInput | 0.111.0 | Command line under a console (on LpGhostInput) |
| LpContextMeter | 0.113.0 | LLM context window usage as dots |
| LpDelta | 0.111.0 | Signed change figure with tone |
| LpDeviceFrame | 0.111.0 | Phone/browser frame mockup |
| LpDiff | 0.111.0 | Text/line diff view |
| LpDynamicIsland | 0.111.0 | Morphing status pill |
| LpEmojiPicker | 0.112.0 | Emoji sets, search, keyboard grid |
| LpEventCalendar | 0.111.0 | Month calendar with events |
| LpGhostInput | 0.111.0 | Input with streamed inline suggestion |
| LpHeatmap | 0.111.0 | Calendar/grid heatmap |
| LpHighlight | 0.111.0 | Highlighted text span (landing) |
| LpImageAccordion | 0.113.0 | Row of pictures widening under the pointer |
| LpImageCompare | 0.111.0 | Before/after divider |
| LpImageTrail | 0.111.0 | Images trailing the pointer |
| LpInspector | 0.78.0 | Side inspector panel |
| LpJsonView | 0.111.0 | Foldable JSON tree |
| LpLikeButton | 0.113.0 | Animated like with rolling count |
| LpLiquidGlass | 0.113.0 | Refracting glass pane |
| LpLiquidToggle | 0.111.0 | Liquid-style switch |
| LpLiveRegion | 0.111.0 | Screen-reader announcer host |
| LpLocaleSelect | 0.111.0 | Language picker |
| LpLogInspector | 0.78.0 | Log entry inspector (LpLogViewer) |
| LpMarquee | 0.111.0 | Scrolling marquee |
| LpMorphCard | 0.111.0 | Card morphing into a detail view |
| LpNotificationFeed | 0.79.0 | Notification feed (also inside the bell) |
| LpOverlayHost | 0.111.0 | Host for useOverlay-opened overlays |
| LpPageScrollbar | 0.78.1 | Kit overlay scrollbar for the document |
| LpPasswordStrength | 0.111.0 | Password strength meter + rules |
| LpPattern | 0.111.0 | Background patterns |
| LpProgressiveBlur | 0.111.0 | Edge progressive blur |
| LpPullToRefresh | 0.111.0 | Pull-to-refresh container |
| LpRadialMenu | 0.111.0 | Radial menu |
| LpRating | 0.111.0 | Star rating |
| LpReactions | 0.111.0 | Emoji reaction pills |
| LpRevealActions | 0.114.0 | Content slides aside to reveal actions |
| LpRichEditor | 0.99.0 | Block editor (@leavepulse/ui/editor) |
| LpScrollStrip | 0.94.0 | Sideways row reachable by mouse |
| LpSelectionActions | 0.113.0 | Pill of actions under selected text |
| LpShareBar | 0.112.0 | Whole-in-parts bar |
| LpShell | 0.111.0 | Composable app frame grid |
| LpShellAside | 0.111.0 | LpShell area part |
| LpShellBottom | 0.111.0 | LpShell area part |
| LpShellHeader | 0.111.0 | LpShell area part |
| LpShellMain | 0.111.0 | LpShell area part |
| LpShellSidebar | 0.111.0 | LpShell area part |
| LpSignaturePad | 0.111.0 | Signature capture (PNG/SVG, typed) |
| LpSkeletonMorph | 0.111.0 | Skeleton crossfading into content |
| LpSlideConfirm | 0.110.0 | Slide-to-confirm control |
| LpSortableList | 0.111.0 | Drag/keyboard-sortable list |
| LpSoundToggle | 0.111.0 | Interface sound switch + panel |
| LpSplitButton | 0.111.0 | Button with menu half |
| LpSplitPane | 0.111.0 | Resizable, collapsible two-pane split |
| LpStickyScroll | 0.111.0 | Sticky scroll storytelling |
| LpSwipeDeck | 0.111.0 | Swipeable card deck |
| LpTerminal | 0.111.0 | Terminal mockup (landing) |
| LpThinkingTrace | 0.113.0 | AI reasoning steps folding to a summary |
| LpTimeScrubber | 0.113.0 | Ruler time scrubber with fling |
| LpTimeline | 0.111.0 | Vertical timeline |
| LpTreeSelect | 0.111.0 | Tree picker (LpFileTree in a popover) |
| LpUploadList | 0.111.0 | Upload rows for useUploadQueue |
| LpVideoCompress | 0.85.0 | In-browser trim + transcode before upload |
| LpVideoPlayer | 0.83.0 | Video player with kit controls |
| LpVideoTrim | 0.82.0 | Pick a time range / region of a video |
| LpWaveform | 0.112.0 | Voice-message waveform bars |
| LpWheelPicker | 0.111.0 | Drum/wheel picker |
| LpWindow | 0.78.0 | Floating window |
| LpWorkspaceSwitcher | 0.78.0 | Workspace switcher |

The table counts LpShell and its five parts separately. LpLogInspector and LpPageScrollbar are exported; LpRichEditor lives only in the `./editor` entry. Internal parts added but not exported include `FileChip`, `FileChips`, `FileRefusals`, `PaletteRow`, `LogViewerToolbar`, `ChartLegend`/`ChartTooltip`/`ChartSkeleton`/`ChartDataTable` and `WindowBar` (the `Editor*` views are internal to the editor).

### Composables (33)

| Composable | Since | Purpose |
|---|---|---|
| useLinkedView | 0.78.0 | Shared selection and time window across table, topology, log, chart and pipeline |
| useWorkspaces | 0.78.0 | Workspaces (`src/layout/useWorkspaces.ts`) |
| useCommands | 0.78.0 | Command registry |
| useWindowLayer | 0.78.0 | Floating window stacking (`windowing.ts`) |
| useChartSync | 0.78.0 | Chart sync groups |
| useVideoMedia | 0.83.0 | Shared video element state (volume and rate remembered) |
| useAppUpdate | 0.94.0 | Reload tabs onto a new build at a safe moment |
| useGesture | 0.94.0 | One engine for drag, swipe, pinch and long press |
| useScrollStrip | 0.94.0 | Mouse-reachable sideways scrolling |
| useDragDrop | 0.97.0 | Drag items between zones, sorted zones, hold |
| useLook | 0.101.0 | Active look (icons, motion, variants) |
| useConfirmPress | 0.110.0 | Confirm-again and hold-to-confirm logic |
| useActionFailure | 0.110.0 | Report an action failure (`error` event or toast) |
| useUi | 0.111.0 | Per-part class merging |
| useOverlay | 0.111.0 | Open an overlay from code and await its result |
| useAnnounce | 0.111.0 | Screen-reader announcements |
| useFocusKeeper | 0.111.0 | Keep focus off `<body>` when a control goes away |
| useFileDrop | 0.111.0 | File drop and paste handling |
| usePolling | 0.111.0 | Polling with pause and backoff |
| useOnline / useDocumentVisible / useIdle / useDocumentTitle / useEnvironment | 0.111.0 | Environment state |
| useSound | 0.111.0 | Interface sounds |
| useUploadQueue | 0.111.0 | Upload queue (chunked uploads unreleased) |
| usePageGuard | 0.112.0 | Unsaved-changes guard |
| useSpring | 0.113.0 | Spring-driven value |
| useJellyPill / usePillMode | 0.113.0 | Jelly selection pill |
| useWheelValue | 0.113.0 | Wheel and sideways swipe on value controls |
| useTextHistory | unreleased | Per-field undo and redo |
| useAttachments | unreleased | Shared attachment model (LpTextarea, LpChatComposer) |

Notable non-`use` exports:
- `lpPropCheck`, `confetti`, `vBusy`, `rowWindow`, `rowIn`/`rowOut`, `cloneRaw`, `parseAnsi`, `matchesCombo`, `applyFileTreeDelta`.
- `transcodeVideo` and its helpers.
- Locale packs `uk`, `ru`, `pl`, `de`, `es`, with `defineLocale`/`extendLocale`.
- `softLook`, `paperTheme`/`paperDarkTheme`, `iconPairs`, `audioLevels`, `passwordStrength`, `formatNumber`, `toneColor`, `shellLayout`.
- New package entries: `./editor` and `./look-pixel`. New `bin`: `leavepulse-ui-mcp`.

## 6. Infrastructure, tests and tooling

- **CI (`.github/workflows/ci.yml`) runs these steps in order:**
  - typecheck the library, the preview and tests, and the Nuxt module (`tsconfig.nuxt.json`);
  - `bun test`;
  - Chromium browser tests;
  - build;
  - `check:ssr`, `check:consumer`, `check:size`, `check:parts`, `check:keys` and `check:pack`.
- **New scripts:**
  - `check-ssr.mjs` renders every component on the server.
  - `check-consumer.mjs` type-checks a consumer against the packed tarball.
  - `check-size.mjs` holds gzip budgets for import scenarios (initial chunks only).
  - `check-parts.mjs` requires a `ui` prop and `data-part`, or an `lp-ui: none` note.
  - `check-keys.mjs` bans hand-compared letter keys.
  - `check-pack.mjs` now also resolves both `./dist/*` spellings to `.vue.d.ts`.
  - `gen-llms.mjs` generates `ai/*`.
  - `gen-pixel-look.mjs`.
  - `readme-catalogue.mjs` (`gen:readme`).
  - `uiParts.mjs`.
- **Workflows:**
  - New `cross-browser.yml` runs a nightly Firefox and WebKit pass (currently red; see section 7).
  - `publish.yml` skips the suites when ci passed on the parent and only the version changed, and runs `gen:meta` and `gen:ai` before publishing.
- **Tests:** unit files 52 → 110 (+58), Playwright specs 11 → 103 (+92; `tests/browser`, +17.7k lines). The browser fixtures:
  - fail on a console error, on Vue "cannot be animated" warnings and on an `lpPropCheck` report;
  - run axe over the fixtures;
  - include a realm sweep. A source test fails on global `document`, observer or `instanceof` usage (`0667ee4`).
  - The perf scenario `tablePerf` runs with `LP_PERF=1`.
  - The motion suite gets one retry on CI.
- **Preview:**
  - One file per entry (`preview/playground/entries/<section>/<id>.ts`, `sections.json`).
  - Regenerated `meta.json` API tables.
  - A look, sound and theme picker in the header.
  - Local pages from `preview/local/` (git-ignored).
  - A reorganised component page.
- **Packaging:**
  - `ai` added to `files`.
  - `package-lock=false` (bun.lock is authoritative).
  - New runtime dependencies: `@tiptap/*` 3.32.2, `yjs`/`y-*`, `@floating-ui/dom`, `mediabunny` (lazy-loaded).
  - New dev dependencies: `@axe-core/playwright`, `@nuxt/kit`/`@nuxt/schema`, pixelarticons.

## 7. Known open issues (from `docs/flaws.md`)

- **LpVideoPlayer:** a height cap without `fit` cuts the controls off.
- **Overlay history:** Forward onto an overlay entry is a router visit, so guards and `afterEach` run again.
- **Flaky browser tests:** `shift.pw.ts` (header action ghost position), `patterns.pw.ts` (loading example geometry) and `palette.pw.ts` (two debounced-async tests).
- **LpTopologyCanvas gaps:**
  - LpWaypointEdge does not declare Vue Flow's edge props.
  - Lanes swallow the pointer.
  - No node or edge context menu.
  - Search cannot be controlled.
  - Neighbour highlight cannot be cleared from outside.
  - `layeredLayout` does not route around nodes, and labels overlap.
- **Nightly cross-browser run is red:** about 45 WebKit and about 12 Firefox failures, mostly the ResizeObserver loop message. The fix is to ignore it in `tests/browser/fixtures.ts`.
- **Phone pass leftovers:** the table filter funnel is 20px. Nothing has been tried on a real device.
- **Gestures:** sheets (vaul) and toast swipe (reka) are not on the gesture engine. The hold-then-drag logic is duplicated in LpRangeCalendar and `usePaintSelect`. Touch pointer capture is deliberately not taken. WebKit has not been run locally for gestures.
- **Scroll strips:** the LpAppShell header actions have no edge buttons. A snapping scroll strip's wheel uses the browser's smooth `scrollBy`.
- **Ideas (not bugs):**
  - A context switcher in the rail header.
  - Reorder pins by dragging.
  - `useAttention`.
  - `LpVirtualList` (only `rowWindow` exists; LpSelect has `virtual` but there is no general list).

## 8. Where to look in review (highest risk)

1. **LpFileTree: perf-sensitive and heavily changed** (+1,013 lines, plus unreleased drops and deltas). Look at:
   - batched mounting;
   - the gliding selection element;
   - `applyFileTreeDelta` structural sharing and its rowIn/rowOut motion;
   - focus hand-off when rows are removed;
   - the desktop-drop target marking through a data attribute;
   - the move of `treeitem` onto the row.
   Files: `src/components/LpFileTree.vue`, `LpFileTreeNode.vue`, `fileTree.ts`, `src/composables/listMotion.ts`, `usePaintSelect.ts`.
2. **Chunked resumable uploads (unreleased, new code):**
   - the resume key in `sessionStorage`;
   - SHA-256 hashing;
   - 4-way concurrency, retry with backoff, abort and `forget`;
   - lazy import.
   Files: `src/composables/chunkedUpload.ts`, `useUploadQueue.ts`, `usePersisted.ts` (`browserSessionStorage`), `LpUploadList.vue`, `tests/chunkedUpload.test.ts`.
3. **Attachments pipeline (unreleased):** shared state across three hosts, live `maxFiles`, the over-limit state, and refusals. Files: `src/composables/useAttachments.ts`, `useFileDrop.ts`, `src/components/FileChips.vue`, `FileChip.vue`, `FileRefusals.vue`, `chipLeave.ts`, `LpTextarea.vue`, `LpChatComposer.vue`, `LpDropzone.vue`.
4. **Rich editor:** a TipTap/ProseMirror integration with Yjs collaboration and an HTTP polling fallback. Unreleased: the inline attachment node, whose raw-storage fix was needed. Files: `src/editor/LpRichEditor.vue` (1.2k lines), `attachments.ts`, `collaboration.ts`, `markdown.ts`, `mentions.ts`, `comments.ts`.
5. **Undo history (unreleased):** intercepts `beforeinput` and dispatches synthetic `input` events in every text field. Check how it interacts with masks, IME, v-model and the browser's own undo. Files: `src/composables/useTextHistory.ts`, `LpInput.vue`, `LpNumberField.vue`, `useFormDraft.ts` (`draftKey`).
6. **Key handling across layouts:** `matchesCombo` in `src/composables/useHotkeys.ts` and the `scripts/check-keys.mjs` rules (58 files touched in `590f910`).
7. **Parts system on 210 components:** class merge order (kit < `look.ui` < `lpConfig` < instance `ui` < `class`), and where `class` and attributes now land. Files: `src/composables/useUi.ts`, `scripts/check-parts.mjs`, `scripts/uiParts.mjs`, LpModal, LpDrawer and LpCommandPalette (attribute forwarding).
8. **LpAppShell and LpShell grid rewrite:** document versus region scrolling, sticky offsets, `--lp-shell-top`/`--lp-shell-bottom`, LpPageScrollbar. Files: `src/components/LpAppShell.vue`, `shellLayout.ts`, `LpShell*.vue`, `LpSidebar.vue`, `LpPageScrollbar.vue`, `scrollbar.ts`.
9. **Motion system:** spring easing, `useSpring`, the jelly pill, LpCollapse folds on 26 components, LpShift class handling from script (renders) and stepped and reduced-motion branches. Files: `src/composables/useSpring.ts`, `useJellyPill.ts`, `useShift.ts`, `LpShift.vue`, `LpCollapse.vue`, `src/tokens/*.css`, `src/looks/`.
10. **LpTable** (+1.4k lines): layouts, virtual rows, the big-change fast path (`rowChanges`, more than 12 rows), the `TABLE_FILTER_NOTHING` filter semantics and `canSelect` with select-all. File: `src/components/LpTable.vue` and its helpers.
11. **Gesture and drag engines:** pointer capture, slop and hold, click swallowing, and velocity. Files: `src/composables/useGesture.ts`, `gesture.ts`, `useDragDrop.ts`, `usePaintSelect.ts`, `useScrollStrip.ts`, `useWheelValue.ts` (page versus control wheel ownership).
12. **LpTooltip lazy mount and travel:** reka internals reached through the root context, and `data-tooltip-state`. File: `src/components/LpTooltip.vue`; also LpHoverCard.
13. **LpLogViewer parsing:** stack trace folding heuristics (Java, Node, Python), ANSI runs, gaps and `seq` dedup. Files: `src/components/logFormat.ts`, `logTools.ts`, `ansi.ts`, `logTail.ts`, `LpLogViewer.vue`.
14. **Overlay history and page guard:** history.go steps racing pushState, and the router mute. Files: `src/composables/overlayHistory.ts`, `useOverlayHistory.ts`, `usePageGuard.ts`, `src/components/overlay.ts` (global stack).
15. **Video and in-browser transcode:** WebCodecs, abort handling and memory. Files: `src/composables/videoTranscode.ts`, `useVideoMedia.ts`, `LpVideoPlayer.vue`, `LpVideoTrim.vue`, `LpVideoCompress.vue`. Also the sound engine (`src/sound/`, Web Audio context lifecycle).
16. **Right-click menu host (new, touches ~75 components):** the lazy host and its first-click hand-over
   (`menuOpener.onReady`), `yields` / `MENU_AROUND` (an inner component leaving the click to a row's menu), focus
   return after Shift+F10, Toaster's "Keep open" (it pokes reka's viewport pause events), cross-origin Download
   (fetch to a blob). Files: `src/composables/menuHost.ts`, `menuRoot.ts`, `fieldMenuHost.ts`, `useFieldMenu.ts`,
   `src/components/LazyMenu.vue`, `menuItems.ts`, `menuText.ts`, `LpToaster.vue`, `LpTable.vue` (row menus).

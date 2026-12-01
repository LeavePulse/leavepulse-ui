# Behaviour to check in 0.112.0

No API was removed. A few things behave differently; each is worth a look in
an app that uses them.

## Table column filters can say "nothing"

A column whose values are all unticked used to mean "no filter" (every row
shown). It now means **no row**, and is stored as a marker,
`TABLE_FILTER_NOTHING` (`"__lp_nothing__"`), in that column's hidden list:

- the funnel's None, `showOnly(values, [])`, `hideAllValues()`, an
  `invertHidden()` that hides everything, and unticking the last value all
  produce it; ticking any value turns it back into a plain hidden list;
- `v-model:filters` and a persisted filter may hold the marker; a `load`
  server receives it in `hidden` and in the new `query.nothing` (a column
  list). A server doing `NOT IN (hidden)` keeps working: no row matches;
- the chip reads "Status: none".

Filters saved before 0.112 carry no marker and behave as they did. Code that
treats an empty hidden list as "everything hidden" should use
`showsNothing(hidden)` instead.

## Smaller changes

- **LpBarList:** the "+N more" line is a button that unfolds the tail (one
  more Tab stop). The value column fits its text instead of a fixed 4rem.
- **LpTabs:** `variant="contained"`'s padding moved from the strip's content
  to the new `row` part; `ui.list` no longer sets it. The tablist element is
  the `tablist` part.
- **LpSortableList:** rows are a TransitionGroup with the row menu inside each
  row; a selector that relied on the menu wrapping the `<li>` should target
  `[data-part="row"]`.
- **LpEmojiPicker in LpReactions:** the reaction grid is LpEmojiPicker; its
  buttons are 36px squares as before.
- **Fields:** a control that wraps itself in its own LpFormField (it got a
  `label`) is named by that label through `aria-labelledby` (LpCheckboxGroup
  was unnamed). A test looking a group up by its label now finds it.
- **LpButton:** inside an LpTooltip, a `confirm="hold"` or `hotkey` button no
  longer sets a native `title` (it showed a second tooltip).
- **LpPullToRefresh, LpRadioGroup, focus:** see 0.111's notes; unchanged.

## New

`usePageGuard`, LpEmojiPicker, LpWaveform (`audioLevels`, `decodeLevels`,
`levelOf`), LpShareBar; `icon` on LpButton; `size="full"` on LpDrawer;
`drawerBelow` on LpModal; `goal` on LpQuota; `direction`/`axis` on LpSwap;
`confirmLabel` on LpButton; `loading`/`type` on LpSplitButton; `color` dots
on options; LpSegmented `ui` and per-option `tone`; LpSection `tone="muted"`;
LpTabs `tablist`/`row` parts and `iconSize`; LpSortableList `ui`; LpCodeDisplay
`label`/`hint`/`error`; LpTable `emptyCell`, `update:loading`, exposed
`loading`; LpDataList `monoLabels`; LpDiff `sideLabels`; `v-model:open` on
the date pickers; `refresh({ throw: true })` on usePolling; a switch
`action` that returns `false` cancels quietly; `rowIn`/`rowOut` exported.

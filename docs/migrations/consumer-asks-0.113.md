# Behaviour to check in 0.113.0

No API was removed. New pieces (LpImageAccordion, LpLiquidGlass, LpActionFan,
LpContextMeter, LpLikeButton, LpThinkingTrace, LpSelectionActions,
LpTimeScrubber, `useSpring`, `useWheelValue`, the soft look) are additive. A
few existing components behave differently; each is worth a look in an app
that uses them.

## Defaults that changed

- **LpGhostInput:** the suggestion is asked for after a 500ms pause (was
  200; `debounce`) and streams in word by word (`stream`, 45ms; 0 shows it
  whole). **→ at the end now takes one word**; `arrow="all"` restores taking
  the whole suggestion. Tab still takes all of it. Clicking a grey word takes
  up to it. Grey words are `[data-lp-ghost-word]` spans.
- **Tooltips and hover cards travel:** inside an LpTooltipProvider (LpApp has
  one), once a tip is open, moving to a neighbour moves the open tip to it on
  a spring instead of closing and reopening; a neighbouring hover card opens
  without its delay. `:travel="false"` on the provider turns it off.
- **Toasts (`useToast`):** when too many are open, the calmest one goes
  first (error > warning > the rest), in every layout; it used to be the
  oldest. In `layout="stack"` an error or warning also stays in front of
  calmer toasts (`stackOrder="newest"` for plain newest-first).
- **LpFileTree:** indent is 22px (was 14; `indent`). The selected row is under
  one gliding highlight element instead of painting its own background (extra
  picks in `multiple` still do). A folder with more than 40 children mounts
  the rest over the next frames: a test counting rows right after opening
  should wait for them. Rows mount no context menu when no node has `menu`.

## Things now on by default

- **The wheel on value controls** (LpSlider, LpRangeSlider, LpTimeField,
  LpImageCompare, LpSwipeDeck, the video seek bar, LpColorPicker's area and
  rails, ChartRangeSelector, LpTimeScrubber): a sideways swipe or
  Shift+wheel moves the value on hover; a mouse notch steps it only while the
  control is focused; at either end, or when disabled, the page scrolls on.
  Ctrl+wheel is never taken. LpTimeField has `disableWheelChange` and
  `invertWheelChange`, named like LpNumberField's.
- **LpDropzone** shows a refused file (too big, wrong type) as a chip that
  shakes and drops out, with the reason announced (`refusals`, default true).
  The `rejected` event fires as before.

## Markup that changed

- **LpCheckbox:** the tick is drawn inline (no reka `CheckboxIndicator`, no
  LpIcon inside); ticking fills from the centre, swells once and draws the
  tick.
- **LpCopyButton:** the icon is one drawn glyph whose pages merge into a tick,
  not a swap between two icons. `sheen` runs a highlight across the copied
  field.
- **LpUploadList:** rows are chips filled by their progress; the separate
  LpProgress bar is gone.
- **LpSplitPane:** the pane's width runs on a spring (no CSS `flex-basis`
  transition); a fold lands shut without a bounce. The root carries
  `data-collapsed` and, while held near the minimum, `data-resisting`. Shut,
  the divider's hairline is transparent.
- **LpChart (bars):** the hovered column gets a ring and the others mix toward
  the surface (a `fill` style; the `fill` attribute stays). The tooltip sits
  beside the column instead of following the pointer up and down. Bars grow
  from the baseline on first view instead of the left-to-right wipe.
- **LpReactions / LpEmojiPicker:** emoji buttons are named by the emoji's
  name ("party popper"), not the character, for screen readers. A test that
  finds a reaction by `name: "🎉"` should use the name.
- **The `tree-row-in` keyframe** rises (`translate(-4px, 6px)`) instead of
  sliding in from the left.

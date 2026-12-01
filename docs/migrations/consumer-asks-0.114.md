# Behaviour to check in 0.114.0

No API was removed. What is new is additive; a few things render or count
differently and are worth a look in an app that relies on them.

## Every component can be restyled part by part

All 210 components that draw something take a `ui` prop naming their parts
(the other 12, providers and pure effects, carry a `lp-ui: none` note in
their source). The same parts take app-wide classes through
`lpConfig({ ui: { <key>: { <part>: "…" } } })` and plain CSS through
`[data-lp-<name>] [data-part="<part>"]`. Your classes replace the kit's where
they set the same thing (tailwind-merge). The preview lists each component's
parts under its API tables, and `ai/llms-full.txt` under each component.

```vue
<LpSlider variant="field" label="Volume" :ui="{ root: 'h-12 rounded-pill bg-brand/15', fill: 'bg-brand/35', label: 'text-ink font-semibold' }" />
```

Things to check:

- **More `data-part` and `data-lp-*` attributes.** Roots gained `data-lp-*`
  markers and inner elements `data-part` names. A test or stylesheet that
  looks up a bare `[data-part=…]` across the page may now match more than one
  element; scope it under the component's `data-lp-*` marker.
- **Part types with a different name**, where the obvious one was taken:
  `TextHighlightPart` (LpHighlight), `QuotaUiPart` (LpQuota),
  `ThemeStudioUiPart` (LpThemeStudio).
- **Nuxt:** ten components were missing from the module's auto-registration
  (LpActionFan, LpContextMeter, LpEmojiPicker, LpImageAccordion, LpLikeButton,
  LpSelectionActions, LpShareBar, LpThinkingTrace, LpTimeScrubber,
  LpWaveform). They register now; an app that imported them by hand can stop.

## LpLogViewer

- **Stack traces fold** into the line that logged them (`joinTraces`, on by
  default): Java `at` frames, `Caused by:`, `... n more`, and Node and Python
  frames. A folded trace is one row with a "+n lines" toggle, one search hit
  and one entry in the level counts. A search hit inside a folded trace opens
  it. `:join-traces="false"` shows every line as it came.
- **Gaps:** a line with `gap: { lines?, bytes?, loading? }` is drawn as
  "Skipped ~12 KB · Load"; the button emits `gap-load` `{ line, index }`, and
  the app puts the lines in its place.
- **`seq`:** a line whose `seq` was already shown is dropped, so a range read
  again can be handed over whole.
- **`origin: "input"`** marks a command the user typed: drawn with a › prompt,
  and hidden by `v-model:hide-input` or the toolbar's "Hide my commands" toggle
  (with `tools`).

## New

- **LpRevealActions:** a picture or block whose actions sit underneath it.
  Pointed at, the content slides (or `squeeze`s) aside inside its frame, on the
  edge the pointer came in by (`side`), with tiles or round `buttons`.

# Behaviour to check in 0.121.0

No API was removed.

## LpButton: `tone` and `pressed`

- `tone="danger"` paints a quiet variant in the danger colour and keeps its
  shape: `ghost` (red text, red tint on hover), `muted` (grey until hovered),
  `outline` (red edge) and `soft` (red tint and edge). `solid` with the tone is
  the danger button; `action`, `danger` and `light` ignore it. The icon takes
  the tone. Replace `variant="ghost" class="text-danger"` with
  `variant="ghost" tone="danger"`: the class kept the hover grey and the text
  at the bare colour, which reads under 4.5:1 on a light theme.
- `pressed` turns a button into a toggle: `aria-pressed` plus the on state of
  its variant (quiet variants fill with the brand tint, or the danger tint with
  `tone="danger"`; filled ones sink in), easing between the two. Replace
  `:variant="on ? 'soft' : 'ghost'" :aria-pressed="on"` with
  `variant="ghost" :pressed="on"`. An `aria-pressed` passed as an attribute
  still goes through untouched and draws nothing.
- The root carries `data-tone` (when not neutral) and `aria-pressed`, so
  `ui.root`, `lpConfig({ ui: { button } })` and a look reach both
  (`data-[tone=danger]:…`, `aria-pressed:…`). `ui.icon` styles `icon` and
  `iconEnd`.

## An icon-only button without a name

The warning for an `LpButton` with only an `icon` and no `aria-label`,
`aria-labelledby` or `title` moved from the component into `lpPropCheck`: it
now goes where the plugin's reports go (`warn`), reads the rendered button (a
`hotkey`'s title names it) and is off with `names: false`. An app that does
not install `lpPropCheck` no longer sees it.

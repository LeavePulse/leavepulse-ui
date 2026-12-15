# What is new in 0.125.0

No API was removed. One default changed on its own: `formatElapsed` (and so
`LpAgentStatus` with `elapsed`, `LpThinkingTrace` and `LpPipeline`) takes the
unit under a second from the `time` labels, so a Ukrainian app reads "850мс"
instead of "850ms". Everything else is new and opt-in.

## Chat parts

- `LpChatMessage`: one turn. `side` is `mine` (a brand-tinted bubble at the
  end), `assistant` (page text beside its mark) or `other` (a bubble with the
  person's avatar and name). `author: { name, avatar?, icon? }`, `text`
  (Markdown unless `plain`), `streaming`, `files`, `time` (the clock in the
  app's zone and hour cycle, the full date on hover), `continued` (no avatar
  and name for the same author's next turn), `failed`. Slots: default (the
  body), `trace` (above the body), `status`, `actions` (under the turn, on
  hover and focus, folding open once a streamed turn is done), `avatar`,
  `name`, `time`.
- `LpChatThread`: the column of turns. Sticks to the bottom and follows a
  streaming answer; scrolling up lets go and shows "Jump to latest" (End does
  the same); `hasOlder` + `loadOlder` load earlier turns near the top and keep
  what is on screen in place. Exposes `scrollToBottom(smooth?)` and `stuck`,
  emits `stuck`. Labels scope `chatThread` (all bundled packs).
- `LpMarkdown`: chat Markdown that is safe to feed while it streams.
  Paragraphs, headings (`#` drawn as h3 by default, `headingLevel`), nested
  lists, quotes, fenced code (LpCodeBlock), rules, bold, italic, struck,
  inline code, links, bare URLs and mentions. No HTML is ever produced from
  the text; unsafe link schemes (`javascript:`) render as their words. With
  `streaming`, the end of the text is read as meant (an open fence is a code
  block, `**bol` is bold, a half-written link shows its words) and a caret
  blinks after the last word. Slots `#link`, `#mention`, `#code`; `mention`
  sets the mention pattern (`/<@\d+>/` for Discord), `breaks` turns single line
  breaks into spaces. `parseMarkdown`, `parseMarkdownInline`,
  `markdownInlineText`, `safeHref`, `codeLangOf` are exported for a renderer
  of the app's own.
- `LpFileChips`: the composer's file chips, read-only, for files already
  sent. A file is a `File` or a `SentFile` `{ name, size?, type?, url?, key? }`;
  a sent file opens, copies and downloads through its `url`. `preview(file)`
  for a separate thumbnail. `isPictureFile`, `chipFileKey` and the `ChipFile`
  / `SentFile` types are exported.

## Selection actions in text fields

`LpSelectionActions` now also works on selections inside a textarea or text
input in its host (LpTextarea, LpInput or plain ones; not passwords). The
pill sits at the selected words, measured from a mirror of the field. A
returned rewrite replaces just that fragment as typing would (on the field's
undo stack where the browser allows, always with an `input` event, so a
v-model hears it) and leaves the new words selected. `SelectionActionEvent`
has `from`, `to` and `field`; `SelectionReplaceEvent` has `field`. An app
that replaces the text itself (a form model with its own history) can use
those instead of returning text.

## Smaller asks

- `LpThinkingTrace`: `seconds: null` for a turn restored from history whose
  length is unknown; the folded line reads "Steps: 3" (new label `steps`,
  `{count}` works in `thoughtFor` too).
- `LpDiff`: `prose` (the body font, long lines wrap at words) and `wrap`
  (wrapping alone). Code keeps one line per row and scrolls, as before.
- `TimeUnitLabels` has an optional `ms`; every bundled pack sets it.
- Hints: `HintNews.when?: () => boolean` and `createHintSystem({ newsVisible })`.
  An item that is not for this person stays out of `unreadNews` (so out of the
  news offer and the sidebar's dot), `showNews` (answers `"unknown"`),
  `newsItem` and `readNews`, and stays unread until it becomes visible. New
  `visibleNews(page?)` lists every visible item, newest first, for an app's own
  "What's new" list. A panel that filtered its bell by page reach can pass the
  same rule as `newsVisible` and drop the filter.

## Page snapshots for assistants

New, nothing to migrate: `pageSnapshot(root?, { limits, exclude, bounds })`
builds the page as a tree of `UiNode { id, role, name, value?, states, bounds?, children }`,
`renderSnapshot(tree)` writes it one line per element in the shape of
Playwright's ARIA snapshot (`- button "Save" [focused] #e7`),
`pickElement(tree, { role, name, nth? } | { id })` finds one element (exact
name ignoring case, then the only one containing it, else an error listing
the close names), and `actOn(target, "click" | "fill" | "select" | "check" | "focus" | "open_menu", value?)`
acts on it with the events a person's input makes. Ids are stable for the
element's lifetime (`elementOf(id)`). `[data-lp-private]`, the `exclude`
selector (a panel passes its stream guard) and password values never reach
the tree. See README, "Page snapshots for assistants".

## One corner setting for every shape

Lowering the corners (a theme's `radiusControl`, the studio's "sharp") used to
square inputs only: pill buttons, tabs, segments and badges under the graphite
and soft looks stayed capsules. Now every shape follows it.

- `--radius-pill` is derived: fully round while `--radius-control` is 6px or
  more, equal to it below that. `rounded-pill` everywhere (looks, badges,
  switches, chips, avatars) follows the theme with no change in the app. At
  the default corners nothing looks different.
- A theme's `radiusPill` now sets `--radius-pill-max`, the pill's ceiling; a
  theme that set `radiusPill: 4` keeps 4px pills.
- New `--radius-field` (`rounded-field`): the radius of single-line fields
  (LpInput, LpSelect, LpAutocomplete, LpNumberField, LpTimeField, date
  fields, LpTagsInput, LpPhoneInput, LpSecretField, LpTreeSelect,
  LpColorPicker). It is `--radius-control` unless the look draws capsules.
- New `Look.shape: "control" | "pill"`. `graphiteLook` and `softLook` set
  `"pill"`, so their fields match the pill buttons beside them; `lpConfig`
  writes `data-lp-shape` on the document, and a subtree with its own look puts
  the attribute on its wrapper. `softLook` now draws tabs as pills too.
- Small fixed corners (checkbox, colour sample) are capped at the control
  radius, and capsule chips that were `rounded-full` (reactions, like button,
  refused files, the selection pill, the theme switcher's trigger, icon
  buttons in the composer, pull to refresh and the sound toggle) are
  `rounded-pill`.

For an app: write `rounded-pill` for a capsule and `rounded-field` for a
field of your own; `rounded-full` stays a circle whatever the theme says.

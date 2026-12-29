# Flaws and ideas

What working with the kit in real apps turned up and is not fixed yet, and what would make it stronger.
Each entry says where it showed, what goes wrong and what the fix is. A fixed
entry is deleted, not ticked: the commit says what changed.

## Flaws

- **None of the kit has been tried on a real iPhone or Android.** The phone
  pass was done in emulation (Playwright's touch and mobile viewports; in
  Firefox and WebKit the page itself plays the finger, `tests/browser/touch.ts`,
  so the browser's own scrolling under it is not covered there); the wider touch
  targets (LpTable's column filter funnel among them) still want a check under a
  real finger.
- **A bar chart below the fold may print empty when the page calls
  `window.print()` itself.** `beforeprint` then runs in the same task as the
  layout for paper, before Vue has drawn the bars at their height. Lines and
  areas are covered by CSS, the browser's own Print and a tool's PDF are fine. Seen
  again in a mockup with the chart's animation on.
- **Firefox stops twice on the way back out of a radio group.** Shift+Tab from
  the picked radio of LpRadioGroup lands on the group's own box first, and only
  the next press leaves it. reka's roving focus takes the box out of the tab
  order a tick after the key, which Firefox has read by then; Chromium and
  WebKit are fine. The box has to lose its `tabindex` before the key is handled.
- **A video paused in WebKit may start again by itself.** About 30 ms after
  `video.pause()` the element fires `play` on its own and the player goes on
  (Playwright's WebKit on Linux, LpVideoPlayer; the test "a pause leaves the bar
  where it was drawn" fails there for the same reason). It follows the full rate
  and volume being put back on the element right after the pause
  (`applyThrottle(video, 1)` in `useVideoMedia.ts`), the likely cause. Space
  pressed before a clip that plays on its own is ready is lost too, in
  LpLightbox: there it starts the clip instead of keeping it still.
- **LpFrame's document is in quirks mode.** It is the browser's `about:blank`,
  which has no doctype (`document.compatMode` is `BackCompat`), so what is drawn
  in a frame lays out by older rules than on the page: a line holds no height of
  its own, percentage heights resolve differently. LpDataList's values stood 15px
  under their labels in every frame for it. The fix is a document written with
  `<!doctype html>` before the head is mirrored, checked in Firefox too, which
  swaps the blank document on load.
- **Two windows opened in the same tick hide each other from assistive tech.**
  Each of the two (LpModal or LpDrawer, as a sheet too) marks everything beside
  itself `aria-hidden` as it mounts, so neither is announced and `getByRole`
  finds none; the pointer works. One opened after the other is fine.
- **A window under another stays in the accessibility tree as an empty frame.**
  Its content is hidden, but the frame is still there with its own name. A live
  region (`aria-live`) inside it is the likely reason: whatever hides the rest
  spares it and with it the frame around it. Not verified.
- **LpInsight has one action by prop.** A second button ("Not now") means the
  `secondary` or `actions` slot and an LpButton sized by hand.
- **LpDataList draws a value as one line of text.** A second line under it, or a
  bar for a share, takes a `value` slot and the app's own layout.
- **LpStatus has no "applying" and no "no data".** Apps make them of `starting`
  and `unknown` with a label of their own.
- **LpChart keeps the screen's width on paper.** It does not measure itself again
  for the sheet, so a chart wider than the paper is cut and a narrow one leaves
  the rest empty. Seen in a mockup of a printed page.
- **LpPage lays blocks over each other in print.** Seen in a mockup of a printed
  page; the cause is not found yet.
- **LpDataList has no icon on an item.** A `label-<key>` slot per row does it by
  hand. The same goes for a plain list with a heading over it: there is no
  component between LpDataList and LpResultList.
- **No numbered steps without a state.** LpStepper always has a current step. "How
  it works, 1 2 3" on a site is drawn by hand.
- `related` is filled on five preview pages only; the rest leave the reader
  without a way to the neighbours.
- `nord`: `muted` on `surfaceSoft` reads 3.4:1, on `surfaceRaised` 4.0:1.
- `LpToaster` at the bottom keeps clear of a player (`composables/foot.ts`) but
  not of a bottom navigation without one; that would move toasts in every app.
- `mobile.pw.ts`, "small controls answer a thumb", Chromium: the page once drew
  nothing for 30 s; the cause is unknown.
- `fileTreeFeatures.pw.ts` "closing it first aborts the fetch", Firefox, 2 of 10
  on a busy machine: the two clicks have to land within the 300 ms the made-up
  fetch takes, which is probably what they miss.
- `likeReactions.pw.ts` "a pick lays the pill out" failed once in Firefox and
  passed ten repeats: it reads the landing squash at one moment, which may be
  after it.

- **`LpLogViewer` shows all its tools or none.** `tools` should also say what
  stands in the bar and what goes under "More" (regular expression, streams).

- **LpPlayerVoices has rows only for those with a voice, and no menu.** A panel
  that lists a call's people draws its own rows, because some were there and
  said nothing, some voices are closed to the viewer, and a right click on a
  row offers its file. Fix: rows of the app's own beside the parts (a name, its
  `spans`, a note in place of the buttons) and `menu` items by the part.

## Ideas

- **A list of backup codes.** After two-factor is turned on every app draws the
  same block by hand: the one-time codes in two columns, "Copy all", "Download"
  as a text file, and a tick "I have saved them" that lets the dialog close. A
  component would take the codes and the file's name, reuse LpCodeDisplay for a
  code and `useClipboard` for the feedback, strike out a used code, and expose
  whether they were copied, downloaded or confirmed for the dialog's `guard`.
- **A live terminal.** `LpTerminal` only plays a script. The console of a
  virtual machine needs a real one: bytes both ways, arrows, Tab, Ctrl and Alt,
  IME, a warning before pasting several lines, and a known way out for the
  keyboard since Tab is taken; 16, 256 and full ANSI colours from a palette of
  the theme, readable in light and dark; columns and rows measured from the
  room, with an event for the server; the cursor, the alternate screen (vim,
  htop) and a limited scrollback; selection and copying without the breaks the
  width added, Ctrl+C copying a selection and interrupting otherwise, search;
  on a phone a row of Esc, Tab, Ctrl and arrows above the keyboard and no
  autocorrect; connecting, lost, retry and read-only; output reachable for a
  screen reader. Look at an existing engine before writing one.
- **`LpSecretField` cannot fetch its value when it is revealed.** It needs the
  secret up front, so a page that asks the server for a password only on
  request has to put its own button into the `actions` slot. Wanted: an async
  source called on reveal and on copy, with the waiting and failed states and
  a way to forget the value when it is hidden again.

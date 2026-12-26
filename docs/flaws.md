# Flaws and ideas

What working with the kit in real apps turned up and is not fixed yet, and what would make it stronger.
Each entry says where it showed, what goes wrong and what the fix is. A fixed
entry is deleted, not ticked: the commit says what changed.

## Flaws

- **`LpMarkdown`'s `mention` warns in a consumer's dev build** when given a
  RegExp: Vue's compiler knows no runtime type for RegExp, so the built prop
  is declared Boolean only. It works; the console says "Expected Boolean, got
  RegExp". The same goes for any prop typed `RegExp | false`. Fix: a prop shape
  Vue can express, such as `{ pattern: RegExp } | false`.

- **The nightly Firefox and WebKit run is red on its own.** WebKit does not
  start on the dev machine, so its ~45 nightly failures are still unseen
  beyond the `RESIZE_LOOP` group already ignored. Firefox was run locally
  (19.12, about half the suite, the rest cut short by machine load): the
  fixture now stands in for what Playwright's Firefox does not synthesize
  (Shift+F10 and the menu key raise no `contextmenu`, a constructed
  `ClipboardEvent` drops its files, clipboard permissions do not exist and
  `dom.events.testing.asyncClipboard` opens the clipboard instead), and
  Shift+right-click tests skip there (Firefox keeps it for its own menu).
  Still open in Firefox: `palette.pw.ts` "an editor's select popup keeps its
  keyboard interaction" (after picking an option focus falls to the body, not
  back to the trigger: likely a kit or Reka bug, unfixed), `dataBits.pw.ts`
  "diff marks changes…" (no rows after unfolding), and failures from
  `panelScroll`, `parts`, `patterns`, `peopleBits` and `pickerMenus` onward
  that were not yet rerun alone to tell load from bugs.
- **None of the kit has been tried on a real iPhone or Android.** The phone
  pass was done in emulation (Playwright's touch and mobile viewports); the
  wider touch targets (LpTable's column filter funnel among them) still want a
  check under a real finger.

- **`useDragDrop`'s held press still keeps its own hold** in `dragPress`
  (timer, slop, armed finger, non-passive touchmove), beside `useGesture`'s
  `holdToDrag`, which LpRangeCalendar and usePaintSelect now use. Moving
  `useDragDrop` over means starting its press through `createGesture` with
  `followWindow`, as usePaintSelect does, and keeping its Escape and ghost.
- **Touch tests do not run in WebKit.** Playwright's WebKit now starts on the
  maintainer's Ubuntu 25.10 without `install-deps` (which needs root): the
  libraries it lacks (libavif16, libbacktrace0, libmanette-0.2-0,
  libhidapi-hidraw0, libyuv0, libgav1-1, libxml2.so.2 from Ubuntu noble,
  libjxl.so.0.8 from Debian) are extracted from their debs and linked into
  `~/.cache/ms-playwright/webkit-*/minibrowser-{gtk,wpe}/sys/lib`, which the
  launcher puts on its library path (`LD_LIBRARY_PATH` itself is overwritten).
  With `LP_TEST_BROWSER=webkit` the strip, paint, hold and shell tests pass
  there, but every touch test drives the finger through Chromium's DevTools
  protocol (`Input.dispatchTouchEvent`) and fails or skips in WebKit, so
  touch on WebKit is still checked only by hand.

## Ideas


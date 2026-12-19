# Flaws and ideas

What working with the kit in real apps turned up and is not fixed yet, and what would make it stronger.
Each entry says where it showed, what goes wrong and what the fix is. A fixed
entry is deleted, not ticked: the commit says what changed.

## Flaws

- **The nightly Firefox and WebKit run is red on its own.** WebKit failed
  about 45 tests and Firefox about 12 every night. The biggest group, the
  page-error fixture catching WebKit's "ResizeObserver loop completed with
  undelivered notifications", is ignored now (`RESIZE_LOOP` in
  `tests/browser/fixtures.ts`); what is left needs a fresh nightly run to see
  and then fixing or marking, so a new failure stands out.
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
- **Full screen in headless Firefox.** `tests/browser/videoPlayer.pw.ts` "a fitted player in full
  screen fills the screen instead of going black" fails under headless Firefox (it did before the 0.115
  video work too) and passes in Chromium. Either headless Firefox does not size the full-screen element
  like a headed one, or the fitted player misreads its box there; check in a headed Firefox before
  deciding which.

## Ideas


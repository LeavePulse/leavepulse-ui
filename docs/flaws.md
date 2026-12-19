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

- **Two gestures are still the libraries', not the kit's.** Bottom and top
  sheets (`LpDrawer` with `direction="bottom"`/`"top"`) drag to close and snap
  through vaul, and toasts swipe away through reka's toast. Both decide
  thresholds and velocity their own way, so a sheet and a side drawer do not
  close alike. Moving sheets onto the gesture engine means doing snap points
  ourselves (vaul's `--snap-point-height` maths); the toast needs its swipe
  replaced while keeping reka's announcements and timers.
- **The touch "hold, then drag" in `LpRangeCalendar` and `usePaintSelect` is
  still two copies.** They share the engine's constants (`HOLD_TO_DRAG_MS`,
  `TOUCH_SLOP`) but each keeps its own timer, slop check and non-passive
  touchmove. A `holdToDrag` option on `useGesture` (hold, then capture and stop
  the page scrolling) would cover both.
- **A touch's pointer capture moved to another element was dropped a frame
  later in Chromium** (seen on the drawer panel, whose `touch-action` is none
  while the text under the finger is `pan-y`). `useGesture` therefore leaves a
  touch on its implicit capture and only captures a mouse or pen. If a gesture
  on a touch ever needs to follow the finger off its element, find out why.
- **The header actions of `LpAppShell` scroll and fade but have no edge
  buttons**: they are an `LpShift`, which animates its width, so they take
  `useScrollStrip` directly rather than the `LpScrollStrip` frame.
- **The scroll strip's wheel on a snapping row is the browser's smooth
  `scrollBy`**, so quick notches there restart rather than add up as they do on
  a row without snap; adding them up means choosing the snap point ourselves.
- **WebKit was not run locally for the gesture and strip tests** (Playwright's
  WebKit does not start on this machine); CI's nightly cross-browser run is the
  first to see them there.
- **Full screen in headless Firefox.** `tests/browser/videoPlayer.pw.ts` "a fitted player in full
  screen fills the screen instead of going black" fails under headless Firefox (it did before the 0.115
  video work too) and passes in Chromium. Either headless Firefox does not size the full-screen element
  like a headed one, or the fitted player misreads its box there; check in a headed Firefox before
  deciding which.

## Ideas

- **Reorder pins** by dragging within the pinned block, and pin by dragging a
  row into it.

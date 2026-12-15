# Flaws and ideas

What working with the kit in real apps turned up and is not fixed yet, and what would make it stronger.
Each entry says where it showed, what goes wrong and what the fix is. A fixed
entry is deleted, not ticked: the commit says what changed.

## Flaws

- **Forward onto an overlay entry is a router visit.** With overlay history
  on, Back from a kit entry mutes the router, but Forward starts from the
  router's own entry, so vue-router runs its guards and `afterEach` for the
  page it is already on (nothing remounts). Engines differ on listener order
  on `window`, so the kit cannot stop that pop before the router sees it.
  Marking the router's entry as well would let the kit mute it there too,
  but Back from that entry to an earlier page would then reach the router
  replayed, with its scroll key off by one.

- **`shift.pw.ts` › "a header action leaving fades where it stood" failed
  once on CI** (run for 80c5bd6): the ghost was first seen 8 px from where
  the action stood, at the test's limit of under 8; the rerun passed, and 20
  local runs passed. The page's MutationObserver reads the ghost a frame or two
  into its fade on a slow runner. Read its place from the clone's own style
  (it is placed there, then animated) rather than its box, or widen the limit.

- **`patterns.pw.ts` › "loading example reserves the content and action
  geometry" fails on CI now and then:** the action button is caught at x 16
  instead of 707 for one read, then the rerun passes. It failed on both the
  v0.77.0 and v0.77.1 runs and never locally against the preview. Likely the
  button is measured mid-mount of the example frame, before the row lays out.

- **`LpTopologyCanvas` and its parts, found redrawing control-panel's
  network map:**
  - `LpWaypointEdge` does not declare Vue Flow's edge props, so Vue warns in
    dev for every edge; the app falls back to plain beziers.
  - The lane node takes the pointer, so an edge inside a lane cannot be
    right-clicked; the app turns pointer events off on lanes by class.
  - The canvas cancels `contextmenu` and has no node/edge menu prop, so
    LpContextMenu cannot open on a node or edge; the app replays the event.
  - The built-in search cannot be controlled (no v-model, no initial query)
    and does not match edge labels, so a linkable `?q=` needs its own box.
  - Neighbour highlight cannot be cleared from outside and stays on a node
    that is no longer drawn.
  - `layeredLayout` does not route long edges around nodes, and edge labels
    are placed without avoiding each other, so where edges bunch their
    labels overprint ("e wireguard e").

- **The nightly Firefox and WebKit run is red on its own.** WebKit failed
  about 45 tests and Firefox about 12 every night. The biggest group, the
  page-error fixture catching WebKit's "ResizeObserver loop completed with
  undelivered notifications", is ignored now (`RESIZE_LOOP` in
  `tests/browser/fixtures.ts`); what is left needs a fresh nightly run to see
  and then fixing or marking, so a new failure stands out.
- **The phone pass left open items.** LpTable's column filter funnel is 20px,
  and a wider hit area would take taps from the header sort button beside it.
  None of the kit has been tried on a real iPhone or Android.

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
- **Palette browser tests flake on CI runners** (18.11.2026): `palette.pw.ts` "an edited value
  invalidates an in-flight prompt validation" and "table rows reuse the original row actions"
  each failed once on CI (element not found within 5 s) and pass locally every time, 8 of 8
  repeats included. Both wait on a debounced async step; the slower runner misses the window.
  A rerun passes. Worth making them wait on the state they assert instead of a fixed timeout.

- **Full screen in headless Firefox.** `tests/browser/videoPlayer.pw.ts` "a fitted player in full
  screen fills the screen instead of going black" fails under headless Firefox (it did before the 0.115
  video work too) and passes in Chromium. Either headless Firefox does not size the full-screen element
  like a headed one, or the fitted player misreads its box there; check in a headed Firefox before
  deciding which.

- `LpObjectRow pinned` sticks at `top-0`, under a
  sticky app header; it should read `--lp-shell-top`.

- **`LpFilterBar` only knows option filters.** A person picker and a date
  range cannot live in the "Filters" menu, so an app puts them in `#actions`
  and the strip grows past five controls (BotEco panel: punishments "Who" and
  "Period", journal "Who or about whom" and "Period"). A field filter kind
  (`kind: "field"` with a slot for the control and a chip text from the app)
  would put them in the menu and still give them a chip.

- **`LpTabs` has no vertical orientation.** A master-detail page with a list
  of sections on the left (BotEco panel: branches with modules, an alert dot
  and a fill count per row, a pill strip of the same on phones) builds its own
  `role="tablist"` on `useRovingFocus`. `orientation="vertical"` with the
  `#tab` slot and the same keyboard and indicator would cover it.

- **`LpFilterBar` option menus cannot be searched.** A filter with a few
  hundred options (the journal's "Action" with synonyms per option) has to
  stay a searchable `LpSelect` beside the bar. Options with `keywords` and a
  search field at the top of a long submenu would keep it inside the bar.

## Ideas

- **Context switcher in the rail header**: server, workspace or machine, which
  every app now draws in the header slot itself.
- **Reorder pins** by dragging within the pinned block, and pin by dragging a
  row into it.
- **Call the viewer back to a hidden tab** (`useAttention`): a system
  notification when permission is granted plus a flashing tab title until the
  tab regains focus, nothing while it is focused. Apps hand-roll it today; any app with a live wait wants it.
- **No windowed list outside LpTable** (`LpVirtualList`): only the `rowWindow`
  maths is exported, and LpTable with `virtualRowHeight` is a paged table, not a
  list with infinite load. An inbox of thousands of dialogs builds its list on
  `rowWindow` and draws skeleton rows for the unloaded tail by hand; a list
  component with fixed row height, a `total`, a slot per row and an
  "unloaded row" slot would cover it. LpSelect also renders every option (1000
  account options open fine, but there is no windowing either).
- **`ai/catalog.json` lags one release**: in 0.125.5 it still says 0.125.4 and
  lacks the new LpObjectRow `menu`/`menuTitle` props. `gen:ai` runs before
  `npm version`; the release script should regenerate after the bump (or the
  catalogue read the version at build time).
- **No "elapsed since" / staleness helper**: a long wait (server creation,
  a job) counts seconds by hand and decides "taking longer than usual" itself.
  A composable with elapsed time, formatted label and a stale threshold would
  cover every live wait.
- **LpInsight has no quiet secondary disclosure**: copyable support details
  ("Copy details for support") spend its one action. A small secondary slot
  (disclosure or copy) beside the main action would keep the rule of one action.
- **LpObjectRow lists used as a picker** have no radio-group semantics: only
  `selected`, no `role="radio"`/arrow keys across rows.

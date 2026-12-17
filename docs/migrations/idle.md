# Idle: nothing loops while nobody is looking

No API was removed. What changes on its own is listed under "Defaults that
changed"; the rest is new and opt-in.

## Why

WebKitGTK on Wayland keeps a minimised or unfocused window `visible`, so every
endless animation keeps the compositor at the frame rate: one 8px pulse costs
about 4% of a core and 450 wakeups a second across the web and UI processes.
A browser only stops a hidden tab. The kit now has one switch for "nobody is
looking", and its own loops stop on it.

## The switch

- `html[data-lp-idle]` lists the reasons on: `hidden`, `blur`, `minimized`,
  `user`. The kit sets it; apps read it, they do not write it.
- `useLpIdle()` gives `idle` (any reason on), `reasons` and `setIdle(reason,
  on)`. `setLpIdle`, `lpIdle()` and `lpUnseen()` (hidden or minimised) are the
  same outside a component.
- `hidden` follows `visibilitychange` by itself.
- `bindTauriIdle(getCurrentWindow())` follows a Tauri window: `blur` 1.5 s
  after focus leaves (`LP_IDLE_BLUR_DELAY_MS`), dropped at once on return;
  `minimized` at once from `onResized` + `isMinimized()`. Typed structurally,
  the kit does not depend on `@tauri-apps/api`. Without a window it falls back
  to `bindWindowIdle()`, which does the same from the browser window's
  `focus`/`blur`. Both return an unbind function.
- `user` is the app's own power saving switch: `setIdle("user", true)`.

Desktop apps: close to the tray with `hide()` (or destroy the webview), never
by minimising: a minimised WebKitGTK window keeps painting.

## What idle does

- Elements marked `data-lp-ambient` (and everything inside) pause their CSS
  animations for any reason. Mark your own decorative loops the same way.
- `hidden` and `minimized` pause every CSS animation, loaders of real work
  too. While the window is merely unfocused, those keep running.
- `data-lp-paused` pauses a subtree for a component's own reason.
- `useInView` reports out of view while idle. `useInView({ idle: false })`
  only counts a hidden page (LpResultList's load-more sentinel uses it).

## Defaults that changed

- `LpStatus` `online` no longer pulses forever. Arriving at `online` from
  another state gives three pulses, then the light rests; a status mounted
  already online is still. `starting` and `down` keep pulsing. `STATUS_LOOK`
  gains `arrive` (pulses on arrival); `pulse: true` on the component still
  forces the endless pulse, `pulse: false` drops the arrival too. The halo is
  `data-lp-ambient`.
- `LpGlowBorder` and `LpCard` `glow`: the ring turns only on screen and while
  the window is not idle (`data-lp-ambient="self"`, `data-lp-paused="self"`:
  the ring pauses, the wrapped content does not). The value `self` on either
  attribute is available to apps for the same case.
- `LpMarquee` and `LpAnimatedBeam` run only on screen and while awake.
- Marked `data-lp-ambient` (pause on idle): LpShinyText, LpTypewriter's
  caret, LpMarkdown's streaming caret, LpTerminal's cursor, LpAgentStatus's
  mark, LpThinkingTrace's current bullet, LpSkeleton, LpActivityLine's and
  LpTaskList's shimmer, LpStepMark's running halo, the pipeline connector's
  sweep, LpTimeline's pending ping, LpSidebarRow's bump, LpHintLayer's pulse,
  LpTour's try ring and LpQrScanner's scan line. LpLoader and the progress
  sweep of LpLoader `bar` and LpActivityLine keep running until the window is
  hidden or minimised.
- The sound engine suspends its AudioContext 3 s after the last sound ends
  (`SOUND_SLEEP_MS`) and at once when the window goes idle; the next sound
  resumes it and still plays.
- `LpMcText` runs its 90 ms timer only while it holds obfuscated text, on
  screen, with the window awake (it ran for every instance, always).

## The kit's own loops

- `lpFrame(fn)`: one shared requestAnimationFrame for every endless loop,
  stopped while idle. `lpEvery(ms, fn, { whenIdle })`: a timer that stops
  while idle (`stop`, default), keeps its pace (`run`) or slows to a number of
  ms. `lpFollow(measure)`: keeps something placed over a thing that can move,
  every frame while `measure()` reports a change, four looks a second once it
  is still, `wake()` on a scroll or resize. All return a stop function.
- On them: LpHintLayer's dots (which also stopped re-rendering every frame),
  the glass wallpaper of `setGlassBackdrop`, LpTour's target tracking (and its
  viewport no longer re-renders the tour every frame), `useGamepadNav` (polled
  only while a pad is connected and the window has focus), `useHintSystem`'s
  1 s offer check. `useAppUpdate` retries its reload only while a version is
  waiting, and tries at once when the window goes idle.

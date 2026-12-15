# Console page asks

What a game-server console page asked of the kit. Nothing was removed and no
default changed except where noted.

- `LpRollingText`: the part that rolls keeps its spaces (`white-space: pre`
  on the rolled text). "3/20" turning into "3 / 20" no longer renders
  "3/ 20", and a space column of a staggered roll keeps its width. A rule of
  the kit's own beat a `whitespace-pre` utility, so the item says it itself.
- `parseLogLine` (`LpLogViewer parse`): reads Log4j as Minecraft servers
  print it. `[12:34:56 WARN]: ` gives time and level; `[12:34:56]
  [Server thread/ERROR]: ` gives time, source (the thread) and level. A bare
  `[12:34:56] ` is read as the time (it used to become a `[source]`). After a
  Log4j prefix the message is left whole, so "Error loading" keeps its first
  word.
- `LpLogViewer height="fill"`: takes the parent's height instead of a fixed
  one (a flex child with `min-h-0`, `h-full` for a parent with a set height),
  scrolling inside.
- `LpLogViewer v-model:group`: the fold of repeats is a model, and `persist`
  remembers it beside the level chips (the stored choice fills a fold the app
  left off).
- `LpObjectRow selectedLook="quiet"` (and `LpPersonRow`): `selected` without
  the fill, marked by a short brand bar at the left edge and the title and
  icon chip in the brand colour. The default stays `fill`.
- `LpAppShell` sets `--lp-page-height` (the height left to the page: the
  dynamic viewport less the header, sub-page row, banner and bottom bar, or
  the region's height) and `--lp-content-height` (the same inside the page's
  padding). `LpPage` sets `--lp-body-height`, what is left under its header,
  tabs and toolbar: `class="h-(--lp-body-height)"` fills the window.
- `LpTabs #trailing`: content at the end of the tabs' row; under
  `variant="underline"` the baseline runs under it too. Parts `bar` and
  `trailing`; with `overflow="more"` the tabs count what it leaves them.

# With the music player: what changes in an app that does not use it

Nothing has to be rewritten; these are worth a look.

- **`text-brand` has a different colour in the light themes and in Nord.** It is
  the brand mixed with ink until it reads at 4.5:1 on the theme's surfaces, so
  it is darker in the light themes and lighter in Nord. Fills, borders, rings
  and icons painted with `bg-brand`, `border-brand` or `var(--color-brand)` are
  as they were. An app's own brand is treated the same way. The computed value
  now reads as `color(srgb …)`: a test that compares it with a hex needs a new
  expectation. `--lp-brand-ink: 0%` on an element gives the plain brand back.
- **`LpObjectRow`**: the second line is a step darker under the pointer.
- **`LpVideoPlayer`**: the time is in the interface's font, not the monospaced one.
- **`LpSortableList`**: a row carried by Home or End stays in hand; before, it
  was dropped without a word.
- **`LpRollingText`**: a number that rolls by its digits reads left to right on a
  right-to-left page; it used to come out reversed.
- **`LpToaster`** at the bottom stands above a visible player's buttons, and
  Escape pressed elsewhere does not close it then. Without a player on the
  screen it is where it was.

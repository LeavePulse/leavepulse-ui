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
- **LpModal opened as a sheet (`drawerBelow`) drops its `actions` slot and `ui`.**
  The drawer branch passes the title, footer, body, labels and guards on, but
  not the header's extra buttons nor the classes for the parts, so a modal
  styled through `ui` looks different on a phone. LpDrawer needs an `actions`
  slot of its own, and the two sets of parts a mapping.
- **A bar chart below the fold may print empty when the page calls
  `window.print()` itself.** `beforeprint` then runs in the same task as the
  layout for paper, before Vue has drawn the bars at their height. Lines and
  areas are covered by CSS, the browser's own Print and a tool's PDF are fine.

## Ideas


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

## Ideas


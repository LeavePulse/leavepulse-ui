# Behaviour to check in 0.122.0

No API was removed. `useFormDraft({ key, value, dirty })` keeps its shape and
its behaviour on a device with no remote store.

## useFormDraft: the session

Given `source` instead of `value`, `useFormDraft` runs the whole session a
dialog needs and returns a `FormDraftSession`:

- `start(version?)` when the form holds its starting values. It takes the
  snapshot `drop()` returns to and looks for a draft a tick later. A draft
  begun from the same version (`version` encoded as JSON; none counts as one
  version) is put back by itself: `state` becomes `"restored"`. From another
  version it is offered: `state` is `"offered"`, the form is left alone and
  nothing is written over the draft until `restore()` or `drop()`.
  `start()` with no argument uses the `version` option; `auto: true` starts
  by itself whenever the key becomes non-empty.
- `drop()`: an offered draft is forgotten and the form keeps what it holds
  (written as the draft if it was edited); a restored one is forgotten and
  the form goes back to the snapshot (the clean starting value in a create
  dialog, the record as loaded in an edit).
- `clear(version?)` after a successful save: the draft goes and the form as it
  is now becomes the new start.
- A form edited back to its start leaves no draft.
- `source`: a ref (an object is merged back field by field) or `{ value,
  apply }`. `omit: ["password"]` keeps fields out of storage and untouched by
  a restore.
- The key may be a string or a number; `""`, `null`, `undefined` and `false`
  turn drafts off (`() => open.value && \`draft:${id}\``).
- Session drafts carry `base` in the envelope. A draft without it (written by
  the bare form, or by an app's own wrapper that stored `{ base, form }` as the
  value) is not picked up by a session: it is ignored and replaced on the next
  edit, never applied as a form.
- `label` (both forms) is kept in the draft's meta for a list of unfinished
  work.

## LpDraftNotice and `draft` on LpModal / LpDrawer

`LpDraftNotice :draft="session"` shows an offered draft as an info alert with
Restore and Discard, a restored one as a quiet line with "Reset draft", and
folds away when there is nothing to say. The time is relative and stays
current (`LpRelativeTime`). Wording: `labels` or the `draftNotice` scope
(`found`, `foundHint`, `restored`, `restore`, `discard`, `reset`; `{when}` is
the draft's age); the uk, ru, pl, de and es packs have it. `LpModal` and
`LpDrawer` take `draft` and draw the notice at the top of their body (a modal
turned into a sheet by `drawerBelow` too). A session kept inside `reactive`
works as well.

## Drafts without the form

- `useDraftPeek(key)`: reactive `exists`, `savedAt`, `meta`; follows the key,
  writes in this tab and in other tabs, and asks the remote store once per key.
- `hasFormDraft(key)`: the same, once, as a promise.
- `listFormDrafts(prefix?)`: every unfinished form, newest first, with meta.
  Drafts on this device are listed from an index the kit keeps in storage
  under `lp.drafts.index`; drafts written by an older kit appear there once
  they are written again.

## A remote store for drafts

`lpConfig({ drafts: { storage, debounceMs } })` (or `storage` on one
`useFormDraft`) takes a `DraftStorage`: `get(key)`, `set(key, value, meta)`,
`delete(key)`, `list(prefix?)`, all async; `meta` is `{ savedAt, base,
label? }`.

- Every change lands in local storage at once and in the remote store after
  `debounceMs` (800). The local copy is marked `pending` until the store takes
  it.
- A failed request keeps the local copy and goes to an outbox
  (`lp.drafts.outbox`), retried with a backoff from 5 s to 5 min and at once on
  `online`; the next page load retries it too.
- On opening, the fresher copy wins by `meta.savedAt`. A local copy that was
  sent before and is gone remotely was finished elsewhere and is removed.
- A copy changed elsewhere (another device, another tab) while the session is
  open is offered, not merged and not overwritten: the newer stays in the
  store, and the person picks.
- The bare form and `draftKey` on LpInput, LpTextarea and LpRichEditor sync
  the same way when a store is configured. Their `hasDraft` can now rise a
  moment after mount, when a fresher draft arrives from the store.

## LpAppShell: the banner strip

The `banner` part lays the shell's surface beneath the banners, so LpBanner's
translucent tint no longer lets the page show through when the page scrolls
under the sticky strip. It looks the same at rest (the shell's background is
that surface). Once the page has scrolled, the strip draws a line and a soft
shadow at its bottom edge; with every banner folded away it draws nothing.
LpBanner outside the shell is unchanged. No `backdrop-blur`: the strip is
opaque, so a blur would have nothing to show.

## For the BotEco panel

`lib/formDraft.ts` and `components/DraftNotice.vue` map onto the kit:

- `useEditDraft(name, formSource(form, omit), { auto })` →
  `useFormDraft({ key: () => name() && \`panel-draft:${name()}\`, source: form, omit, auto })`.
  A `{ value, apply }` source is passed as is.
- `<DraftNotice :draft>` → `<LpDraftNotice :draft>`, or `:draft` on the
  `LpModal` / `LpDrawer` around the form.
- Drafts the panel stored as `{ base, form }` are not picked up (see above).
- The notice says the age relatively instead of `formatMoment`; the ru pack
  carries the panel's wording.

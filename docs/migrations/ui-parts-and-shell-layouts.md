# Parts (`ui`), shell layouts, and what moved (0.111.0)

The kit's components no longer hold an app to one shape. Three things changed,
one of them breaking.

## 1. `ui`: restyle a component's parts

Components name their parts and take a `ui` prop with classes per part. The
classes merge with the kit's own (tailwind-merge: `p-3` replaces `p-5`,
`border-b` is added), and every part carries `data-part="…"` for plain CSS.

```vue
<LpModal :ui="{ header: 'border-b border-line', footer: 'justify-between' }" />
```

App-wide, once, through the config (and a look can carry its own):

```ts
app.use(lpConfig({ ui: { modal: { header: "border-b border-line" }, table: { row: "h-9" } } }))
```

```css
[data-lp-modal] [data-part="header"] { border-bottom: 1px solid var(--color-line); }
```

Order, each winning where they conflict: the kit, `look.ui`, `lpConfig({ ui })`,
the instance's `ui`, and the instance's `class` on the root.

Components with parts: LpModal, LpDrawer, LpToaster, LpCommandPalette,
LpSelect, LpAutocomplete, LpTable, LpSidebar (its nav's section, row and pill
too), LpAppShell, LpTabs, LpDropdownMenu, LpContextMenu, LpInspector,
LpBreadcrumbs, LpEmptyState, LpFormField, LpSection, LpAlert, LpPagination,
LpBottomNav, LpNotificationFeed, LpWindow. Each exports its part names
(`ModalPart`, `TablePart`, …), and most gained slots for the pieces an app
draws its own way (a row, a tab, an option, an empty state, a header).

## 2. `class` lands where it should

Some components dropped or appended a consumer's `class`. Now it merges, so it
wins over the component's own:

- **LpModal, LpDrawer, LpCommandPalette**: `class` and other attributes were
  dropped (the root is a renderless dialog). They now land on the panel /
  dialog. If you passed a class that did nothing, it now applies; check it.
- **LpDropdownMenu, LpToaster**: the same: `class` and attributes now land on
  the menu panel / the toasts' viewport.
- **LpTable, LpSidebar**: `class` was appended, so stylesheet order picked the
  winner. It now wins its conflicts with the component's own.
- **LpModal, LpDrawer**: the default slot is now wrapped in a
  `<div data-part="body">` inside the scroll area (so `ui.body` styles it). A
  child that sized itself with `h-full` against the scroll content now sizes
  against that div; give the body `ui: { body: 'h-full' }` if it relied on it.
- **LpAppShell** with `scroll="region"`: the rail is a flex box (it was
  `display: contents`). A selector reaching through it to the sidebar should
  target `[data-part="rail"] > *`.

## 2b. Label packs: new required keys

`KitLabels` (the type of a full language pack, what `defineLocale` checks) has
new scopes and keys for the new components (`banner`, `soundToggle`,
`appShell.topNav`, `uploadList`, `treeSelect`, …). An app that types its own
pack as `KitLabels` gets a typecheck error for each missing key: build it with
`extendLocale(uk, { … })` (or `ru`, `pl`, `de`, `es`) instead, which fills
everything you do not change, or add the keys the error names.

## 3. Breaking: LpAppShell `contentClass` and `asideClass` → `ui`

```vue
<!-- before -->
<LpAppShell content-class="mx-auto w-full max-w-4xl" aside-class="w-96" />

<!-- after -->
<LpAppShell :ui="{ page: 'max-w-4xl', aside: 'w-96' }" />
```

`ui.page` merges with the kit's default (`mx-auto w-full max-w-6xl` plus the
density's padding), so give only what differs. To fill the width, `page: 'max-w-none'`.

The shell's root is now a CSS grid of named areas (`shellLayout.ts`), so `main`
is a grid item: its class is `flex min-h-0 min-w-0 flex-col` (was
`flex min-h-0 flex-1 flex-col`). A page sized against `main` as a flex child is
unaffected; one that relied on the old wrapper column `div` around the header
and main should target `[data-lp-app-shell] > main` instead.

## New in LpAppShell

- `layout`: `sidebar` (as before), `header-first` (header across the whole
  width, rail under it), `topbar` (no rail: the items are links in the header,
  the drawer on a phone). Without a rail beside the header, `#logo` and the
  context switcher stand at the header's start.
- `side="right"`: the rail on the right (border, resize edge and phone drawer follow).
- `inset`: the page as a raised card beside the rail.
- Slots: `#sidebar` (your own rail in place of LpSidebar, given `{ open,
  setOpen, compact, isActive }`), `#header` (the bar's whole content, given `{
  openMenu, title }`), `#header-start`, `#header-center` (centred against the
  whole bar).

## Your own frame: LpShell parts

For a frame LpAppShell does not cover, compose it on the same grid:

```vue
<LpShell layout="header-first" inset>
  <LpShellHeader>…</LpShellHeader>
  <LpShellSidebar><LpSidebar :items="nav" responsive /></LpShellSidebar>
  <LpShellMain>…</LpShellMain>
  <LpShellAside>…</LpShellAside>
  <LpShellBottom>…</LpShellBottom>
</LpShell>
```

The parts' order does not matter, a part left out takes no room, and each
merges its class with its own.

## Also in 0.111.0: behaviour to check

None of these needs a code change in most apps; each is worth a look.

- **Labels:** `agentStatus.elapsed` is gone (the elapsed time uses the kit's
  `time` units, "2m 5s"). A pack that still sets it gets an excess-property
  error: delete the key.
- **Sounds:** `SoundName` gained `done`, `drop`, `remove` and `info`. A
  `Record<SoundName, …>` in the app needs the four keys. Info toasts now play
  the quieter `info` (was `notify`); a toast replaced in place or a settled
  `toast.promise` is heard, its loading toast is not. `sound.taps` gates
  LpButton's tap only. Copies anywhere play `done`, and a copy toast is quiet.
- **LpFileTree:** `role="treeitem"` and its ARIA state moved from the `<li>` to
  the focusable row (`data-node-id`); the `<li>` is `role="none"`. Tests or
  styles that matched `li[role=treeitem]` need the row instead.
- **LpTreeSelect** is an LpFileTree in the popover: the pick shows as the row's
  highlight (no tick), search also matches a node's path, and `multiple` ticks
  cascade (with `branches=false` the model keeps the ticked leaves).
- **LpRadioGroup:** an arrow key selects the radio it moves to (it only moved
  focus when the key was tapped quickly).
- **LpStat:** its delta uses LpDelta's rule: a `"+5"` string reads as up, the
  sign is a true minus, numbers follow the locale.
- **LpChatComposer:** files picked, dropped or pasted now honour `accept`;
  `maxBytes` and a `rejected` event are new.
- **LpInput / LpTagsInput:** a disabled button inside the field no longer dims
  the whole field.
- **New:** LpLiveRegion and `useAnnounce()`, `useFocusKeeper()` / `focusAfter()`,
  `useFileDrop()`, `arrowFocus()`, `toneColor()`, `formatNumber()`.

Known consumers at the time: Cursio, BotEco panel (`contentClass` / `asideClass`
usages need the change above).

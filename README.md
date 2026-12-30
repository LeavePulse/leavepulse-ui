# @leavepulse/ui

Token-driven Vue 3 component kit for LeavePulse — components on [reka-ui](https://reka-ui.com)
and [Tailwind CSS v4](https://tailwindcss.com), a runtime theme engine (themes are
JSON token sets), and a composable block-layout canvas.

## Contents

- [Install](#install) and [Usage](#usage)
- [Configuration](#configuration): theme, labels and languages, icons, Nuxt, sound, overlays and Back, window focus and Enter, time and zone, right-click menus and the browser's, unfinished forms (drafts), prop check, WebKitGTK glass, scrollbars
- [Components](#components): every component by group, with what it is for
- [Guides](#guides): block editor, linked views, workspaces, options and their search, renaming in place, forms, tables, long lists (virtual rows), long waits, clipboard, mentions and the file picker, pressable rows and cards, video, emails from components, gestures and sideways rows, command palette
- [For AI agents](#for-ai-agents): an MCP server and llms.txt
- [Develop](#develop) and [Releasing](#releasing)

## Install

Published to the public npm registry:

```bash
npm install @leavepulse/ui
```

Peer dependencies to install alongside: `vue` 3.5+, `reka-ui` 2.9+, `tailwindcss` 4,
`tailwind-variants` 3, `motion-v` 2, `@iconify/vue` 5, `@iconify-json/lucide` and
`@internationalized/date`. `@nuxt/kit` is only needed for the Nuxt module.

## Usage

Styling follows the `@nuxt/ui` model: **the consuming app owns Tailwind**, the kit
contributes its `@theme` tokens and a `@source` over its own components. In your
app's main CSS:

```css
@import "tailwindcss";
@import "@leavepulse/ui/css";
```

Then use the components:

```vue
<script setup lang="ts">
import { LpButton, LpModal } from "@leavepulse/ui"
</script>
```

The kit does **not** ship a precompiled stylesheet — your Tailwind build emits the
utilities its components use, scoped via the `@source` globs in the CSS entry.

Apps using the topology canvas (`LpTopologyCanvas`) also import its stylesheet:

```css
@import "@leavepulse/ui/canvas.css";
```

### The app's root

`<LpApp>` mounts what the kit's app-wide pieces need in one tag: the config,
tooltips, the toaster, the `confirm()` host and the `useOverlay()` host.

```vue
<LpApp :config="{ labels: uk }" toaster-position="bottom-right">
  <RouterView />
</LpApp>
```

### Bending it to the app

```ts
app.use(lpConfig(() => ({
  defaults: { button: { size: "sm" }, badge: { menu: false } }, // props, where they are not written
  ui: { modal: { header: "p-4" } },                             // classes of a component's parts
  motion: { level: settings.motion, speed: 1.2 },               // "system" | "full" | "calm" | "off"
  text: "wrap-narrow",                                          // long text wraps on a phone instead of "…"
})))
```

`<LpConfigProvider :config>` says it for a section of a page: a prop on the
component wins, then the nearest section, then the app. `ui` beats the classes
of a component's states too. A component's marked element carries `data-size`,
`data-variant` and `data-tone`, for CSS of the app's own. The whole order, and
the limits: [docs/flex.md](docs/flex.md).

### For AI agents

The package ships a description of itself for an agent writing code against
it: `ai/llms.txt` (an index), `ai/llms-full.txt` (every component's props,
events, slots and an example) and an MCP server over the same catalogue:

```sh
claude mcp add leavepulse-ui -- npx -y -p @leavepulse/ui leavepulse-ui-mcp
```

Its tools: `search_components`, `get_component`, `get_example`,
`list_components`, `get_migration`. The catalogue is generated from the
components' own types and the preview's pages (`npm run gen:meta && npm run gen:ai`).

### Module format

The package is ESM only: `require("@leavepulse/ui")` is not supported. Import
from the package root; `@leavepulse/ui/dist/*.js` also resolves, for a tool
that needs one file (the Nuxt module does), and covers `components`,
`composables`, `layout` and `theme`.

## Configuration

### Theme before mount (plain Vue)

Themes are JSON token sets applied at runtime. Paint the saved one before the
app mounts, so the first frame already has the right colours:

```ts
import { bootstrapTheme, dark, light, nord, useTheme } from "@leavepulse/ui"

bootstrapTheme(dark)
createApp(App).mount("#app")

// later, from a switcher or settings page
useTheme().setTheme(nord)
useTheme().setSystem({ light, dark }) // follow the OS colour scheme
```

`LpThemeProvider` applies a theme to one subtree only (a dark sidebar in a light
app, a live preview). With `transition`, changing its `theme` reveals the new one
with the same circular transition as the page switch, from where the user last
pressed. `revealTransition(update, origin)` runs any repaint behind that reveal.

### Labels and languages

`provideLpConfig` (or `app.use(lpConfig({...}))`) sets the link component that
internal links render (`LpLink`, `LpButton` with `to`/`href`, `LpBreadcrumbs`,
`LpSidebar` items) and overrides the English text the kit renders, per scope:

```ts
import { RouterLink } from "vue-router"
import { lpConfig } from "@leavepulse/ui"

app.use(lpConfig({
  linkComponent: RouterLink,
  labels: { sidebar: { search: "Suche" }, appShell: { openMenu: "Menü öffnen" } },
}))
```

A component's own `labels` prop wins over the configuration.

#### Ukrainian label pack

The kit ships a complete Ukrainian pack, `uk`, with an entry for every label
scope. Pass it once at the root instead of a `labels` prop on each use:

```ts
import { lpConfig, uk } from "@leavepulse/ui"

app.use(lpConfig({ labels: uk }))
// or, inside a component's setup: provideLpConfig({ labels: uk })
```

English stays the components' built-in default, so an app without the pack is
unchanged. To adjust a few strings, layer them on top: a nested
`provideLpConfig({ labels: { table: { empty: "Порожньо" } } })` refines the
scope rather than replacing it, and a component's `labels` prop still wins.

The pack is typed as `KitLabels`, which requires every key of every scope, so a
new label that lacks a translation fails the type check. A test also fails when
a `useLabels("scope", ...)` call has no entry in the pack. Writing a pack for
another language against `KitLabels` gets the same checks.

#### Another language

Every piece of text a component renders belongs to a label scope (`table`,
`videoTrim`, `copyButton`…), and `KitLabels` lists them all with every key.
A pack written as `const de: KitLabels = { ... }` is checked the same way as
`uk`: a scope or a key it misses fails the type check, and a new label in a
later version shows up as an error instead of a stray English word. Partial
overrides need no type: pass only the scopes and keys you change.

### Icons

`<LpIcon name="lucide:check">` renders offline, never through the iconify API.
The kit registers only the icons its own components use (about 20 KB instead of
the whole ~540 KB lucide set). Any other lucide name still renders: the full
collection loads as a separate chunk of your bundle the first time one is
needed, and an empty box of the same size holds the place until then.

Register icons up front when they must be in the server render or must not wait
for a chunk:

```ts
import { registerIcons, registerIconCollection } from "@leavepulse/ui"

await registerIcons(["lucide:rocket", "lucide:server"])  // from the bundled lucide set
registerIconCollection(myIconsJson)                      // any iconify collection
import "@leavepulse/ui/icons-all"                        // the whole lucide set, as before
```

In Nuxt the module does it for you: `icons: "scan"` (default) registers every
`lucide:*` literal found in the app's source, so they are in the SSR markup;
`"all"` registers the whole set, `"kit"` only the kit's own, or pass a list.

### Looks

A theme says what colour and shape things are; a look says what they are drawn
with: an icon set, the character of the motion, and the variant a component
takes when the app names none. Set one with the kit config, app-wide or for a
subtree, and the app's code stays as it is:

```ts
import { lpConfig, useTheme } from "@leavepulse/ui"
import { pixelLook, pixelTheme } from "@leavepulse/ui/look-pixel"

app.use(lpConfig({ look: pixelLook }))  // pixel icons, stepped motion, grid loader, ascii progress, dithered backdrop
useTheme().setTheme(pixelTheme)         // optional: the palette the look was drawn against
```

The pixel look draws a `lucide:*` name with its pixelarticons pair where one
exists (about 490 names) and leaves the rest lucide; its icons ship in the
`look-pixel` entry, so they reach only apps that import it. An explicit prop
(`<LpLoader variant="dots">`) always beats the look. `lpConfig` puts the
look's motion on the document as `data-lp-motion`; a subtree with its own look
sets that attribute on its wrapper.

Every shape reads one corner setting, the theme's `radiusControl`:

- `--radius-control` (`rounded-control`): fields, buttons, menus.
- `--radius-pill` (`rounded-pill`): buttons, tabs, segments, badges, chips
  and switches drawn as capsules. Fully round while `--radius-control` is 6px
  or more, and equal to it below that, so a theme or the studio's "sharp"
  squares a pill button and a tab together with an input. A theme's
  `radiusPill` is the ceiling (`--radius-pill-max`).
- `--radius-field` (`rounded-field`): single-line fields. The control radius,
  or the pill under a look with `shape: "pill"` (graphite, soft), so a field
  matches the buttons beside it; `lpConfig` puts `data-lp-shape` on the
  document, a subtree with its own look sets it on its wrapper.
- `--radius-field-wrap` (`rounded-field-wrap`): a field that wraps onto more
  lines as it fills (LpTagsInput). It is `--radius-field` capped at half a
  single line's height: a pill while it is one line, rounded corners once it
  grows, never an oval.
- `--radius-inner`, `--radius-tile` and `--radius-card` derive from the same
  control and card radii. A look or an app writes `rounded-pill` for a
  capsule, never `rounded-full`, which stays round whatever the theme says
  (keep it for dots, avatars' status marks and other true circles).

A look of your own is a plain object; leave out what you don't change.
`iconPairs` builds the icon table for any iconify set: names the set shares
with lucide pair up, `synonyms` cover the rest, and `only` cuts the set down to
the icons your app renders:

```ts
import { iconPairs, lpConfig, type Look } from "@leavepulse/ui"
import phosphor from "@iconify-json/ph/icons.json"

const mine: Look = {
  name: "mine",
  icons: iconPairs(phosphor, { synonyms: { "trash-2": "trash", settings: "gear" } }),
  loader: "dots",
  backdrop: "contours",
}
app.use(lpConfig({ look: mine }))
```

### Nuxt

```ts
export default defineNuxtConfig({
  modules: ["@leavepulse/ui/nuxt"],
  leavepulseUi: {
    defaultTheme: "Nord",  // fallback when nothing is saved
    themes: "~/themes",    // optional: module whose default export is your TokenSet[]
  },
})
```

The module registers every exported component, paints the saved theme during
SSR (from the `lp-theme` cookie, no flash), and provides `NuxtLink` as the link
component. `theme: false`, `link: false` and `exclude: ["Name"]` opt out.

### Sound

Interface sounds are synthesised (no files), off until the person turns them on
(`LpSoundToggle`, or `lpConfig({ sound: { enabled: true } })`), and come in five
packs: `soft` (default), `glass`, `wood`, `minimal`, `retro`. Every pack says
the same thing with a different instrument:

| Sound | Means | Played by |
| --- | --- | --- |
| `toggle-on` / `toggle-off` | a state turned on / off | LpSwitch, LpCheckbox, LpLiquidToggle, LpChecklist, LpSwipeDeck, a rating cleared |
| `tick` | a detent passed | LpWheelPicker, LpRadialMenu and LpRating keys, a held sortable row moving, a button arming its confirm |
| `pop` | something small added | LpReactions, a star landing in LpRating |
| `done` | finished in place, quietly | a copy (any), LpButton `action` with `feedback`, LpEditable save, LpPullToRefresh, a file done mid-batch |
| `success` | a milestone | a checklist or swipe deck completed, an upload batch finished, a success toast |
| `confirm` | committed after a confirm | LpButton `confirm`, LpSlideConfirm, LpConfirmDialog |
| `remove` | taken away | a `danger` LpConfirmDialog, an upload row removed |
| `drop` | set down | LpSortableList, LpFileTree move |
| `send` | sent | LpChatComposer |
| `open` / `close` | a surface appearing / leaving | LpModal, LpDrawer, LpLightbox, LpRadialMenu |
| `info` / `notify` | something to know / something arrived | an info toast / LpNotificationBell's count going up (`chime`) |
| `warning` / `error` | look at this / that failed | warning and error toasts; failed actions, saves, refreshes, uploads, copies, palette commands; rejected files and tags; a form submit the rules stopped |
| `tap` | a press | LpButton only with `sound: { taps: true }` |

Rules every component follows: a sound marks an outcome, not an attempt (an
action is heard when it resolves); nothing plays at mount or for a value set by
code; keyboard and pointer sound the same; one action makes one sound (a
quieter sound within 120 ms of a more important one is left out, and the same
sound repeats at most every 100 ms, a tick every 70 ms). `muted: ["tick"]` in
the config silences a sound app-wide; `useSound().play(name)` plays one from an
app's own component.

### Back and Forward for overlays

`provideOverlayHistory()` (at the app root, like `provideGlass()`) makes the
browser's Back button close overlays instead of leaving the page:

```ts
import { provideOverlayHistory } from "@leavepulse/ui"

// in App.vue's setup; pass the router so a Back that only closes a dialog is not a navigation
provideOverlayHistory(true, { router })
```

- Opening an `LpModal` or `LpDrawer` (and what is built on them:
  `LpConfirmDialog`, `LpShortcutsDialog`) adds one history entry. Back closes
  the topmost overlay; nested ones close one per press, top first.
- Closing through the UI (close button, Escape, the scrim, the app setting
  `open` to false) takes the entry back out, so Back is never spent on a step
  that shows nothing. A `guard` that keeps the overlay open on Back keeps its
  entry too.
- `LpTabs` inside an open overlay record each switch: Back returns to the
  previous tab before it closes the overlay. Page-level tabs stay out (an app
  keeps those in its URL); `history` on `LpTabs` opts out inside an overlay or
  in on a page without a router.
- Forward after Back does nothing by default: the step is undone at once, so
  no dead entry is left. The kit only sees a boolean `open`, and what the app
  put into the overlay may be gone by then. `history="reopen"` (or
  `provideOverlayHistory("reopen")`) re-opens it on Forward by emitting
  `update:open` true while the overlay is still mounted.
- `history` on a single overlay wins over the app-wide mode: `false` keeps an
  overlay out of history, for one the app already opens from its route query
  (it would otherwise take two entries for one dialog). An overlay the app
  writes into the query with `router.replace` needs nothing: when it closes,
  the address the app left is kept, and the overlay does not open again from
  the entry under it.
- A real navigation (a link, `router.push` to another path) closes the open
  overlays, and the entries they leave under the new page are skipped, so Back
  from it lands on the page in one press. A push that keeps the path (a query
  or hash, such as an overlay driven by the route query) leaves them open.

The URL never changes and the router's own `history.state` data is copied into
each entry. The `router` option is vue-router's instance (anything with a
`listening` switch works): without it the router sees each Back that closes an
overlay as a visit to the page it is already on (guards and `afterEach` run
again, nothing remounts). A Forward onto a kit entry still reaches it that
way, because the entry it starts from belongs to the router. Plain
`pushState` and `popstate` only, so WebKit (Safari, WebKitGTK) works too.

### Window focus and Enter

Every window the kit draws (`LpModal`, `LpDrawer`, `confirm()` and
`LpConfirmDialog`, and what is built on them) follows one focus policy, so
the keyboard lands where a person expects without the app placing it:

| Window | Lands on | Enter |
| --- | --- | --- |
| A confirmation (`confirm()`, an `alertdialog`) | the confirm button | confirms |
| …with `requireText` | the text field | confirms once the text matches |
| …with `hold` (`confirm="hold"` on the button) | the confirm button | has to be held while the fill crosses it |
| A new, empty form (creating) | its first field | in a one-line field: the primary action |
| A form with something filled in (editing, settings) | the window itself, no ring | in a one-line field: the primary action |
| A view (details, a report, a gallery) | the window itself, no ring | nothing |

- The close button (×) never takes the first focus. From the window itself,
  Tab goes to the first control of the body.
- Ctrl/Cmd+Enter presses the primary action from anywhere in the window, a
  textarea included; plain Enter in a textarea is a new line. An open list
  (a select, an autocomplete) keeps Enter for its own pick, and a field opts
  out with `data-lp-no-enter-submit`.
- The primary action is the element marked `data-lp-primary`, else a submit
  button, else the one filled button (`solid`, `action` or `danger` LpButton)
  in the window's footer. The press is the button's own click: a disabled,
  busy or `confirm="hold"` button refuses it as it refuses a pointer.
- On close, focus goes back to the element that opened the window.
- The ring is the browser's `:focus-visible`: shown when the window was opened
  from the keyboard, not after a click, and one per control (a field whose
  shell draws the ring, `data-lp-ring-owner`, keeps it off the input inside).

`initialFocus` on LpModal and LpDrawer overrides the guess: `"primary"`,
`"first-field"`, `"none"` (the window itself), a CSS selector, an element, a
ref or a getter. An element inside marked `data-lp-autofocus` wins under the
default `"auto"`. `enterSubmits={false}` turns the Enter press off. A window
of the app's own gets the same behaviour from `useDialogFocus()`.

```vue
<LpModal v-model:open="open" title="New board">
  <LpInput v-model="name" label="Name" />   <!-- focused; Enter creates -->
  <template #footer="{ close }">
    <LpButton variant="ghost" @click="close">Cancel</LpButton>
    <LpButton :action="create">Create</LpButton>   <!-- the one filled button: primary -->
  </template>
</LpModal>
```

Windows open and close on one motion (`.lp-dialog-motion`, `.lp-scrim-motion`)
and leave as one piece: an app that clears what a window shows in the same
tick it closes it still sees the whole window go, not its footer alone.

### Time and zone

`lpConfig({ time })` sets how the kit writes and counts time, for every
component at once:

```ts
app.use(lpConfig({ time: { locale: "uk", timeZone: "Europe/Kyiv", hourCycle: 24, weekStart: 1 } }))
```

- `locale`: dates and times in that language, under a component's own
  `locale` and over reka's ConfigProvider and the browser's.
- `timeZone`: "today" in the calendars and date pickers, and LpRelativeTime's
  absolute time, in that IANA zone rather than the browser's.
- `hourCycle`: 12 or 24, the default of LpTimeField and LpTimeScrubber (24
  when unset) and of written times.
- `weekStart`: 0 (Sunday) or 1 (Monday), the first column of LpCalendar,
  LpRangeCalendar (and the pickers on them) and LpEventCalendar. A
  calendar's own `weekStartsOn` wins.

### Right-click menus everywhere: the browser's menu on or off

Most kit components carry a right-click menu of their own (copy, open, the
app's `menuItems`), and Shift+right-click passes any of them by to the
browser's. An app decides how far the browser's menu gets through with one
policy, `NativeMenuPolicy`:

- `"allow"` (default): nothing changes. Kit menus where the kit has them, the
  browser's everywhere else, Shift+right-click reaches the browser's.
- `"fallback"`: where nothing has a menu, the kit's page menu answers;
  Shift+right-click still reaches the browser's, as an escape.
- `"off"`: the browser's menu never shows, Shift+right-click included: it
  opens the kit menu like a plain right-click. The one for an app embedded in
  another (a Discord activity, an iframe, a desktop shell), where the host's
  "Inspect" and "Save page as" only break it.

```vue
<LpAppShell :native-menu="isEmbedded() ? 'off' : 'fallback'" :page-menu-items="pageItems">…</LpAppShell>
```

or app-wide, `app.use(lpConfig({ nativeMenu: "off" }))`, read by LpAppShell
and by an `LpPageMenu` without a `policy` (an app without the shell mounts
one `<LpPageMenu />` near its root). `isEmbedded()` says whether the app runs
in another page's frame.

The page menu answers what nothing else took: a text field without a kit
menu gets the kit field menu (Cut, Copy, Paste, Select all), a link Open,
Open in new tab, Copy link, a picture Open, Copy image, Copy image address,
Save, selected text Copy, and a bare spot Back, Forward, Reload, Copy page
link (`pageLink` changes what that copies, for an app shown through a proxy).
The app's items come last on every one: a list, or a function of the
`PageMenuContext` (`target`, `link`, `image`, `field`, `selection`). Labels:
scope `pageMenu`, in every label pack.

Under every policy a long press of a finger keeps the phone's own menu on
text and in fields (selection, paste, look up), and an element marked
`data-lp-native-menu` keeps the browser's menu (a canvas that wants
"Save image", an embedded document).

### Catching a misspelt prop

A prop a component does not declare falls through as an attribute with no
error, so `<LpTooltip text="...">` renders with no tip. `lpPropCheck` warns in
development, and knows `data-*`, `aria-*` and anything the rendered element
takes. The Nuxt module installs it in `nuxt dev` (`propCheck: false` turns it off).
It also reports an `LpButton` showing only its `icon` with no `aria-label`,
`aria-labelledby` or `title` (a `hotkey` gives it a title): `names: false` turns
that part off.

```ts
import { lpPropCheck } from "@leavepulse/ui"
if (import.meta.env.DEV) app.use(lpPropCheck, { ignore: [/^x-/] })
```

vue-tsc also skips unknown props by default. `vueCompilerOptions.checkUnknownProps`
in the app's tsconfig turns that on, but it also reports attributes passed
through on purpose (`id`, `title`, `aria-*`), so it suits a one-off sweep better
than a standing gate.

### A window without a system frame: the app's own title bar

A desktop app that draws its own bar with the window's buttons (Tauri,
Electron) says how tall it is and marks it:

```css
:root {
  --lp-window-top: 40px;
}
```

```html
<header data-lp-window-bar>…minimise, close…</header>
```

Everything the kit draws over the whole window then begins under the bar:
LpModal, LpDrawer (sheets and snap points measure the space that is left),
LpCommandPalette, LpLightbox, their scrims, and toasts at the top. The marked
bar stays clickable while a dialog is open, and a press on it does not close
the dialog. Without the variable nothing changes.

### Glass on WebKitGTK (Tauri on Linux)

WebKitGTK reports `backdrop-filter` as supported and then draws nothing, and on
some GPUs (NVIDIA with the proprietary driver) it runs without hardware
acceleration at all. Call `detectBackdropFilter()` once at startup: glass
panels then turn solid instead of showing the page unblurred.

An app that paints its own wallpaper can keep the frosted look there: hand the
kit the same `background` value and glass panels draw a blurred copy of it,
aligned to the screen, under their tint.

```ts
import { detectBackdropFilter, setGlassBackdrop } from "@leavepulse/ui"

detectBackdropFilter()
setGlassBackdrop("url(/wallpaper.jpg) center / cover no-repeat, #0b0f14")
// A wallpaper blurred ahead of time is cheaper on an engine that blurs on the CPU:
// setGlassBackdrop("url(/wallpaper-blurred.jpg) center / cover", { filter: "none" })
```

Only the wallpaper is softened; live content under a panel stays sharp behind
its tint. Nothing changes in engines where the real blur works.

The same switch turns the blur off by choice, for a "reduce effects" setting or
a weak machine: set the attribute yourself, after `detectBackdropFilter()`,
which rewrites it. Scrims behind dialogs and drawers then only dim, a little
more than usual, and glass panels are solid; no `backdrop-filter` is left to
composite. To keep the glass and drop only the blur behind dialogs, set
`--scrim-blur: 0px` on `:root`.

```ts
import { detectBackdropFilter, NO_BACKDROP_ATTR } from "@leavepulse/ui"

const usable = detectBackdropFilter()
document.documentElement.toggleAttribute(NO_BACKDROP_ATTR, !usable || settings.reduceEffects)
```

### Native scrollbar skin (opt-in)

`LpScrollArea` skins the scroll it owns. For everything it can't — the page
itself, sticky panels, code blocks — opt the whole app into the same look by
importing the native scrollbar skin. It styles the browser's own scrollbars
(brand thumb, thin, rounded) **without** a container, so sticky positioning,
scroll restoration and anchor jumps keep working:

```css
@import "tailwindcss";
@import "@leavepulse/ui/css";
@import "@leavepulse/ui/scrollbar.css"; /* after the tokens — reads --color-brand */
```

Hide a specific scrollbar with the `lp-scrollbar-none` class.

Selected text takes the operating system's accent unless told otherwise (on
Linux that is the GTK theme, so it can come out red or green next to the kit
palette). Opt into the theme's colour the same way:

```css
@import "@leavepulse/ui/selection.css"; /* after the tokens — reads --color-brand */
```

### Unfinished forms: drafts

`useFormDraft({ key, source })` keeps a form across reloads, closed tabs and
expired sessions, and runs the session a dialog needs:

```ts
const draft = useFormDraft({
  key: () => open.value && `draft:ban:${userId.value}`, // empty: off
  source: form,                                          // a ref, or { value, apply }
  omit: ["password"],                                    // never written
  label: () => `Ban for ${name.value}`,                  // for a list of unfinished work
  data: () => ({ route: "ban", params: { id: userId.value } }), // where the form lives
})
function onOpen(record) { form.value = toForm(record); draft.start(record.updated_at) }
async function save() { await api.save(form.value); draft.clear() }
```
```vue
<LpModal v-model:open="open" title="Ban" :draft="draft">…</LpModal>
```

- A draft begun from the same version is put back by itself (`state:
  "restored"`, with "Reset draft"); from another version it is offered
  (`"offered"`, Restore / Discard), and nothing is written over it until the
  person answers. `drop()` after a restore goes back to the snapshot taken by
  `start()`; a form edited back to where it started leaves no draft.
- `LpDraftNotice :draft` draws that anywhere; `LpModal` and `LpDrawer` draw it
  at the top of their body. Wording: the `draftNotice` label scope.
- `useDraftPeek(key)` (reactive) and `hasFormDraft(key)` (a promise) see a
  waiting draft without mounting the form; `listFormDrafts(prefix)` lists
  every unfinished form with its meta (time, base version, label, and the
  app's `data`: a route and its params, plain JSON), and
  `discardFormDraft(key)` forgets one without its form ("Discard" on a row).
- `useFormDraft({ key, value, dirty })` is the bare mechanism, as before.

Drafts stay in the kit's storage on this device. To keep them across devices,
hand in the app's own store:

```ts
app.use(lpConfig({ drafts: { storage: {
  get: (key) => api.drafts.get(key),            // DraftRecord | null
  set: (key, value, meta) => api.drafts.put(key, { value, meta }),
  delete: (key) => api.drafts.delete(key),
  list: (prefix) => api.drafts.list(prefix),    // [{ key, meta }]
} } }))
```

Every change still lands locally at once and reaches the store after a pause
(`debounceMs`, 800 by default). A store that fails keeps the local copy,
marked unsent, and is retried (backing off, and at once when the browser is
back online). On opening, the fresher copy wins by `meta.savedAt`; a copy that
changed on another device or tab while the form is open is offered, never
merged or overwritten in silence.

### The graphite look

A calm working tool: depth from fill rather than borders, one accent for the
primary action, large corners and few lines.

```ts
import { graphiteLook, graphiteTheme, lpConfig, useTheme } from "@leavepulse/ui"

app.use(lpConfig({ look: graphiteLook }))
useTheme().setTheme(graphiteTheme)        // or graphiteLightTheme; both are in the theme studio
```

- `Look.selection: "fill"` (new) marks the selected tab, segment and sidebar
  row with `--color-selected`, a lighter fill of the surface, instead of a
  raised card or the brand; the brand is left to the primary action.
- Buttons, tabs, segments and single-line fields are pills (`Look.shape:
  "pill"`, which sets `data-lp-shape` and points `--radius-field` at the
  pill); cards stand on their fill, no border or shadow; group headings are in sentence case; motion is `spring` with the
  sliding pill.
- New tokens every theme gets, derived from its own colours:
  `--color-surface-inset` (a tile inside a card, `bg-surface-inset`),
  `--color-selected` / `--color-on-selected`, `--radius-tile` (12px under a
  20px card, `rounded-tile`), and the two top steps of the type scale
  `text-metric` (28px) and `text-page` (32px).
- A pill follows the theme's corners: `--radius-pill` is fully round while
  `--radius-control` is 6px or more and equals it below that, so lowering the
  corners (the studio's "sharp") squares pill buttons, tabs, badges and fields
  together with plain inputs. A theme's `radiusPill` is now the ceiling
  (`--radius-pill-max`). Fields read `--radius-field` (`rounded-field`): the
  control radius, or the pill under `shape: "pill"`.

The page structure it was drawn with, usable under any look:

```vue
<LpPage title="Keycards" width="list" :menu="secondaryActions">
  <template #actions><LpButton variant="solid" icon="lucide:plus">Request a key</LpButton></template>
  <template #tabs><LpTabs v-model="tab" :items="tabs" overflow="more" /></template>
  <template #toolbar><LpFilterBar v-model="filters" v-model:search="q" :filters="filterDefs" /></template>
  <LpInsight icon="lucide:clock-alert" tone="warning" title="3 keys expire this week" action="Extend all" @action="extend" />
  <LpStatGroup title="This week" icon="lucide:key-round">
    <LpStat label="Issued" :value="12" :delta="3" />
    <LpStat label="Waiting" :value="3" />
  </LpStatGroup>
  <LpPersonRow v-for="p in people" :key="p.id" :name="p.name" :handle="p.login" :you="p.id === me" :pinned="p.id === me" />
</LpPage>
```

- `LpPage`: widths `read` 760, `list` 1040, `grid` 1240, `full`; one primary
  action top right, the rest in "…" (`menu`); one strip of tabs, one toolbar,
  an optional `#aside` column; a fixed rhythm (24 / 16 / 16, blocks 32 apart).
- `LpSection level="eyebrow"` (capitals, the one place they belong) and `count`.
- `LpStat variant="tile"` and `LpStatGroup` (eyebrow heading, even grid by the
  group's own width).
- `LpTabs overflow="more"`: tabs without room go into "More", which wears the
  open tab's name.
- `LpTabs orientation="vertical"`: the sections list of a master-detail page, a
  column beside the panel with Up and Down, the same marker and `#tab` rows;
  `horizontal-below="md"` gives a phone the strip instead.
- `LpObjectRow` / `LpPersonRow`: rows instead of table lines; `you` and
  `pinned` keep the reader's own row in view while the list scrolls; `menu` opens
  the row's own menu on a right click anywhere on it, and tooltips in `#meta`
  answer the pointer above the row's link. A pinned row in a page that scrolls
  with the window sticks under LpAppShell's header (`--lp-shell-top`).
- `LpObjectRowGroup` (v-model): rows with an `option` as a single-choice
  picker, a radio group with one Tab stop and the arrow keys.
- `LpFilterBar`: search, up to two inline filters, a "Filters" menu with the
  rest, chips with a cross and Reset. `kind: "field"` puts the app's own
  control (a person picker, a date range) in the menu from `#field-<key>`, its
  chip worded by `text`; a filter with `searchFrom` options or more (12) gets a
  search at the top of its menu, matching each option's `keywords`.
- Menus: `search` on LpDropdownMenu or on an item with `children` puts a search
  field at the top of the panel or submenu, matching labels and `keywords`.
- `LpSidebar pinnable`: pins reorder by dragging and from the row's menu, and a
  page dragged into the pinned block is pinned there.
- `LpInsight`: a conclusion with its one action.
- `LpRatingSummary`: the average, stars and a bar per score.
- `LpChart bar-style="soft"`: rounded bars without grid or y axis, `future`
  hatches the slots still to come, a point's own `color` paints one bar.
- `LpSidebar` / `LpAppShell` `compact-labels`: the folded rail as tiles, icon
  over label.

## Components

The list below is generated from the sources (`bun run gen:readme`),
so it always matches what the package exports. The first line of each comes
from the comment that opens the component.

<!-- catalogue:start -->

256 components. The preview (`bun run dev`) shows each one live, with its props, events and slots.

<details>
<summary><b>Basics</b> (50)</summary>

- `LpAccordion`: Sections that fold, as a set: a settings page in groups, a FAQ, the steps of a long form.
- `LpAlert`: A notice in the page's flow: info, success, warning or danger, easing between them when it changes.
- `LpAvatar`: A person's picture, or their initials on a colour of their own when there is none.
- `LpAvatarGroup`: A few faces standing for a crowd: who is in a team, on a call, watching a server.
- `LpBadge`: A short label or count on a tone: a status, a tag, a number of new items.
- `LpBentoCard`: One cell of LpBentoGrid: a visual on top (the default slot), then an icon, a title and a line under it.
- `LpBentoGrid`: A grid of feature cards in different sizes: a landing page's "what you get", a launcher's "what's new".
- `LpButton`: The button, in solid, soft, outline, ghost and danger looks, with loading, an icon-only square and a link mode.
- `LpButtonGroup`: Buttons joined into one control: Start · Stop · Restart, a split button (LpSplitButton), a field with its button.
- `LpCard`: The surface most content sits on, with an optional header, footer and right-click menu.
- `LpChecklist`: A short list of things to do, ticked off as they are done: getting started with a new server, a release's steps, an account's setup.
- `LpCodeBlock`: Code block with lightweight, theme-aware syntax highlighting (codeHighlight.ts — zero deps, synchronous).
- `LpCopyButton`: The one copy button: an icon that turns into a tick for a moment, a tip that says "Copy" and then "Copied", and nothing thrown when the clipboard refuses.
- `LpDeviceFrame`: A screenshot or a live view in a device's frame: a browser window with its address bar, a phone, a desktop app window.
- `LpDivider`: A rule between blocks, optionally with a label in the middle.
- `LpDock`: A row (or column) of icon buttons that swell under the pointer, their neighbours less with distance: the launcher's quick bar of apps, instances or tools.
- `LpEmojiPicker`: Pick an emoji: the picker LpReactions opens, on its own for a message composer, a status or a reaction anywhere.
- `LpEmptyState`: What a list or page shows when there is nothing in it yet: an icon, a line and an action.
- `LpIcon`: Icon — wrapper over @iconify/vue.
- `LpIdenticon`: A face for something that has no picture: a mirrored pixel pattern and a colour, both derived from `seed` (an id, a username, a key's fingerprint).
- `LpLikeButton`: A heart with its count, under a post, a comment, a build someone shipped.
- `LpLink`: A link that renders the app's router link for internal targets and a plain anchor for external ones.
- `LpLoader`: The kit's loading indicator: a spinner, three dots, an indeterminate bar or a 3×3 grid lit corner to corner (the pixel-styled one).
- `LpMasonry`: Items of different heights packed into columns without the ragged gaps a grid leaves: memo cards, screenshots, mod tiles.
- `LpObjectRow`: One object in a list, as a row rather than a table line: what it is on the left (a status icon, an avatar), its name and one line about it, a value on the right (a time, an amount, a countdown), an…
- `LpPage`: The frame of one page: a header (title, a line under it, one primary action on the right with the rest in a "…" menu), one strip of tabs, one toolbar, then the content, in a column of a fixed width…
- `LpPattern`: A quiet pattern behind a section: dots, a grid, diagonal lines.
- `LpPopover`: A floating panel anchored to a trigger, for content that is more than a tip.
- `LpQrCode`: A QR code for a string, drawn as crisp SVG from the kit's own encoder (qrcode.ts): no canvas, no network, no dependency.
- `LpQrScanner`: A QR scanner of the kit's own, not the system's: a live viewfinder from the camera (the rear one first), a calm frame with a scan line drawn in the theme's tokens, and, on a read, the frame flying…
- `LpReactions`: Reactions under a message, a post, a changelog entry: a pill per emoji with its count, the viewer's own ones lit, and a button to add one from a short palette.
- `LpRelativeTime`: A date said the way people say it ("3 min ago", "in 2 h"), kept true as time passes, with the exact date one hover away.
- `LpScrollArea`: Drawn overlay scrollbar (reka ScrollArea).
- `LpSection`: A section heading: a title, an optional line under it and actions on the right.
- `LpShell`: An application frame of the app's own, from parts: the same grid of named areas LpAppShell stands on (shellLayout.ts), with the app deciding what goes in each.
- `LpShellAside`: A column beside the page, in an LpShell: details, a preview, help.
- `LpShellBottom`: A bar at the frame's foot, in an LpShell: a phone's tab bar, a status line.
- `LpShellHeader`: The frame's top bar, in an LpShell: in view while the window scrolls, the top of the card when `inset`.
- `LpShellMain`: The page, in an LpShell: the scrolling region in `scroll="region"`, the body of the card when `inset`.
- `LpShellSidebar`: The frame's side column, in an LpShell: the full height of the window beside the header, or the height under it in `header-first`, in view while the window scrolls.
- `LpSkeleton`: Loading placeholder, in two shapes.
- `LpSkeletonMorph`: The skeleton turns into the content instead of being swapped for it: the placeholder blurs away where it stood, the content sharpens in over it, and the box grows or shrinks to the content's height…
- `LpSlideConfirm`: Slide to confirm: the knob has to be carried the length of the track before anything happens.
- `LpSplitButton`: The usual action, with its variants a click away: "Start ▾" (start, safe mode, with the console open), "Backup ▾", "Deploy ▾".
- `LpSplitPane`: Two panes side by side (or one above the other) with a divider dragged between them: a list and its detail, code and its preview, a log and the filters on it.
- `LpStatus`: What state something is in, as a light and a word: a server online, a bot starting, a region degraded.
- `LpTerminal`: A terminal that plays a short script: "install in one command" on a landing page, an onboarding demo, the empty state of a console tab.
- `LpTooltip`: Tooltip for controls whose meaning is not written on them — an icon button, a truncated value, a disabled action that owes an explanation.
- `LpTooltipProvider`: Shared timing for every LpTooltip below it: once one tip is showing, moving to the next opens it without waiting the delay again.
- `LpTruncate`: Text that may not fit: cut with an ellipsis, and the whole of it in a tip — but only when something was actually cut.

</details>

<details>
<summary><b>Forms</b> (49)</summary>

- `LpAddressInput`: Postal address form — street, optional second line, city, postcode and country — with live suggestions on the text fields and a button that opens a map to drop a pin instead of typing.
- `LpAutocomplete`: Free-text autocomplete — a text field that suggests as you type but never forces a choice.
- `LpCalendar`: Inline month calendar (reka Calendar).
- `LpCheckbox`: A checkbox with a label, including the indeterminate state.
- `LpCheckboxGroup`: Several checkboxes as one value: permissions on a role, flags on a server, the channels a notification goes to.
- `LpCodeDisplay`: A short code a person reads off the screen, types somewhere else or writes down: a one-time sign-in code, a pairing code for a device, a recovery key, a licence key.
- `LpColorPicker`: Colour picker — a trigger showing the current colour, and a popover holding a saturation/value field, a hue rail, an optional alpha rail, a hex field and a row of presets.
- `LpConfigForm`: A structured editor for a configuration file: each key a field of its type (a switch, a number, a choice, a list, a map, or the raw text for what the catalogue does not know), grouped into folding…
- `LpDatePicker`: Date field + calendar popover.
- `LpDateRangePicker`: Range field + popover: presets on one side, a range calendar on the other.
- `LpDraftNotice`: What a `useFormDraft` session is doing, said where the form starts.
- `LpDropzone`: A place to put files: drop them, click to browse, or paste from the clipboard.
- `LpEditable`: Text that is edited where it stands: a server's name in its header, a channel's topic, a note on a row.
- `LpFormField`: Form-control wrapper: label + the control (default slot) + hint/error.
- `LpImageEditor`: Straighten-and-crop for a picture on its way to being uploaded.
- `LpInput`: A text field with a label, hint, error, icons, a clear button and leading or trailing slots.
- `LpLiquidToggle`: A switch with some give: the thumb stretches as it runs across, wobbles as it lands, and the colour pours in behind it from the side it left.
- `LpMapPicker`: Point picker on a raster tile map — drag to pan, wheel or the buttons to zoom, click to drop the pin, arrows and +/−/0 from the keyboard.
- `LpMcText`: Minecraft formatted text drawn as the game draws it: the colours, bold, italic, underline, strikethrough and the shimmering "obfuscated" text, from the markup a server's files use (`legacy` § codes…
- `LpMcTextInput`: A text field for Minecraft formatted text (a MOTD, a plugin message, a translation string) that writes the markup for the user: pick a colour, a gradient across the selection, bold, italic, underli…
- `LpNumberField`: A number field with steppers, limits and locale-aware formatting.
- `LpOtpInput`: One-time-code input (TOTP / 2FA).
- `LpPasswordInput`: A password field with a show/hide button.
- `LpPasswordStrength`: How strong the password being typed reads: four segments filling and changing colour, the level's word, and optionally the checklist of rules ticking off as they are met.
- `LpPhoneInput`: Phone number field — a country picker (flag + dial code) fused with a free-text number input.
- `LpRadio`: One radio button; LpRadioGroup holds a set of them.
- `LpRadioGroup`: A set of radio buttons for one choice among a few.
- `LpRangeCalendar`: Inline range calendar (reka RangeCalendar).
- `LpRangeSlider`: Two thumbs on one track: a range rather than a value.
- `LpRating`: A score out of a few stars: how a release went, how good an answer was, a review.
- `LpRepeater`: Repeatable form rows with add and remove buttons and a stable identity per row.
- `LpSecretField`: A value someone must be able to read and copy but should not have on screen by default: an API key, a bot token, a webhook secret, a recovery code.
- `LpSegmented`: Segmented control — a compact bar of mutually-exclusive options with a sliding pill marking the selection (iOS-style).
- `LpSelect`: One select to rule them all — built on reka-ui Combobox.
- `LpSignaturePad`: A signature, drawn with a finger, a pen or a mouse: a delivery accepted, a contract agreed, a change approved.
- `LpSlider`: One value on a track, dragged or stepped with the keys.
- `LpSwitch`: An on/off switch with a label.
- `LpTagsInput`: Free-form list of short values: emails, labels, hostnames.
- `LpTaskBadge`: Background work, from anywhere in the app: a small button in the header with a spinner and how many tasks are going, and the tasks themselves in a popover (LpTaskList).
- `LpTaskList`: Work in progress that is not a byte count: an import, a backup, a job on a server.
- `LpTextarea`: A multi-line text field that can grow with its content.
- `LpTimeField`: Time-of-day field: hour and minute segments, typed or stepped with the arrow keys (reka TimeField).
- `LpTimeScrubber`: A time of day picked by scrubbing a ruler: the time reads off a fixed mark in the middle, and the ruler slides under it.
- `LpTreeSelect`: A pick from a tree: a permission node, a region then its node, a category path, a folder.
- `LpUploadList`: Files being uploaded, each with its own bar: a world, a modpack, a backup.
- `LpVideoCompress`: Trim and shrink a video on the person's own machine before it is uploaded.
- `LpVideoPlayer`: A video with the kit's own controls instead of each browser's: the same look in Chromium, Firefox and the launcher's WebKitGTK, in both themes.
- `LpVideoTrim`: Pick a stretch of a video, and optionally a rectangle on its picture, for a server to cut (ffmpeg) or blur.
- `LpWheelPicker`: A drum of choices turned to the one wanted: an hour, a minute, a count, a country, on a phone above all, where a dropdown's list is a long way from the thumb.

</details>

<details>
<summary><b>Data</b> (50)</summary>

- `LpActivityLine`: A hairline along the edge of a card, table or page that says "something is happening here": a sweep while the length of the work is unknown, a fill once it is, a quick run to the end and a fade whe…
- `LpBarList`: A ranking as bars: top players by playtime, plugins by tick time, worlds by disk, mods by size.
- `LpCarousel`: A row of slides seen a few at a time: screenshots of a release, plans side by side, a gallery of servers, onboarding cards.
- `LpCatalogItem`: One entry of a catalogue a user picks from: an app store, a plugin or theme marketplace, a template gallery, a list of mods or game servers.
- `LpCategoryBar`: A straight bar cut into bands, with a marker at the current value: TPS against red / amber / green, RAM headroom, ping bands.
- `LpChart`: Token-driven SVG chart: line, area and bar off one data shape.
- `LpConsoleInput`: The line under a server console where commands are typed: RCON, a bot's shell, an admin prompt.
- `LpCountdown`: Time left until something: "resend the code in 0:42", "maintenance in 2d 3h", "the lobby closes in 4:59".
- `LpDataList`: Facts about one thing, as label and value pairs: a server's address, region, uptime and version; an account's id, plan and creation date.
- `LpDelta`: A change at a glance: "+12%" in green, "−3 ms" in green when lower is better, for a table cell, a list row, a KPI card's corner.
- `LpDiff`: What changed between two texts, line by line: server.properties before and after an edit, a config in the audit log, a migration's preview before Apply.
- `LpEmailPreview`: A letter the way mail apps show it: wide or on a phone, in light or dark, with pictures or without, or its plain text.
- `LpEventCalendar`: A month with what is planned in it: scheduled restarts, backups, wipes, events, maintenance.
- `LpFileTree`: File/folder tree — the kit convention for browsing a hierarchy of files so apps stop re-implementing indent math, chevron state and tree keyboard rules.
- `LpFilterBar`: Search, filters and the view in one strip, with no more than about five controls in sight: the search field, a button for each of the one or two filters used every time (`inline`), a "Filters" butt…
- `LpGauge`: One reading within a range, drawn as a dial: CPU load, disk use, a score.
- `LpHeatmap`: Values on a grid, as shades: players online by hour × weekday, incidents a day, requests per node per hour.
- `LpImageAccordion`: Pictures in a row of narrow panels; the one pointed at (or focused) opens wide while its neighbours give way around it, the row keeping its width: a portfolio, a set of maps, the worlds of a server.
- `LpImageCompare`: Two pictures of the same thing, one over the other, split by a divider that is dragged across: a theme before and after, a compressed image against the original, a map from two dates.
- `LpInsight`: A conclusion with the action it calls for, where a figure alone would leave the reader to work it out: "2 h 10 min short of this week's norm" over "Best window: today from 20:00", with "Remind in D…
- `LpJsonView`: A JSON value as a tree to read: an API reply, a player's data, a webhook's body, a config.
- `LpLightbox`: Full-screen image viewer — the Discord-style lightbox: click a thumbnail, the image fills the screen, arrows step through the set, the wheel zooms toward the cursor over the picture and pages throu…
- `LpLogViewer`: Terminal-flavoured log stream.
- `LpMediaGallery`: A grid of thumbnails that opens into the lightbox.
- `LpNumberFlow`: A number whose DIGITS roll, like an odometer.
- `LpObjectRowGroup`: A list of LpObjectRow (or LpPersonRow) rows to pick one from: a server for a job, a person to hand a case to, a plan.
- `LpPagination`: Page navigator.
- `LpPersonRow`: A person in a list: avatar, name, their handle or a line of chips, and a value on the right (voice time this week, a norm, a rank).
- `LpPie`: Shares of a whole, as a pie or a donut.
- `LpPipeline`: A run of jobs and the state each one is in: a deploy, a CI workflow, a server being provisioned.
- `LpProgress`: One determinate value, drawn as a bar or as a ring.
- `LpPullToRefresh`: Pull a list down from its top to load what is new: a feed, an inbox, a list of servers, on a phone above all.
- `LpQuestion`: A question that waits for one answer: an assistant that has to know before it goes on, a colleague's approval, a step of a setup.
- `LpQuota`: "Used of limit": storage, seats, API calls.
- `LpRatingSummary`: Ratings at a glance: the average large, the stars under it, how many ratings it is of, and a bar for each score from the top down, so a 4.2 made of fives and ones reads differently from a 4.2 made…
- `LpResultList`: Search results to browse and pick from: a search field, the app's filters, a count, the results as a list or a grid, and more of them on demand.
- `LpRevealActions`: A picture (or any block) with its quick actions underneath: pointed at, the content moves aside inside its own frame and the actions are there in the strip it uncovered, on the side the pointer cam…
- `LpRollingText`: Text that CHANGES rather than being replaced.
- `LpShareBar`: Where the whole went: one bar of parts adding up to 100% (time by activity, players by version, disk by world), with a legend that names each part, its amount and its share.
- `LpSortableList`: A list put in order by dragging: steps of a pipeline, rules by priority, favourites, the columns of a view.
- `LpSparkline`: A trend, inline.
- `LpStat`: One headline figure with its label, a change against before and an optional sparkline.
- `LpStatGroup`: A group of metric tiles under one eyebrow heading: "VOICE" over three tiles, "SUPPORT" over two.
- `LpStepMark`: The state of one job as a round glyph: hollow while it waits, spinning while it runs, a tick, a cross, a dash for skipped, a slash for cancelled.
- `LpSwipeDeck`: One decision at a time, from a stack of cards: triage alerts, review suggestions, sort an import, onboarding "is this you?".
- `LpTable`: A data table: sorting, column filters, selection, row menus, a toolbar with the page's controls, export and paging.
- `LpTimeLanes`: Rows on one time axis: what each machine, room or person is taken by, was, and will be.
- `LpTimeline`: What happened, in order: a server's restarts and deploys, an audit log, a backup history, the launcher's patch notes.
- `LpUptimeBar`: Uptime over a period as a row of slices, each coloured by the state it was in.
- `LpWaveform`: A sound as bars, as a voice message shows it: loud moments tall, silence a flat line, the part played in colour and the rest muted.

</details>

<details>
<summary><b>Music player</b> (11)</summary>

- `LpChapterList`: The chapters of a podcast or an audiobook: press one to go to it.
- `LpCoverArt`: Artwork of a track, an album or a playlist: a square that keeps its place while the picture loads, and a drawn stand-in when there is none.
- `LpLyrics`: Lyrics that follow the song.
- `LpNowPlaying`: The whole player: artwork, what is playing, the transport, and beside it the queue, the lyrics or the chapters.
- `LpPlayerBar`: The strip at the bottom of an app that plays music: what is on, where it is, and the transport.
- `LpPlayerButton`: One button of a music player, by what it does, for a layout of your own.
- `LpPlayerControls`: A row of player buttons: shuffle, previous, play, next and repeat, or any others in any order.
- `LpPlayerSeek`: Where the music is, and the way to go elsewhere in it.
- `LpPlayerVoices`: The voices of a recording, one row each on one timeline: who spoke when, who is heard, one of them alone.
- `LpPlayerVolume`: The volume of a music player.
- `LpTrackList`: Tracks to play: an album, a playlist, search results, or the queue itself.

</details>

<details>
<summary><b>Navigation</b> (22)</summary>

- `LpActionBar`: A bar that rises from the bottom of the window to ask for one decision, then leaves.
- `LpActionFan`: A card's own actions, tucked into one of its corners until they are wanted: a node's start / stop / console / settings, a card's share and edit.
- `LpBottomNav`: A phone app's bottom navigation: the main pages along the bottom edge, each a real link (or a button that emits `select`), the current one marked by a bar that slides between them, and "More" last…
- `LpBreadcrumbs`: Where the page sits in the app, as a trail of links.
- `LpCommandPalette`: Command palette (⌘K).
- `LpContextMenu`: Right-click context menu (reka ContextMenu).
- `LpDropdownMenu`: A menu opened from a button (usually a row's "…").
- `LpKeys`: A key combination drawn as keycaps: "Ctrl+K" is two caps, "G I" is G then I.
- `LpPaletteFacts`: A short list of facts in a palette preview: a label, and what it is set to now.
- `LpPaletteHeader`: The head of a palette preview: what kind of thing this is (eyebrow), its name, a line under the name, and a lead paragraph.
- `LpPalettePreview`: The body of LpCommandPalette's `#preview` slot.
- `LpPaletteStats`: A few figures in a palette preview, as tiles: mods and worlds in an instance, downloads and follows of a project, members online.
- `LpPaletteSwatches`: A theme's colours as a strip of swatches on its own surface, for a palette preview of a theme picker: the row says the name, this shows what picking it would look like.
- `LpRadialMenu`: A handful of actions laid out in a ring around the button that opened them: a canvas tool's quick actions, a game's emotes, the "add" button of a board.
- `LpScrollStrip`: A row that scrolls sideways and can be reached with any input: tabs, chips, branch pills, a filmstrip.
- `LpSidebar`: App-shell side navigation.
- `LpSidebarAccount`: Who is signed in, at the foot of the sidebar, and the menu that goes with it: the avatar (or initials), the name and a line under it (a plan, "until 12 May", an email), opening a menu of the app's…
- `LpSidebarCard`: A compact block in the sidebar for what the whole app is about right now: a connection and its server, the plan and its limit, the project being edited.
- `LpSidebarMeta`: The small print at the foot of a sidebar: the version, "Update ready" while a new build waits, and a way to help.
- `LpStepper`: The steps of a flow, with where the person is and which are done.
- `LpTableOfContents`: On-this-page table of contents with scroll-spy.
- `LpTabs`: Tabs with a sliding indicator, counts and dots, and keyboard movement.

</details>

<details>
<summary><b>AI</b> (10)</summary>

- `LpAgentStatus`: What an assistant is up to, as a mark and a line: thinking, searching, writing, waiting on the person, done or failed.
- `LpChatComposer`: Where a message to an assistant (or a person) is written: a box that grows with the text, files attached by the clip, a paste or a drop, and a send button that turns into stop while the answer is c…
- `LpChatMessage`: One turn of a chat: the person's own on one side, the assistant's or someone else's on the other, with who wrote it, when, the files sent with it, and room for its actions, status and the assistant…
- `LpChatThread`: A chat's turns in a column that keeps the newest in view: put LpChatMessage turns (or anything) in it, and give it a height.
- `LpContextMeter`: How full an AI chat's context window is, and with what: a field of dots, one per `per` tokens (20 × 10 by default), where each kind of content (system prompt, tools, messages, files) fills its own…
- `LpFileChips`: Files that were sent, shown with the same chips the composer and the textarea show while they are attached: a sent message's files, a ticket's attachments, a document's uploads.
- `LpGhostInput`: A field that offers the rest of the line as you type, greyed after the caret: a search that knows the common queries, a commit message, a command, a prompt to an assistant.
- `LpMarkdown`: Markdown for chat text, safe to feed while it streams in: an assistant's answer drawn as it arrives, a message from history, a short help text.
- `LpSelectionActions`: AI actions on selected text: select a phrase and a small pill appears under it (above it when there is no room below) with what can be done to it, Explain, Improve, and more behind a chevron.
- `LpThinkingTrace`: How an assistant got to its answer, step by step, then out of the way.

</details>

<details>
<summary><b>Overlays and feedback</b> (8)</summary>

- `LpBanner`: A strip across the top of the app for something everyone on it should know: maintenance tonight, a new version ready, a payment that failed.
- `LpConfirmDialog`: A dialog that asks to confirm an action, with a danger look for destructive ones.
- `LpDrawer`: Side / bottom panel built on vaul-vue (drag-driven drawer over reka's Dialog primitive — same base as the rest of the kit, so accessibility and the token theming carry over).
- `LpHoverCard`: A preview card that opens when the pointer rests on something: a username that shows the profile, a server name that shows its status, a link that shows where it goes.
- `LpModal`: A dialog over the page, stacking above the one that opened it, with a guard against losing unsaved input.
- `LpModalNav`: A dialog whose sections stand BESIDE it rather than inside it — settings, a profile with tabs' worth of detail, a wizard you can skip around in.
- `LpNotificationBell`: Notification bell: an icon button with an unread badge that opens the notification feed (LpNotificationFeed) in a popover on left-click and a quick-action menu on right-click.
- `LpShortcutsDialog`: A keyboard reference, conventionally opened with F1.

</details>

<details>
<summary><b>Motion</b> (24)</summary>

- `LpAnimatedBeam`: Lines between boxes with a light running along them: "how it works" on a landing page (server → agent → panel → Discord).
- `LpCollapse`: Shows and hides content by folding it open and shut: the box grows from nothing to the content's own height (or width), and back.
- `LpDisclosure`: Collapsible "show more" section built on reka Collapsible.
- `LpDynamicIsland`: A small pill that grows into whatever is going on and shrinks back when it is over: an upload's progress, a call, a timer, "deployed".
- `LpGlowBorder`: A gradient that runs round the edge of whatever it wraps.
- `LpHighlight`: A phrase marked the way a pen would: a highlighter sweep, an underline or a circle drawn round it, as it comes into view.
- `LpImageTrail`: Images left behind the pointer as it crosses an area: a landing page's hero, a gallery's cover, a "made with" wall.
- `LpLiquidGlass`: A pane of liquid glass, the way Apple's newest interfaces draw it: the page behind it is not just blurred but bent.
- `LpMagnetic`: Leans what it wraps toward a nearby pointer and lets it spring back when the pointer leaves.
- `LpMarquee`: A row (or column) that scrolls on its own, round and round: partner logos, games supported, testimonials, a news ticker in the launcher.
- `LpMorphCard`: A card that grows into its own dialog and shrinks back into place: a server card into its details, a game tile into its page, a feature into its full story.
- `LpProgressiveBlur`: An edge where content dissolves instead of being cut: the top of a list under a sticky header, the foot of a feed above a floating composer, the end of a row of cards.
- `LpRevealOnScroll`: Content that arrives when it is first scrolled into view.
- `LpScramble`: A value that "decrypts" into place: each character churns through random glyphs and settles, left to right or all at once.
- `LpShaderBackdrop`: A slowly moving decorative background, drawn on the GPU: behind a sign-in screen, a hero, an empty state, a launcher's home.
- `LpShift`: Wraps content whose size is derived from what's inside it, so that everything around it shifts smoothly instead of jumping.
- `LpShinyText`: Accent text with light moving through it.
- `LpSpotlight`: A soft glow that follows the pointer inside whatever it wraps.
- `LpStickyScroll`: A product tour told by scrolling: steps of text go by on one side while the picture beside them stays put and changes to match the step in view.
- `LpSwap`: One piece of content standing in for another: the section picked in a side nav, the step of a wizard, the view chosen in a segmented control.
- `LpTextReveal`: Text that arrives word by word (or letter by letter): each piece fades in, rises a few pixels and comes into focus, one after another.
- `LpTilt`: A tactile 3D-tilt wrapper.
- `LpTypewriter`: Text typed out a character at a time, optionally cycling through several strings: type, hold, erase, type the next.
- `LpVideoBackdrop`: A muted, looping video behind something: a page's hero, a panel, an app's wallpaper.

</details>

<details>
<summary><b>Tours and hints</b> (4)</summary>

- `LpHintExample`: A sample of something that is absent right now, for the tour and "what changed" to point at: nobody left the server, no flag to show.
- `LpHintLayer`: Quiet "new" markers over `v-hint` elements, with a short note when the user reaches for one.
- `LpHints`: Drop-in onboarding: put it once next to the app's root, hand it a hint system, and the tour offer, the "new" dots, "what changed" and nudges all work.
- `LpTour`: A guided walk over the real interface: the target is lit through a dim scrim, a card beside it says what it is, and the user steps through with the buttons or the arrow keys.

</details>

<details>
<summary><b>Theming</b> (6)</summary>

- `LpConfigProvider`: The kit's config for a section of a page, over the app's: denser rows in a sidebar, other words in a widget, another link component in an embed.
- `LpLocaleSelect`: The language picker: each language named in itself ("Deutsch", "Русский"), the kit's packs by default.
- `LpSoundToggle`: The person's switch for interface sounds, for a header or a settings page: a speaker that turns sound on and off, and beside it a chevron that opens the rest (the volume, and which pack, each with…
- `LpThemeProvider`: Applies a theme to a subtree instead of the whole page: a dark sidebar in a light app, a live preview of a theme being edited, an embedded widget that keeps its own look.
- `LpThemeStudio`: The theme, tuned in place: a base theme, any brand colour, corners, control size and motion speed, all applied live, and the result ready to take away as code, JSON or CSS.
- `LpThemeSwitcher`: Theme switcher.

</details>

<details>
<summary><b>Shell, layout and other</b> (22)</summary>

- `LpApp`: The app's root in one tag: the kit's config, tooltips, toasts, confirm() dialogs and useOverlay() overlays, so none of them is forgotten.
- `LpAppShell`: Full application shell: the side navigation rail, a top header bar and the page, which is what scrolls.
- `LpCommandScope`: A registry of commands for LpCommandPalette: what the page and its fields offer, nested scopes first.
- `LpConfirmHost`: Renders the requests made through `confirm()` / `useConfirm()`.
- `LpContextSwitcher`: Which of an app's contexts the rail is showing — a server, a workspace, a machine, a part of the product — and the menu to change it.
- `LpFieldNotice`: The floating note from useFieldNotice: anchored under the nearest `relative` box, over whatever sits below it (usually the hint), so it never moves the layout.
- `LpFrame`: A window of its own inside the page, as LpThemeProvider is a theme of its own: what is rendered in it behaves as if it were the whole screen.
- `LpInfraNode`: A host or service card on LpTopologyCanvas.
- `LpInspector`: The panel beside a table, graph or canvas that shows the selected thing and lets it be edited: one place and one shape for "what is this, and change it".
- `LpLiveRegion`: The kit's one way to speak to a screen reader without showing anything: a hidden status region that reads `text` when it changes.
- `LpLogInspector`: One log entry read closely: a structured payload as a tree, a stack trace with its frames set apart from the error above them.
- `LpNotificationFeed`: A notification feed: the list behind LpNotificationBell, usable on its own for a full "All notifications" page.
- `LpOverlayHost`: Renders the overlays opened through `useOverlay()`.
- `LpPageMenu`: The app's right-click menu for the page itself, and the switch for the browser's own one (see `NativeMenuPolicy`).
- `LpPageScrollbar`: The kit's overlay scrollbar for the document itself, for a page that scrolls the window (LpAppShell's default): the same bar as LpScrollArea's, drawn by the kit over the content instead of the brow…
- `LpPaletteTheme`: The theme editor inside LpCommandPalette's preview.
- `LpServiceNode`: Custom Vue Flow node for a SERVICE inside a host frame on LpTopologyCanvas.
- `LpThemeStudioSection`: One row of LpThemeStudio: a label and its controls.
- `LpToaster`: Where toasts appear; mount it once near the app root.
- `LpTopologyCanvas`: A declarative infra topology graph on Vue Flow (the engine n8n and NetBird use), themed with kit tokens.
- `LpWindow`: A floating panel over the page that the page keeps working under: a log tail beside a dashboard, a console, a reference next to a form.
- `LpWorkspaceSwitcher`: The menu for useWorkspaces: which layout is showing, the others, and making, copying, renaming and deleting them.

</details>

<!-- catalogue:end -->

## Guides

### Block editor

`@leavepulse/ui/editor` is a separate entry: apps that never import it do not
install its weight in their bundles, and its icons register with it.

```vue
<script setup lang="ts">
import { LpRichEditor, defaultEditorPlugins, defineNodeBlock, useCollaboration } from "@leavepulse/ui/editor"

const plugins = [
  ...defaultEditorPlugins({ upload: (file) => api.upload(file) }),
  defineNodeBlock({ name: "rule", component: RuleCard, attrs: { code: "" }, block: { label: "Rule", icon: "lucide:scale", group: "custom" } }),
]
const shared = useCollaboration({ url: "wss://host/docs", room: "doc-42", user: { id, name, color, avatar } })
</script>

<LpRichEditor :plugins="plugins" :collaboration="shared" @outline="toc = $event" />
```

- A plugin is one description: TipTap extensions plus the blocks, marks and
  right-click actions the UI derives from them. The `/` menu, Insert, Turn into,
  the toolbar, the selection bubble and the context menu all read that list.
- Stock plugins: text and marks, Markdown in and out, live preview (the syntax
  of what the cursor or a selection in one block touches shows in place, as
  in Obsidian, and holds still while the mouse is pressed), a block handle
  (`+` and drag) beside the line under the cursor, list items included, that
  steps aside of a list marker and hides when its line scrolls under the
  sticky toolbar, checklists,
  callouts, toggles, columns, tables and images (resized by their edges,
  centred, to a side or floated with text around, captioned; with no width
  set a picture keeps its own size, never wider than the column).
- Headings go from h1 to h6. `textPlugin({ headingLevels: [1, 2, 3] })`
  narrows the menus; a heading outside the list, pasted, imported or already
  stored, takes the deepest allowed level above it (`headingLevelFor`)
  instead of turning into a paragraph. The stored level is never rewritten.
- `renderDocument(source, { plugins })` writes a document as HTML without an
  editor, through the editor's own nodes: from TipTap JSON, a `Y.Doc` or the
  Yjs update bytes a server keeps (`documentJSON` gives the JSON). Headings
  get the editor's ids, images keep their placement and caption inline; wrap
  it in `.lp-rich-doc` for the editor's look in a print view. Needs a DOM
  (pass `document` on a server).
- Without `collaboration` it is a v-model over TipTap JSON. With it the
  document is a shared Yjs one over the standard y-websocket protocol, with
  carets, presence and unsent edits kept in IndexedDB. Until the shared
  document arrives (and no local copy filled it) a placeholder holds its
  place, then the text grows in.
  The `#peer` slot (`{ peer }`) draws each present person in the toolbar, so
  the app can show its own name for them and its own right-click menu.
  Where websockets are blocked, `fallback: { pull, push }` keeps it working
  over plain HTTP: after `after` ms (5000) without a websocket sync it pulls
  the server's changes for the local state vector every `every` ms (3000) and
  pushes local updates; the status reads "polling", presence is not shared,
  and the websocket takes over again once it syncs. Leave `push` out for a
  read-only viewer.
- A trigger (`triggers` on a plugin) is a character that opens the cursor menu
  and what picking does: `/` is the stock one built from the blocks.
  `mentionPlugin` adds `@` and `#` kinds with the app's own search; the chip
  keeps an id and the app's `chip` component draws the current name.
  `commentsPlugin` anchors a thread id to selected text as a mark; the thread
  lives in the app (`create`, `open`), `removeComment` lifts the anchor.
- A block's Vue view takes `NodeViewProps` and renders inside `NodeViewWrapper`
  (and `NodeViewContent` for editable content); they and the `Editor` type come
  from `@leavepulse/ui/editor`, so an app does not add TipTap itself.
- Labels: the `editor`, `editorBlocks` (block, mark, group and action names by
  id), `editorCallout` and `editorImage` scopes; the Ukrainian pack covers them.

### Linked views

A monitoring screen shares one selection, one stretch of time and one followed
trace. `provideLinkedView()` holds them, and each `link*` binder turns them into
the props and listeners of a component it already has, for `v-bind`:

```ts
const view = provideLinkedView()
const canvas = ref()
const table = linkTable(view, { kind: "server" })
const graph = linkTopology(view, canvas, { kind: "server" })
const log = linkLog(view, { kind: "server" })
const chart = linkChart(view, { times })
const pipeline = linkPipeline(view, { kind: "deployment", steps })
```

Picking a row focuses the node and filters the log to its source; a picked log
line becomes a chart annotation; a clicked trace id fills the log search; the
chart's window is the time range the log shows; selecting a deployment opens its
failed steps. A binder with a `kind` answers only to that kind. The log needs
`selectable` and `link-ids`, a chart `zoomable` or `range-selector` to change
the range. `useLinkedView()` reads the view from a child; with none provided it
is private to that panel. The table link holds one row at a time.

### Workspaces, inspector and windows

`useWorkspaces` keeps several named layouts over one `useLayout`; bind
`spaces.controller.layout` to `LayoutCanvas` as usual. Edits save to the active
workspace on their own, and `persist` keeps them across visits. A switch clears
undo: history belongs to one workspace. `LpWorkspaceSwitcher` is the menu for it.

`LpInspector` is the panel beside a table or graph for the selected thing:
`sections` of facts, `#section-<key>` for editing fields, `#empty` with nothing
selected. It sits in the layout. On a phone, put it in an `LpDrawer`.

`LpWindow` is a floating panel the page keeps working under: move, resize, dock
on a screen edge, snap to other windows, `persist` for its place. It stays out
of the modal stack and under dropdowns; it is not a window manager (no
minimising, no taskbar).

### Options and their search

Every option-taking control shares `LpOptionBase` (`value`, `label`,
`description`, `icon`, `image`, `color`, `disabled`, `keywords`). `keywords`
are words an option answers to in a search and never shows: other names, an
id, a translation.

```ts
const languages = [{ value: "de", label: "Deutsch", description: "German", keywords: ["de", "allemand"] }]
```

LpSelect (`searchable`, single or `multiple`), LpAutocomplete, LpTagsInput's
suggestions, LpTreeSelect and LpFileTree's search (`keywords` on a node) find
an option when every word typed appears in its label, description or
keywords, in any order, ignoring case and accents ("е" finds "ё", "e" finds
"é"). `optionMatches(option, query)` is that same test for an app filtering
its own list.

### Renaming in place

`LpEditable` exposes `edit()` and `cancel()`: a "Rename" item in a menu opens
the field (`editable.value?.edit()`), and it waits for a closing menu to hand
focus back first. In `LpFileTree`, `renamable` puts F2 on rows,
`canRename(node)` keeps it off the rows the app cannot rename, and
`validateRename(name, node, siblings)` replaces the file rules (no slash, no
sibling's name) with the app's: return a message to refuse. Why a name is
refused shows beside the field (labels `renameEmpty`, `renameSeparator`,
`renameDuplicate`).

### A sidebar for a small app

A rail with five pages and nothing else reads as unfinished. The pieces that
fill the big apps' rails (a status or plan block, groups with their own "+",
an account at the foot) come with the kit and fold with the rail:

```vue
<LpSidebar v-model="page" :sections="sections" size="lg" resizable persist="app">
  <template #top>
    <LpSidebarCard icon="lucide:shield-check" icon-tone="success" title="Connected"
      sub="Frankfurt · 24 ms" status="online" status-label="Protected">
      <template #trailing><LpSwitch v-model="on" aria-label="Connection" /></template>
    </LpSidebarCard>
  </template>
  <template #footer>
    <LpSidebarAccount name="Mira Kovač" sub="Plus · until 12 May" :items="accountItems"
      version="2.4.1" :update="update" help="https://help.example.com" @sign-out="signOut" />
    <LpSidebarMeta version="2.4.1" :update="update" help="/help" />
  </template>
</LpSidebar>
```

- No `#header`: the rail shows the app's name and initial (or icon) from
  `title` or `lpConfig({ app: { name, icon } })`; `title=""` shows nothing.
  LpAppShell does the same when it has no `#logo`.
- `#top` sits between the header and the nav, outside the nav's scroll, so a
  card there leaves the header at the app bar's height. LpAppShell passes it
  on as `#sidebar-top`.
- `LpSidebarCard`: an icon tile with an LpStatus light on its corner, a
  title, a line under it and one `#trailing` control. With `to`/`href` it is
  a link, with a `select` listener a button.
- `sections[].badge` stands at the heading's end (on a folding group, in
  place of the count it shows while folded); `sections[].action` (`label`,
  `icon`, `to`/`href` or `onSelect`) is a "+" beside the heading, shown on
  hover and focus and always on touch.
- `size` (`sm`, `md`, `lg`; `railSize` on LpAppShell) sets the rows' height,
  text and the air between groups: `lg` for a short nav.
- `LpSidebarAccount`: avatar or initials, name, a line under it, and a menu
  of the app's `items`, then Help (`help` address or a `help` listener),
  "Restart to update" while `update` (the object `useAppUpdate` returns)
  has a build waiting, and Sign out (a `sign-out` listener), the version at
  its foot. The avatar carries a dot while an update waits.
- `LpSidebarMeta`: the same version, update and help as a row, for an app
  without accounts or one that wants them in sight. They are two components
  because an app may have either without the other; they share the
  `sidebarMeta` label scope, so "Help" and "Restart to update" are translated
  once.
- In the icon rail every block keeps its place: the card is its icon and
  light, the account its avatar, the section action an icon under the group,
  the meta row its icons, each with the rest in a tooltip. The blocks learn
  the rail's state from the sidebar they are in (or a `compact` prop), and the
  fold is the rail's width easing while their words fade; nothing remounts.

### Forms: repeatable rows and clearable inputs

`LpRepeater` supplies add/remove controls and stable row identity. Its slot owns
the fields and validation; internal keys never become part of the saved model.

```vue
<script setup lang="ts">
import { ref } from "vue"
import { LpInput, LpRepeater } from "@leavepulse/ui"

const volumes = ref([{ name: "data", mount: "/var/lib/app" }])
const emptyVolume = () => ({ name: "", mount: "" })
</script>

<template>
  <LpRepeater v-model="volumes" :create-item="emptyVolume" label="Volumes">
    <template #default="{ item, disabled }">
      <div class="flex gap-2">
        <LpInput v-model="item.name" label="Name" :disabled="disabled" />
        <LpInput v-model="item.mount" label="Mount path" :disabled="disabled" />
      </div>
    </template>
  </LpRepeater>
</template>
```

For immutable reloads, pass `item-key="id"` (or a function returning a unique
string/number). Without a business key, rows retain identity while the same
objects are edited, reordered or removed. The slot also provides `index`,
`update(nextItem)` for immutable edits and `remove()`. `labels` overrides
`add`, `remove` (`{index}` is one-based) and `empty`; app-wide labels use the
`repeater` scope. The `empty` slot replaces the empty-list text.

`LpInput clearable` adds a clear button that keeps focus in the input, respects
disabled/read-only state, and can be combined with the `trailing` slot. Its
button text comes from `labels.clear` or the app-wide `input` label scope.

### Tables: the page's own controls in the toolbar

`LpTable` keeps one bar above the rows: the filter chips, the row count and
Export (`exportable`) sit there, and the `#toolbar` slot puts the page's own
controls (a search box, segmented filters, selects) on the same line, instead
of a second bar of the page's above the table's.

```vue
<LpTable :columns="columns" :rows="rows" exportable>
  <template #toolbar>
    <LpInput v-model="query" placeholder="Search" />
    <LpSegmented v-model="status" :options="statuses" />
  </template>
</LpTable>
```

### Tables: cards, lists and groups

The same rows and tools (sort, filters, selection, the row menu, export,
grouping, the palette) draw three ways. `layout` (v-model) is `table`, `cards`
or `list`; `layouts` offers a switch in the bar, remembered with `persist`;
`layoutBelow` turns a table into a list while the table itself is narrower than
that many px, so a phone gets one line per row. Cards and lines are built from
the columns and their `#cell-*` slots (a column's `list` says how it reads in a
line); `#card` and `#line` draw them yourself.

`groupBy` puts rows under a heading per value. Groups follow the row order, so
a sort reorders them; `groupOrder` holds them in place while the rows sort
inside: the values in order, or a compare on two values.

```vue
<LpTable
  :columns="columns"
  :rows="servers"
  :layouts="['table', 'cards', 'list']"
  :layout-below="480"
  group-by="kind"
  :group-order="['service', 'data', 'edge']"
  persist="servers"
/>
```

A column with `truncate` takes the width the other columns leave and cuts long
text with an ellipsis instead of widening the table: a name or a path beside
narrow action columns on a phone. Cut values show whole in a tip (LpTruncate),
in the `table` layout, a list line and a card alike, also with virtual rows and
after the columns are resized. The tip opens on hover and while the row has
keyboard focus; a cut cell is no Tab stop of its own (LpTruncate's
`tabStop: false`), so a table of long names keeps one stop per row. A `#cell-*` slot is cut by the cell; put an
LpTruncate in it for the tip.

```ts
const columns = [
  { key: "package", label: "App", truncate: true },
  { key: "actions", label: "", nowrap: true },
]
```

Column headers read in spaced capitals by default. `headerCase="none"` writes
them as given, at normal letter spacing (`"upper"` asks for capitals). Unset, the
theme decides: set `--lp-table-header-transform: none` and
`--lp-table-header-tracking: normal` on `:root` or a wrapper to change every
table below it, and the prop still wins per table. LpTableOfContents does the
same for its heading with `headingCase` and `--lp-toc-heading-*`.

### Long lists: virtual rows

LpTable (its `table` and `list` layouts), LpDataList and LpChecklist draw only
the rows in view when given one of two props, with spacers standing in for the
rest, so a thousand rows cost what a screen of them costs:

- `virtualRowHeight`: every row is exactly this tall in px; nothing is measured.
- `virtualEstimate`: rows are about this tall; each drawn row is measured and
  remembered by its key (a removed row does not hand its height to another).
- `virtualOverscan`: rows drawn beyond each edge of the view (6).

The rows scroll in the nearest scrolling ancestor of the list (an
LpScrollArea, any `overflow: auto` box, the component given a `max-height` and
`overflow-y-auto`) or the page; LpTable's `table` layout keeps its own scroll
area. The first row wholly in view is held in place while rows above it are
measured or change, so the text being read does not jump, in Chromium and
WebKitGTK alike (the browser's own scroll anchoring is off on the list).
Windowed rows do not fade in or slide; LpChecklist becomes one Tab stop whose
arrow keys, Home and End reach every step and scroll it into view.

For a list of your own, such as LpObjectRow lines with a switch,
`useVirtualRows` is the same machinery:

```vue
<script setup lang="ts">
const list = ref<HTMLElement | null>(null)
const rows = useVirtualRows({ count: () => apps.length, key: (i) => apps[i].id, rowHeight: 56, list })
</script>

<template>
  <div class="h-96 overflow-y-auto">
    <div ref="list">
      <div v-if="rows.range.value.before" :style="{ height: `${rows.range.value.before}px` }" />
      <LpObjectRow
        v-for="i in rows.rows.value"
        :key="apps[i].id"
        v-bind="rows.rowAttrs(i)"
        :icon="apps[i].icon"
        :title="apps[i].name"
      >
        <template #trailing><LpSwitch v-model="apps[i].on" :aria-label="apps[i].name" /></template>
      </LpObjectRow>
      <div v-if="rows.range.value.after" :style="{ height: `${rows.range.value.after}px` }" />
    </div>
  </div>
</template>
```

`estimate` in place of `rowHeight` measures the rows; `scrollToIndex(index)`
brings a row in and resolves once it is drawn. `rows` is the window plus the
row holding focus, which stays drawn when the wheel takes it out of view (so
the arrow keys go on from it), and `keep` keeps one more, a roving tab stop.
LpTable, LpDataList, LpChecklist and LpFileTree all do this. The window maths alone are
exported too: `rowWindow` (fixed rows), `rowOffsets`, `rowAt` and
`measuredWindow` (measured rows).

A list that knows how many rows it has before they arrive, such as an inbox of
thousands fetched a page at a time, gives LpTable or LpDataList `virtualTotal`
beside `rows` or `items`, which hold the rows loaded so far:

```vue
<LpTable :columns="columns" :rows="dialogs" row-key="id" :virtual-row-height="44" :virtual-total="5000" @load-rows="({ start, end }) => loadDialogs(start, end)" />
```

The scrollbar is the whole list's from the start; the rows not loaded yet are
windowed like the rest and drawn as placeholders (pulsing cells by default, or
the `unloaded` slot with the row's `index`; the `unloaded` ui part styles them);
`loadRows` gives the `start` and `end` of the unloaded rows in view, overscan
included, each time that run changes. Append what arrives and the placeholders
turn into rows by index. `useVirtualRows` takes `total` the same way, and gives
`size`, `isLoaded(index)` and `unloaded` (that same run) for a list of your own.
`total` counts only while windowing is on. LpSelect windows its own options:
past 300 (`virtual`, a number or true) it draws only the ones in view.

### Long waits: elapsed time and calling the viewer back

A wait that runs for minutes (a server being created, a deploy, a reply) says
how long it has run, says when that is longer than usual, and calls the viewer
back when it ends in a tab they left:

```ts
const wait = useElapsed(() => job.startedAt, { stale: 90_000, active: () => !job.done })
const attention = useAttention()
watch(() => job.done, (done) => done && attention.call({ title: "survival-01 is ready", body: "The server finished starting." }))
```

- `useElapsed(since, options)` gives `ms`, `label` ("42s", "1m 12s", written
  like LpCountdown and LpPipeline write spans, with the `time` label scope's
  units; `format: "clock"` gives "1:12"), `stale` once the wait has run past
  `stale` ms and `staleIn` until then. The clock is `useNow`: it ticks on the
  elapsed second, only while there is a start and `active` holds, and not in a
  hidden tab; `active: false` freezes it, so a finished job keeps its time.
  `elapsedAt(since, now, stale)` is the same answer as a pure function. What
  "taking longer than usual" says is the app's.
- `useAttention({ interval, notify })` gives `call(message)`: from a tab that is
  hidden or not focused it flashes the tab title between the message (`flash`,
  or `title`) and the page's own title, and with notification permission sends
  a system notification (`title`, `body`, `icon`, `tag`). Both stop when the tab
  is focused again or the notification is clicked, and the title the page set
  meanwhile is the one put back. In a focused tab `call` does nothing and
  returns false. `requestPermission()` asks (from a click: browsers refuse
  otherwise); `permission` and `calling` are refs; `clear()` stops a call early.
  One call runs at a time per document.

When the wait fails, LpInsight says so with its one action ("Retry") and folds
the details for support under a quiet "Details" beside it: `more` holds the
text (shown in monospace with a copy button, `v-model:more-open`), the `more`
slot takes markup instead, and `#secondary` puts a quiet control of your own in
the toggle's place.

### Clipboard feedback

`useClipboard().copy(text, { toast: true, errorToast: true })` says the kit's
own "Copied" and "Couldn't copy" through the toaster, taken from the
`copyButton` label scope, so a translated app (or the `uk` pack) covers them
without every call passing its own strings. A string instead of `true` says
that string. `COPY_LABELS` is the shared English default.

### Mentions under the caret, and the file picker

`mentions` on LpTextarea and LpInput opens suggestions where the person types:
each source is a trigger character and a search (which may be async).

```ts
const mentions: MentionSource[] = [
  { char: "@", search: (q) => api.people(q), insert: (p) => `<@${p.id}> ` },
  { char: "#", search: (q) => channels.filter((c) => c.label.startsWith(q)) },
]
```

```vue
<LpTextarea v-model="text" :mentions="mentions" @mention="(pick) => track(pick.item)" />
```

The list sits under the trigger (above it when there is no room), measured
from a mirror of the field as LpSelectionActions' pill is. ↑ ↓ walk it, Enter
or Tab put one in, as typing would (on the field's undo stack, with an `input`
event), Escape closes it until the caret leaves that trigger. While it is open
those keys are the list's, so a chat composer's Enter does not send. A source
may allow `spaces` in its query and ask for a `minLength`; `#mention` draws a
row; the words are the `mentions` label scope.

`pickFiles({ accept, multiple, directory, capture })` opens the browser's file
picker from any press (a menu item, a command) and resolves with the files,
`[]` when it is dismissed. Nothing goes in the template: the input lives only
while the dialog is open. useAttachments' `pick`, the chat composer's clip and
the editor's image button open it the same way.

### Pressable rows and cards with actions inside

A row or card that opens something and also holds buttons of its own must not
put those buttons inside its own button. LpObjectRow and LpCard both stretch a
link (`to`, `href`) or a button (`@select`) over themselves beneath the
content and lift the controls inside above it: a press on "Duplicate" is the
button's, a press anywhere else opens the card, and Tab reaches the card's
surface first, then its controls. Name what opens with `label` (a row falls
back to its `title`, a card to `menuTitle`). LpObjectRow's default slot is a
free body that wraps over as many lines as it needs, under the title and
`sub`. For the same shape on a chip, LpBadge takes `interactive` (`pressed`
for a toggle, `to`/`href` for a link), and LpButton's `variant="link"` is a
button drawn as a text link for an action inside a sentence.

### Video: playing, trimming and shrinking before upload

- `LpVideoPlayer` is a video with the kit's own controls, the same in Chromium,
  Firefox and WebKitGTK. Its full screen takes the whole player, so the controls
  and menus come along. With `fit` it sizes itself to a box (a lightbox stage, a
  card of fixed height) without upscaling past the video's own size; a height
  cap belongs on that box, not on the player.
- Wherever a kit component plays something, it takes a `MediaInput`: an address, a
  `Blob`, a `MediaStream`, or a function that opens the source on the element it is
  given and returns how to let go. That is where hls.js or an app's own decoder goes,
  once for the app with `lpConfig({ media: { open } })`. See [docs/media.md](docs/media.md).
- `LpVideoTrim` picks a stretch (`v-model:range`, seconds) and optionally an area
  of the picture (`v-model:region`, fractions of the frame) for a server to cut
  or blur. Nothing is cut in the browser.
- `LpVideoCompress` trims and shrinks a video on the person's own device before
  it is uploaded, so the upload costs only the part that matters. A preset picks
  the height and bitrate, or a target size, and the estimate shows the ceiling
  against the original. `done` hands back an MP4; `skip` keeps the original.
  Encoding uses WebCodecs (hardware encoders where the device has them) through
  `mediabunny`, which is loaded only when a video is first encoded. A browser
  without a video encoder only offers the original.

```ts
import { canTranscodeVideo, estimateTranscodedBytes, probeVideo, transcodeVideo } from "@leavepulse/ui"

if (await canTranscodeVideo()) {
  const out = await transcodeVideo(file, { range: [12, 40], maxHeight: 720, onProgress: (f) => (progress.value = f) })
}
```

Re-encoding never raises the bitrate above the source's, and the sound is kept
(AAC, or Opus where the browser has no AAC encoder).

### App shell: pages without its chrome

A screen that must not show the app's frame (onboarding, sign-in, a pairing or
QR screen, a full-screen editor) stays inside LpAppShell with `bare`: the rail,
header, row of sub-pages, bottom bar and aside slide off their edges and fade
while the page widens into the room, and come back the same way, with nothing
remounted. The page keeps clear of the safe area on every side. The shell does
not read the router, so the route decides:

```vue
<LpAppShell :items="items" :path="route.path" :bare="!!route.meta.bare" bottom-nav>
  <RouterView />
</LpAppShell>
```

A phone app whose pages carry their own large title drops the header below
`mobileBreakpoint` with `header="desktop"` (`false` drops it everywhere);
`--lp-shell-top` loses it there too. The bottom bar shows More only when the
drawer behind it holds something the bar does not (`bottomMore` forces it).

### App shell: a lower header

`headerHeight` sets the height of LpAppShell's header (4rem by default):
`:header-height="40"` for a desktop window's bar. The rail's header, the row of
sub-pages, `--lp-shell-top` and `--lp-page-height` follow it, and a new
value eases in. It is the variable `--lp-header-height` on the shell's root, so a
breakpoint can set it from a class: `class="lg:[--lp-header-height:2.5rem]"`.
LpShellHeader and LpSidebar read the same variable in a frame of the app's own.

### App shell: a phone held sideways

A phone on its side has about 360px of height, and a bar along the bottom eats
a large share of it. There LpAppShell stands `bottomNav` up as a rail on the
rail's side, as native apps do: each page an icon over a short label, the
current one marked by a tile behind its icon, More last when it shows. The rail
keeps clear of the notch and of the system's Back strip (`--lp-safe-*` and
`--lp-gesture-inset-left` / `-right`), the page takes back the bar's height
and gives the rail its width (`--lp-shell-bottom` is 0 there), and turned
upright the bar returns. The bar or rail slides in from its edge at its new
place while the page eases into the room, nothing under reduced motion. It
hides in `bare` like the bar, and `--lp-shell-top`, the button back to the top
and the page's safe-area padding follow it.

It is on by default with `bottomNav`: a phone app that keeps its bar in
landscape gives the page half its height or less, and no app wants that by
choice. `bottom-nav-landscape="bar"` keeps the bar for an app whose landscape
screen is laid out around it (a player with controls along the bottom). A wide
short window (a laptop browser window dragged short) is not a phone: from
`mobileBreakpoint` up the full rail shows as ever.

"Phone landscape" is defined once in the kit: `(orientation: landscape) and
(max-height: 32rem)`. Plain `landscape` also matches every desktop window. An
app reads it as `PHONE_LANDSCAPE_QUERY`, as a ref with `usePhoneLandscape()`
(false until mounted, like `useMediaQuery`), or in classes with the
`phone-landscape:` Tailwind variant the kit's CSS defines, so the app needs no
`@custom-variant` of its own:

```vue
<div class="grid grid-cols-1 phone-landscape:grid-cols-2">…</div>
```

LpBottomNav draws the rail itself with `orientation="vertical"` (and `edge`),
for an app with a shell of its own.

### Gestures and sideways rows

Every drag, swipe, pinch and long press in the kit runs on one engine, so they
draw the line in the same place: a press becomes a drag past the slop (8 px for
a finger, 4 for a mouse), nothing is captured or prevented before that (a click
on what is under it still lands), a drag swallows the click it ends with,
velocity is read over the last 100 ms, and a pointer the browser takes back, a
second finger or Escape ends it as `cancelled`.

```ts
import { useGesture, shouldDismiss } from "@leavepulse/ui"

const card = ref<HTMLElement | null>(null)
const x = ref(0)
useGesture(card, {
  axis: "x", // a press that starts vertical is let go, so the page scrolls
  onDrag: ({ movement }) => (x.value = movement.x),
  onDragEnd: ({ movement, velocity, cancelled }) => {
    const away = !cancelled && shouldDismiss({ offset: movement.x, velocity: velocity.x, size: 320 })
    x.value = away ? 400 : 0
  },
})
```

- `createGesture(options)` returns the handlers to bind yourself, for an element
  that composes them with others. `onPinch`, `longPress`, `onTap` and `onSwipe`
  sit beside the drag callbacks. `followWindow` follows a press started from
  another element's handler on its window, and `claim` makes an ancestor's
  gesture on the same press stand down once this one drags.
- `holdToDrag` is "hold, then drag", the way a phone selects text: a finger
  (or the presses `when` picks) holds still for `HOLD_TO_DRAG_MS` first, and
  moving before that lets the page scroll. Once the hold lands the page stops
  scrolling under the finger (`onHold`), and the drag starts when it moves on;
  a finger that keeps still is left to the context menu. A mouse drags as soon
  as the hold lands, and `delay: 0` drags on the press. LpRangeCalendar and
  usePaintSelect use it.
- `pageAfterSwipe` and `rubberClamp` make "swipe between items", `glide` coasts
  after a fling, and `createDragSession` makes the same decisions from touch
  events where pointer events cannot be used (a pull from the screen edge must
  stop the page scrolling mid-gesture).
- An element dragged by finger needs `touch-action` that leaves it the gesture
  (`touch-pan-y` for a sideways one inside a page that scrolls), or the browser
  takes the touch and the drag ends cancelled.
- Side drawers use it both ways: a pull from within `edgeSize` (72 px) of the
  edge opens one, with the panel's edge under the finger; a swipe on the panel or
  on the scrim closes it. Both complete past a share of the panel or on a flick
  and spring back otherwise.
- Top and bottom sheets drag on the same engine and close by the same rule:
  past `closeThreshold` (a quarter by default, `DISMISS_RATIO`) or on a flick
  toward the edge. The flick is the finger's speed as it lets go, so a drag
  that rests and then flicks closes; a touch the browser cancels settles
  rather than leaving the sheet where the finger was. They show their handle
  unless `handle` is false; a mouse drags them by the handle or the header.
  With `snapPoints` (fractions of the screen's height or px lengths, smallest
  first) the sheet is as tall as the point it rests on, so its body scrolls
  within what shows: a slow release rests on the nearest point, a flick moves
  one point on, below the smallest it closes by the same rule, and a tap on
  the handle steps to the next point. Toasts swipe away toward their side by
  that rule too.
- Android's gesture navigation owns the screen's edges: a swipe starting there
  is the system's Back, not the drawer. A native wrapper that knows the
  system's strip sets `--lp-gesture-inset-left` / `--lp-gesture-inset-right`
  and the edge zone starts past it. `pullFrom="anywhere"` (LpDrawer, LpSidebar,
  LpAppShell) leaves the edge altogether: a clearly sideways pan anywhere on
  the page opens the drawer, except on something that moves sideways itself (a
  scrolling row, a carousel, a slider, a swipe deck, a field,
  `[data-lp-no-edge-pull]`) or while the page is still scrolling.
- `pullFrom="off"` turns the pull off: a phone app that moves by its bottom
  bar alone has no drawer gesture to trip over, with no need to empty
  `#sidebar` or hide More.

`LpScrollStrip` is the row that scrolls sideways (tabs, chips, branch pills, a
filmstrip) with its scrollbar hidden and still reachable with a mouse: a
vertical wheel scrolls it while it can move that way and hands back to the page
at either end, a mouse or pen drags it, the clipped edges fade, a hover shows
previous and next buttons, and the focused item is scrolled into view within
the row only. On a row with scroll snap the wheel, the buttons and the end of
a drag rest on the snap point they add up to, so quick notches go on rather
than restart. Touch keeps native scrolling and scroll snap. LpAppShell's
header actions scroll the same way on a narrow bar, buttons included. `useScrollStrip(el)`
gives an existing scroller the same behaviour. LpTabs uses it for a row wider
than its box; a mouse there picks a tab on click rather than on press, so a
drag across the row does not pick the tab it started on.

### Contextual command palette

Wrap the application (or a page and its palette) in `LpCommandScope`. Nested
scopes share a registry, prioritise page commands, and unregister on unmount.
`isolated` starts a separate registry for an embedded application or demo.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import {
  LpCommandScope, LpCommandPalette, LpFormField, LpNumberField,
  useThemeStudio,
} from '@leavepulse/ui'

const studio = useThemeStudio()
const open = ref(false)
const cpu = ref(4)
</script>

<template>
  <LpCommandScope id="settings" label="Settings" :theme="studio">
    <LpFormField label="CPU limit">
      <LpNumberField v-model="cpu" :min="1" :max="128" :palette="{ id: 'cpu' }" />
    </LpFormField>
    <LpCommandPalette v-model:open="open" preview-pane recent-key="my-app-palette" />
  </LpCommandScope>
</template>
```

Named kit fields, buttons, tabs and disclosures register automatically in a
scope. A field uses its own label, its `LpFormField` label or `aria-label`.
`palette` metadata (`id`, `label`, `description`, `keywords`) refines its metadata;
`:palette="false"` excludes it. Passwords and secrets are excluded even when
revealed. Previews reuse the original component's model bindings and constraints;
Enter opens an editor on narrow screens too. Escape returns to results.
Preview components and compound control internals are excluded from discovery.

Tables take `:palette="{ id: 'services', label: 'Services', labelKey: 'name' }"`.
They publish the currently loaded/filtered rows and their existing `rowMenu`
actions. Searching an entire remote dataset still needs a search provider.
Menus with a title reuse their existing item definitions. `discover=false` on a
scope disables automatic component discovery while retaining manual commands and
an explicitly supplied Theme studio. `context=false` on the palette excludes
contextual commands.

Inside a descendant page component, `usePaletteCommands(() => [...])` registers
reactive manual commands for that page's lifetime. Alternatively pass `commands`
to `LpCommandScope` directly. Manual `commands` passed to the palette replace a
registered command with the same ID. `previewComponent` provides a rich preview;
`editInPreview` makes Enter focus it. Native markup can opt in with the locally
imported `vPalette` directive:

```vue
<button v-palette="{ id: 'refresh', label: 'Refresh servers', action: 'click' }"
        @click="refresh">Refresh</button>
```

The directive defaults to focusing its target. `afterClose` on a manual command
runs after the palette releases its focus trap, suitable for focusing a field
or a lazily revealed section. Page hints can prepare that section in `onSelect`
and locate its existing `v-hint` target in `afterClose`.

Theme uses the same `ThemeStudio` as `LpThemeSwitcher` / `LpThemeStudio`; these
components also register it when inside a scope. The palette editor keeps a
local draft, shows it through `LpThemeProvider`, and commits only on Apply.
Revert or closing the editor discards pending edits. `usePaletteTheme(studio)`
registers a studio explicitly from a descendant component.

`modes` accepts providers under `people`, `channels`, `roles`, `commands`, `help`.
Their sigils are `@`, `#`, `&`, `>`, `?`. People/channels/roles appear when supplied;
commands and keyboard help are provided by default. Each provider is the same
static array or abortable `CommandFetcher` used by `children`.

Pin the highlighted leaf with the star button or Alt+P in the search box.
Pins have their own group and storage (`pinnedKey`, defaulting to
`${recentKey}:pinned`) and do not expire from recent history. Bind `pinned` /
`update:pinned` for external storage. Persistence uses the kit's configured
storage adapter.

A `prompt` command accepts `{ placeholder, initial, validate, submit }`.
Validation may be asynchronous; errors keep the input open, and changing the
value or leaving the step invalidates an outstanding validation. Async actions
are awaited, duplicate execution is blocked, and failures remain visible.
`undo(result)` adds an Undo toast only after successful execution; the application
supplies the actual inverse operation. Preview actions have visible buttons as
well as the Tab menu, including an Actions button on phones.

`LpPaletteFacts` and `LpPaletteStats` accept `loading`. Known labels retain their
place, values become skeletons; empty item lists receive placeholder rows.
Try the complete example at `/component/context-palette` in the preview.

### Page snapshots for assistants

An assistant that works in the app reads the page as a tree of roles and
names, the way a screen reader does, and acts on an element by meaning ("the
button named Save") rather than by a point on a screenshot. The text form is
the shape of Playwright's ARIA snapshot: a few kilobytes where a screenshot is
a megabyte.

```ts
import { actOn, headingSection, pageSnapshot, pickElement, renderSnapshot } from "@leavepulse/ui"

const tree = pageSnapshot(document.body, { exclude: "[data-stream-guard]" })
renderSnapshot(tree)
// - document "Panel"
//   - heading "Account" #e2
//   - textbox "Display name" = "THEROER" [focused] @0.41,0.18 #e3
//   - button "Save" @0.40,0.31 #e7
await actOn(pickElement(tree, { role: "button", name: "save" }), "click")
renderSnapshot(headingSection(tree, "Account"))   // just the part under a heading
await actOn(pickElement(tree, { id: "e3" }), "fill", "Mira")
```

- A node is `{ id, role, name, value?, states, bounds?, children }`. Roles
  come from `role` or the tag's implicit one; names from aria-labelledby,
  aria-label, a field's label, placeholder, alt, the text inside (buttons,
  links, tabs, options, headings…) or title. States: `disabled`, `focused`,
  `selected`, `checked`, `mixed`, `pressed`, `expanded`, `collapsed`,
  `offscreen` (and `truncated` on the root when `limits` cut the walk).
  `bounds` are fractions of the viewport; the line prints the centre.
- Plain boxes are lifted away and a nameless group with one child is folded
  into it, so a deep Vue tree reads as its controls.
- Left out: hidden elements, anything inside `[data-lp-private]` or the
  `exclude` selector, and a password field's value (the field is listed).
  When every open dialog is inside `exclude` (the assistant's own drawer),
  the page it hid with `aria-hidden` is read as the person sees it.
- Ids (`#e7`) stay with their element as long as it exists, so an id from an
  earlier snapshot still works; `elementOf(id)` gives the element back.
- `pickElement(tree, { role, name, nth? })` matches the name exactly ignoring
  case, then the only name that contains it; a miss throws an error naming the
  elements it could have meant, for the model's next try.
- `actOn(target, action, value?)`: `click` (the full pointer, mouse and click
  sequence, so triggers that open on pointerdown work), `fill` (through the
  native setter, so v-model hears it), `select` (a native select, or a
  combobox opened and its option chosen by name), `check` (`"false"`
  unchecks), `focus`, `open_menu` (the element's right-click menu).

### Emails from components

`@leavepulse/ui/email` turns a component into an email. It runs on a server or in
a build script, without a browser, and nothing of it reaches a page's bundle:

```ts
import { renderEmail } from "@leavepulse/ui/email"
import Receipt from "./Receipt.vue"

const { html, text, images, warnings } = await renderEmail(Receipt, {
  props: { server: "Survival", price: "$8.80" },
  theme: { light, dark },
  config: { look, labels },
  subject: "The payment did not go through",
  preview: "The server works until 2 February.",
  lang: "en",
})
await mailer.sendMail({
  to, subject, html, text,
  attachments: images.map((i) => ({ filename: i.filename, content: Buffer.from(i.content), cid: i.cid })),
})
```

It needs a few packages pages do not, so they are optional peers. Install them where letters are made:

```sh
npm i @tailwindcss/node @resvg/resvg-js htmlparser2 css-select postcss postcss-selector-parser postcss-value-parser
```

- The kit's components import their styles, which plain Node cannot load, so letters are made in code a bundler builds for the server (Vite SSR, Nuxt). With Vite, set `ssr: { noExternal: ["@leavepulse/ui"] }`: it also keeps the letter and the converter on one copy of the kit.
- Something to copy (an address, a code) gets the class `select-all`: one press selects it whole where the mail app allows, and in the plain text it stands on its own line.
- Dates, numbers and addresses do not turn into blue links: the letter tells Apple Mail and Gmail to leave them as they are.
- A letter is your own Vue component: your markup and Tailwind classes, plus the kit components listed in `EMAIL_COMPONENTS`. `css` is the path to your Tailwind stylesheet if the letter uses classes or tokens of its own.
- Layout becomes tables with inline styles. The phone layout (`sm:` and container queries) and the dark theme are kept where the mail app reads them.
- Data is escaped. `v-html` with data gives a `raw-data` warning. Links have to be http, https or mailto; anything else throws an `EmailError`.
- Pictures: a full address, or `files: { "mark.png": bytesOrPath }` for `src="mark.png"`. Nothing is fetched, and no path in the markup is opened. `images: (image) => url` puts pictures on your own address instead of attaching them.
- A component that needs a click or typing throws with its name. `allow: ["LpKeys"]` lets one through that you checked yourself.
- Styles are kept between calls: the first letter takes about half a second, the next of its kind a few milliseconds.
- `checkEmail(html)` looks over a letter made elsewhere, and `LpEmailPreview` shows one the way mail apps do.

## Develop

```bash
bun install
bun run dev          # live preview/playground on http://127.0.0.1:4500
bun test             # unit tests
bun run build        # type-check + build the library and declarations to dist/
npm run check:pack   # the tarball has its declarations and every export target
bun run dev:dist     # rebuild dist on change (for a linked consumer)
```

`dist/` is generated, not committed.

After adding, renaming or exporting a component, run
`bun run gen:readme`: a test fails while the catalogue above is
out of date.

### Staying in the right window

`tests/realmGuard.test.ts` fails on `instanceof Element`, a bare `new ResizeObserver`, `getComputedStyle` or `document.activeElement`: inside an LpFrame those are another realm's. Use `composables/realm.ts`.

### Browser regression tests

```sh
bunx playwright install chromium
bun run test:browser
```

Playwright starts an isolated Vite server on port 4501. The suite covers field
locking, secret reveal controls, date/select focus boundaries and a mobile
form inside a guarded drawer. These checks run in CI and before npm publishing.
Use `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to run an existing Chromium installation.

## Releasing

`npm run release` (patch) or `npm run release:minor` bumps the version, commits
it, tags it and pushes; CI tests, builds and publishes the tag to npm. Run it on
a clean tree whose code has a green CI run. CI on `main` cancels a run in
progress when a new commit arrives, so nothing else should be pushed to `main`
while a release commit's run is going. When more than one person or agent works
on the kit at once, agree on who releases before running the script, so two
versions don't race for `latest`. npm can take a few minutes after the publish
job before the new version shows as `latest`.

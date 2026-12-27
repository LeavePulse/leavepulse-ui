# Flexibility: what an app can bend, and how

One answer per kind of limit, the same in every component. This page says what
the API is, in which order things win, and what was considered and dropped.

## 1. `ui` always wins

```vue
<LpStickyScroll :ui="{ step: 'opacity-100' }" />
```

Order, weakest first: the component's own classes, the classes of its state
(active, invalid, open), the look, `lpConfig({ ui })`, the instance's `ui`,
`class` on the root. The state used to come last: it was glued on in the
template after the parts were resolved, and the stylesheet's order picked.

How: `useUi` and `useMergedAttrs` mark which classes in the string they return
came from outside (a form feed before each, which HTML reads as a plain space). Where a template puts its class together, the kit's build
calls `partClass` instead of Vue's `normalizeClass`; it moves the marked ones to
the end and drops the kit's classes they conflict with, an `!important` one
included. The kit's own classes are not settled against each other: that stays
with the stylesheet. Without an override there is no mark, and the result is
Vue's own, character for character.

The build step is `kitSfc()` in `scripts/kitSfc.ts`, used by the library, the
preview and the tests. `check:flex` fails when a built chunk still imports
`normalizeClass` from Vue, and when a token of tokens.css is unknown to the
class merge.

Two classes meet only under the same variant, as in Tailwind: `ui: { item:
'text-danger' }` leaves the kit's `data-[state=on]:text-ink` and `hover:` alone;
say `data-[state=on]:text-danger` for those.

Dropped:
- *Rewriting some 320 bindings to a helper by hand.* The next component forgets it.
- *Giving the app's classes `!important`.* Tailwind would have to generate them; `ui` strings are the app's.
- *A `ui` layer in the stylesheet.* The app's utility and the kit's are the same rule in the same layer.

## 2. Motion

```ts
app.use(lpConfig({ motion: "calm" }))
app.use(lpConfig(() => ({ motion: { level: settings.motion, speed: 1.5 } })))   // follows the setting
```

| level | what moves |
|---|---|
| `system` (default) | what the device asks for |
| `full` | everything, whatever the device answers |
| `calm` | as if the device asked for reduced motion: no travel, short fades stay |
| `off` | nothing: every transition and animation lands at once |

`speed` multiplies the pace: 2 is twice as fast, 0.5 half. It does not bring
back motion a level turned off, and endless loops (a spinner) keep their pace.

The person's own device setting stands unless the app says otherwise. `full`
is for an app that asked the person itself, or one whose shell reports wrongly:
an Android WebView answers `reduce` from the battery saver's animator scale.
Do not set `full` as a constant.

It acts on the whole document, so on teleported layers, LpFrame's documents,
the app's own CSS and Tailwind's `motion-reduce:` alike. `prefersReducedMotion()`
and `usePrefersReducedMotion()` give the same answer to script.

How: with anything but `system` at speed 1 a small module is loaded that
rewrites the page's own media rules in place (`CSSMediaRule.media`), and watches
for sheets added later. Nothing is loaded and no rule changes by default.
`data-lp-motion-level` on `<html>` says the level to an app's CSS.

Limits: a stylesheet from another origin without `crossorigin` cannot be read,
and keeps answering for the device. Animations written into an element's own
`style` keep their pace. Before the app starts (a server-rendered first frame)
the device's setting is what counts. The last config that sets `motion` wins;
a section of a page cannot have its own.

Dropped:
- *A `motion-reduce` variant that also reads an attribute.* It doubles 350
  utilities and 45 rules in every app's CSS, and the app's own rules stay outside it.
- *Replacing `window.matchMedia`.* It changes the answer for libraries that did not ask.
- *A multiplier inside the duration tokens* (`calc(160ms * var(--x))`). An app
  that reads a token as a number gets a formula, and durations written out stay.

## 3. Defaults of props

```ts
app.use(lpConfig({ defaults: { button: { size: "sm" }, badge: { menu: false } } }))
```
```vue
<LpConfigProvider :config="{ defaults: { objectRow: { size: 'xs' } } }">
  <Sidebar />
</LpConfigProvider>
```

Order: the prop written on the component, the nearest section, the sections
around it, the app, the component's own default. The key is the one `ui` uses
(LpObjectRow is `objectRow`). The props are typed. A change of the config is
followed at once. A prop bound to `undefined` counts as not written, as in Vue.

Buttons and fields the kit draws inside its own components are left alone: the
dismiss button of an alert is laid out for its size. What the app puts in a slot
is the app's and takes the defaults.

Dropped:
- *Defaults as part of the look.* A look is a drawing style and is shared; a size is the app's.
- *Vue's `default()` with `inject`.* Vue keeps the first answer for the life of the component.
- *Applying to the kit's own inner components.* One `size` would relayout sixty components.

## 4. State in the DOM

A component's marked element (`data-lp-badge`, or its root) carries `data-size`,
`data-variant` and `data-tone` for the props it has, with the values in force
(defaults included). The build adds them, so no component can forget; one that
already writes such an attribute keeps its own.

```css
[data-lp-segmented][data-size="lg"] { … }
```

## 5. Long text: cut or wrap

`lp-cut` (one line) and `lp-cut-2` … `lp-cut-4` cut with an ellipsis, as
`truncate` and `line-clamp-*` do, until something around them says otherwise:

```ts
app.use(lpConfig({ text: "wrap" }))          // everywhere
app.use(lpConfig({ text: "wrap-narrow" }))   // under 40rem
```
```html
<section data-lp-text="wrap"> … <div data-lp-text="cut"> … </div></section>
```

The nearest answer wins. Components take the classes one by one; LpObjectRow is
the first, and has a `wrap` prop of its own.

Dropped: *a prop on every component*, *a selector over `.truncate`* (it would
catch the app's own).

## 6. LpObjectRow

- `size="xs"`: a 32px line for a dense list, a lighter title, a smaller chip. Under a finger the row is still 44px.
- `actions-wrap`: actions that leave the text no room move under it.
- `wrap`: the texts wrap instead of ending in an ellipsis.
- parts `chip` (the icon's tile) and `text` (the title's words).

All three are off by default, and an app turns them on once with `defaults`.

## 7. To fix in the player when this branch is moved over it

Read off the source at 57b780c; nothing here was run. Lines are that commit's.
Names are changing on the player's branch (`look` to `variant`, `LpCover` to
`LpCoverArt`, the slot `narrow` to `mini`), so go by the place. Delete this
section once it is done.

The ten public components take the app's class through `useMergedAttrs`, their
parts through `useUi`, and every state glued on in a template goes through
`partClass` once built. No default is read past `props`, no `matchMedia` is
asked directly, and no radius, ease or z token is new. What is left:

### The app's word does not arrive

1. **Words sung by time ignore `ui.current` and `ui.line`** (LyricWords.vue, `<style scoped>`). The rules are outside any layer, so they beat every utility, and name `--color-ink` and `--color-muted` themselves. `ui: { current: 'text-brand' }` colours a plain line and not a timed one. Colour from `currentColor` (the unsung part mixed from it, or a variable the line sets) and put the rules in `@layer components`. The dots of LyricWait (`bg-ink`) want the same.
2. **A button drawn as a row loses its classes** (PlayerChoice.vue:56). The row gets `$attrs`, from which LpPlayerButton has taken the class; `buttonClass` goes to the other three branches only. Pass it, or a part of its own: the kit's round `size-9` must not land on the row.
3. **Volume splits `class` from `ui.root`** (LpPlayerButton.vue:180). `ui.root` goes to the speaker, `class` to the box round it; on every other action both are the button.
4. **`data-part` overwritten**. LpCover.vue:104, LpPlayerControls.vue:63 and LpPlayerSeek.vue:158 write `data-part="root"` after `v-bind="rest"`, so what the owner calls them is lost: `cover` (LpTrackList.vue:328), `tools` (LpNowPlaying.vue:262), `progress` (LpPlayerBar.vue:298). Put the bind last. Never given at all: `cover` in LpNowPlaying and LpPlayerBar, `tools` in LpPlayerBar.
5. **Kit classes joined by Vue's fallthrough**: VideoVolume's root (`flex items-center`, under LpPlayerVolume's class) and SteadyText's (`inline-grid whitespace-nowrap`, under `ui.time`). Neither merges, so the stylesheet picks: `class="flex-col"` or `ui: { time: 'hidden' }` may do nothing. `useMergedAttrs` in both.
6. **The mini line takes the whole seek bar's look** (LpPlayerBar.vue:298). It thins itself with `h-0.5!`, but `lpConfig({ ui: { playerSeek: { rail: 'h-2' } } })` now beats the kit's `!` too and makes the line thick. Draw the line plainly, or as SliderStrip, not as an LpPlayerSeek with half its parts hidden.
7. **`display: none !important`** on the cover and the title (LpNowPlaying.vue, the small window). `ui.title` cannot bring them back. Without `!important` the title's own `flex` wins, so move that `flex` into the same layer.

### Nothing to name

8. LpPlayerButton: the icon's size is a number in script (`px`), so `ui: { root: 'size-14' }` leaves a 19px icon in it. Parts `icon` and `ring` (the loading ring).
9. PlayerTitle: the title, the artist, the notice and the live mark have neither parts nor `data-part`; only the box round them is reachable. Parts of the bar and of the full view.
10. LpTrackList: the `<li>` with the lifted row's `bg-brand/10 ring-1`, the veil over the cover, the title and the artist. LpObjectRow's own parts are reachable only for the whole app (`objectRow`), not for one list.
11. Popup sizes in script: `w-[26rem] max-h-[60vh]` and `h-[50vh]` (PlayerOpens.vue), the volume popup's slider (VideoVolume.vue). Also the close button and the top line of LpNowPlaying, the pane's heading (PlayerPane.vue), the expand veil on the bar's cover, PlayerSheet's scrim and panel.

### Defaults

12. **Defaults stop at the bar.** What the kit places inside its own components takes none (3, above). LpPlayerBar draws LpNowPlaying, LpLyrics and LpTrackList itself and passes on neither `controls`, `tools` and `backdrop` nor the lyrics' look, so `defaults: { lyrics: { … }, nowPlaying: { … } }` works on a page and not in the sheet. These are whole views, not a button laid out for its size: let the build mark them as taking the app's defaults wherever they stand, or give the bar a prop for each.
13. **A default of a part beats what is written on the bar round it** (`useMenu` and the wheel in playerParts.ts and LpPlayerSeek.vue:127: `props.wheel ?? place?.wheel ?? true`). With an LpPlayerSeek in the app's own slot, `defaults: { playerSeek: { wheel: false } }` wins over `:wheel` on that bar, though the bar is nearer. Ask the bar before the app's default.
14. **`data-size` and `data-variant` on LpPlayerButton are LpButton's** (`md`, `muted`). Its marker sits in a script object (`shell`) and the root is a chain of `v-if`, so the build finds no element to mark. Put both in `shell`, with the variant in force: the `variant` prop is unset when the button picks for itself, and `$props.variant` would say nothing. The same for LpPlayerVolume and LpPlayerControls, which pass `variant` on.
15. **One `variant` for twelve actions**: `defaults: { playerButton: { variant: 'view' } }` reaches the volume and the speed too, where it means nothing (the volume is left with a mute button). A variant an action does not have falls back to that action's own.
16. The computed `look` in LpPlayerButton shadows the prop of that name; renamed to `variant` it would also stand beside LpButton's in `shell`. Give the resolved one another name.
17. After the rename to LpCoverArt the key is `coverArt` in `useUi` and the config, and the marker `data-lp-cover-art`: `component-names.ts` is generated, those two are written by hand.

### Motion, text, sizes

18. Times written in script past `paced()`: PlayerSheet.vue:188 and 191 (160, 120), the lines' glide in LpLyrics.vue:201 (`duration` from `springEasing`, and the 35ms a line). LpUploadList's `FLY` is the kit's older case of the same.
19. `truncate` to `lp-cut`: LpTrackList.vue:320 and 323, LpNowPlaying.vue:220; the hint in SliderStrip.vue:20 can stay. The titles are LpTruncate, which answers to `text: "wrap"` only if it learns to.
20. LpTrackList counts on rows of 60px past 50 tracks (`ROW`), while `ui.row` is free to say `h-10` and wrapped texts to grow: the long list then stands in the wrong place. Measure the first row, or have the row's height as a prop that sets both.

### For `check:flex`

It would have caught none of 1, 4 and 5. Worth adding: a `<style>` in `src/components` with a class rule outside `@layer`, `data-part` after `v-bind="rest"` in one tag, and a component of the kit with classes on its root and no `useMergedAttrs` that another gives a class.

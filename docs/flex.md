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
preview and the tests. It does three more things for `ui` and `class`:

- A component's `<style>` goes to `@layer components`, below the app's
  utilities. Outside stay the classes of a Vue transition (`-enter-active`,
  `-move`), which are a moment over whatever the element wears at rest, and a
  rule after a comment that begins `over utilities`.
- `class` that Vue itself puts on a root is settled against the root's own.
- `data-part="root"` is written before the attributes handed on, so an owner can
  name the part it gives a component.

`check:flex` reads the built package and fails when any of this is missing, and
when a token of tokens.css is unknown to the class merge.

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
is the app's and takes the defaults. A whole view (LpNowPlaying, LpLyrics and
LpTrackList inside LpPlayerBar) takes them wherever it stands: it says
`appDefaults: true` in its options.

Dropped:
- *Defaults as part of the look.* A look is a drawing style and is shared; a size is the app's.
- *Vue's `default()` with `inject`.* Vue keeps the first answer for the life of the component.
- *Applying to the kit's own inner components.* One `size` would relayout sixty components.

## 4. State in the DOM

A component's marked element (`data-lp-badge`, or its root) carries `data-size`,
`data-variant` and `data-tone` for the props it has, with the values in force
(defaults included). The build adds them, so no component can forget; one that
already writes such an attribute keeps its own. LpPlayerButton is LpButton's
element too, so `data-variant` there is the button's look, and how it opens is
`data-player-variant`.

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

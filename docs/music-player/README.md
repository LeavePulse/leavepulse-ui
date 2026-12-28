# Music player: composition and API

The live page is `/page/music` of the preview, and each part has its own page in the "Music player" section.
```vue
<script setup>
import { LpPlayerBar, LpTrackList } from "@leavepulse/ui"
</script>
<template>
  <LpTrackList :tracks="tracks" />
  <LpPlayerBar />
</template>
```

That is a whole player: a press plays the list from that row, the bar appears, opens the full view, the queue and the
lyrics. Everything talks to one `useAudioPlayer()`, so no component needs wiring to another.

## Composition

| Piece | What it is |
| --- | --- |
| `useAudioPlayer(options?)` | The app's one player. `createAudioPlayer(options?)` makes a separate one, passed as `player`. |
| `LpPlayerBar` | The bar at the bottom. From a container width of `@3xl` it is one row; below it is the mini player. |
| `LpNowPlaying` | The full view: cover, controls, and a pane for the queue, lyrics, chapters or your own. The bar opens it in a sheet that grows out of it, loaded on demand. |
| `LpTrackList` | An album, a playlist or, with `queue`, the player's own queue. Virtual past 50 rows. |
| `LpLyrics` | Lines, words and letters by time (LRC, TTML, plain text or an array), voices, backing, translations: [lyrics.md](./lyrics.md). |
| `LpCoverArt` | A cover with a drawn stand-in. |
| `LpPlayerButton`, `LpPlayerControls` | One button by what it does, and a row of them in any order with your own among them. |
| `LpPlayerVolume` | The volume: over its button, in the row, or mute alone. |
| `LpPlayerSeek` | The seek bar: a line, a wave, or your own drawing. |
| `LpPlayerVoices` | The voices of a recording on one timeline, for `createMixEngine`: mute, one alone, seek along any of them. |
| `LpChapterList` | The chapters of a podcast or a book. |
| `usePlayerClock(player, width)` | Where the track is, for a line or a clock of your own: read only as often as a line that wide would move. |
| `usePlayerHotkeys(options?)` | The player's keys for a player of your own; the bar and the full view bind them by themselves. |

Internal: `playerQueue.ts` (pure queue logic), `lyrics.ts`, `lyricText.ts`, `lyricTtml.ts` (lyrics as data), `playerEngine.ts` (the sound), `PlayerGlyph`, `PlayerTitle`,
`PlayingBars`, `PlayerSheet` (the full view growing out of the bar), `PlayerChoice` (the looks of the speed and repeat), `PlayerOpens`
and `PlayerPane` (the queue, lyrics and chapters in a popup, a drawer or beside the cover),
`playerUndo.ts` (the offer to put a removal back), `playerParts.ts` (the scope every slot gets), `playerMenus.ts`, `usePlayerWheel.ts`, `playerProp.ts` (labels).

## What it shares with the rest of the kit

One implementation each; the player's component is the thin one that knows the player.

| Part | Lives in | Used by |
| --- | --- | --- |
| The seek bar: pointer, keys, wheel, right to left, buffered, marks, hint, the glide of a jump | `LpSlider variant="seek"` (`SliderStrip`, `useStrip`, `useGlide`) | `LpPlayerSeek`, `LpVideoPlayer`; `LpWaveform` takes the hand part |
| The volume and its four looks | `VideoVolume` on `LpSlider`, standing up in the popup | `LpPlayerVolume`, `LpVideoPlayer`, `LpVideoTrim` |
| The keys of any player | `mediaKeys.ts` | `usePlayerHotkeys`, `LpVideoPlayer`, each adding its own |
| The speed menu and its steps | `speed.ts` | `PlayerChoice`, `LpVideoPlayer` |
| Reordering by keys and by the menu | `reorderKeys.ts` | `LpTrackList`, `LpSortableList` |
| History, focus, the layer, the rule of letting go | the kit's dialogs and `shouldDismiss` | `PlayerSheet`, whose own part is only the cover's flight |

Why each public name is not something the kit had:

| Name | Nearest | What that one cannot do |
| --- | --- | --- |
| `LpPlayerSeek` | `LpSlider` | It is one, given the player's time, chapters and menu, so an app wires nothing |
| `LpPlayerVolume` | `LpVideoPlayer`'s volume | The same component, given the player |
| `LpPlayerButton`, `LpPlayerControls` | `LpButton`, `LpButtonGroup` | The state, the name and the key of a player's action; a list of them with yours between |
| `LpTrackList` | `LpSortableList`, `LpObjectRow` | It draws `LpObjectRow`s, thousands of them, and knows which one plays |
| `LpChapterList` | `LpTimeline` | Presses, and the progress inside the current one |
| `LpCoverArt` | `LpAvatar`, `VideoThumb` | An avatar is a person: initials, a circle, a hard swap. A cover fades from the old picture to the new without passing through the stand-in, whose tint comes from the name. Useful for any artwork: books, games, albums |
| `LpPlayerVoices` | `LpWaveform` | It draws them, one a person, with one line through all, who is heard, and what is wrong with a file |
| `LpNowPlaying`, `LpPlayerBar`, `LpLyrics` | none | |

Changed in the kit: `LpSlider` got `variant="seek"` and `orientation="vertical"`; `VideoVolume` accepts any object with volume and mute and has a `variant`, which `LpVideoPlayer` gives as `volumeVariant`
(the same `slide` by default); `useWheelValue` got `vertical`, off by default; in
`useDragDrop` the dragged copy is `inert`, because a row wrapped in a context menu made its copy take the pointer and
the drop found no zone. `LpObjectRow` got `menuTouch` (default true): off, a long press
is left to dragging the row.

## Where the bar goes

- In `LpAppShell`: the `player` slot. Edge to edge under the page, above the bottom navigation on a phone, and counted
  in `--lp-shell-bottom`.
- Without the shell: the last child of what scrolls. It is as wide as its parent, so a padded page needs the bar outside
  the padding.
- Floating, on purpose: `class="bottom-3 mx-3 w-auto rounded-card border border-line"`.

## Data

```ts
interface PlayerTrack {
  id: string; title: string; artist?: string; album?: string
  src?: string            // or answered by options.resolve
  cover?: string; duration?: number; live?: boolean
  lyrics?: string | readonly LyricLine[]
  chapters?: readonly { start: number; title: string }[]
  levels?: string | ArrayLike<number>   // loudness for the wave, as LpWaveform takes it
  unavailable?: boolean   // listed, greyed, passed over
  parts?: readonly PlayerPart[]   // several recordings heard as one, see below
}
```

## `useAudioPlayer`

Options: `engine`, `resolve(track)` (signed or looked-up addresses), `remember` (true, or a storage name), `exclusive`
(true: starting here pauses the other tabs), `mediaSession` (true), `rewindAfter` (3 s), `skipSeconds` (15 s, the back and
forward buttons), `rememberQueue` (true or a storage name: the queue and the place come back, paused, on the next visit),
`undoSeconds` (8; 0 is never), `resume` and `resumeStore` (see below), `preload` (`"none"` asks for nothing, neither the
file nor its address, until play is pressed: a page of many recordings).

Several players on a page:

- Those with one `remember` name (and that is the default one) share the volume, mute and speed at once. Shuffle and
  repeat are each one's own; the last chosen is what is remembered. A name of its own, or `false`, sets one apart.
- The media keys and the lock screen belong to the one that started last, a pause included. Loading a track takes nothing;
  `clear` and `destroy` give them back.
- `LpPlayerVolume` takes anything with `volume`, `muted`, `setVolume` and `setMuted` as its `player`.
- `PLAYER_RATES` is the list of speeds, for a menu of your own.

What is kept between visits, and by what:

| Kept | Option | Default |
| --- | --- | --- |
| Volume, speed, shuffle, repeat | `remember` | on |
| The queue, the current track and its place, for the next visit | `rememberQueue` | off |
| Each recording's own place, whenever it is played again | `resume` | off |

`resume` is `true`, a number (recordings at least so many seconds long) or a rule `(track) => boolean`. Heard to the end, or
left within ten seconds of either end, a recording starts over. A place given by hand (`load(tracks, start, at)`) and the one
`rememberQueue` brings back win. The last 200 places are kept in the kit's storage; `resumeStore: { get, set }` keeps
them elsewhere, an account for example. Both may be async, `set(track, null)` forgets, and one that fails only means a start from
the beginning.

State (refs): `entries`, `index`, `entry`, `track`, `status`, `wantsPlay`, `time`, `duration`, `live`, `buffered`,
`error`, `skipped`, `chapters`, `chapter`, `showsPause`, `hasNext`, `hasPrevious`, `volume`, `muted`, `rate`, `repeat`, `shuffle`,
`sleep`, `undoable`.
`status` is `idle | loading | playing | paused | blocked | offline | error`.

Methods: `play(tracks?, start?)`, `load(tracks, start?, at?)`, `pause`, `toggle`, `next`, `previous`, `jump(key)`,
`seek`, `seekBy`, `retry`, `add(tracks, "next" | "end")`, `remove(key)`, `move(key, to)`, `clear`, `undo`, `setVolume`,
`setMuted`, `setRate`, `setRepeat`, `cycleRepeat`, `setShuffle`, `setSleep(minutes | "track" | null)`,
`position()`, `destroy`. The sleep timer fades the sound out over its last eight seconds and leaves the volume setting alone.

Engine contract: `load`, `prepare?`, `play`, `pause`, `seek`, `setVolume`, `setRate?`, `unload`, `destroy`; it reports
`playing`, `paused`, `waiting`, `time`, `duration`, `buffered`, `ended`, `blocked`, `error`. The player believes only
what the engine reports, so a native decoder in a Tauri app fits without touching the interface.

## Components

All take `player`, `labels` and `ui` (classes per part) unless noted.

| Component | Props | Events | Slots |
| --- | --- | --- | --- |
| `LpPlayerBar` | `controls`, `tools`, `mini` (lists of buttons), `full: "sheet" \| "none"`, `showEmpty`, `position`, `playingFrom`, `hotkeys`, `keys`, `menus`, `wheel`, `undo`, `keepAwake`, `motion`, `v-model:expanded`, `v-model:view` | `open(view)` | see below |
| `LpNowPlaying` | `controls`, `tools`, `closable`, `playingFrom`, `hotkeys`, `keys`, `menus`, `wheel`, `undo`, `keepAwake`, `v-model:view` | `close` | see below |
| `LpTrackList` | `tracks`, `queue`, `numbered`, `sortable`, `grip: "start" \| "end"`, `loading`, `menu`, `activate`, `middleClick`, `undo`, `label` | `select`, `update:tracks`, `move` | see below |
| `LpLyrics` | `lyrics`, `time` (without a player), `size`, `variant`, `estimateWords`, `offset`, `press`, `columns`, `voices`, `languages` (v-model), `menu`, `keepAwake` | `seek(seconds)` | see below |
| `LpPlayerButton` | `action`, `variant`, `size` | `view` | default (the icon), `panel` |
| `LpPlayerControls` | `items`, `size` | | any button by name, `-icon`, `-panel` |
| `LpPlayerVolume` | `variant`, `size`, `menu`, `wheel` | | `icon`, `panel` |
| `LpPlayerSeek` | `times: "sides" \| "below" \| "none"`, `variant: "bar" \| "wave"`, `remaining`, `menu`, `wheel` | | `rail`, `live` |
| `LpChapterList` | `chapters` | `select` | see below |
| `LpCoverArt` (no `player`, `labels`) | `src`, `alt`, `seed` | | `fallback`, `loading` |

`LpTrackList` and `LpChapterList` expose `scrollToCurrent()`.

## Several recordings as one

A call recorded one file a person, each begun at its own moment:

```ts
const mix = createMixEngine({ leveling: true })
const player = createAudioPlayer({ engine: mix.engine, remember: "calls" })
player.play({ id: "call", title: "Call", parts: [{ id: "ann", src: a }, { id: "bob", src: b, offset: 12.4, gain: 1.5 }] })
mix.setSolo("ann", true)
```

It is one track in the queue, so the bar, the seek, the speed, `resume` and the rest work as they do.

**It is exact enough for voices, not for music.** A part may be up to some hundredths of a second off, which nobody hears
between two people talking; the stems of a song would sound doubled. There is no mode that is exact to the millisecond.

| | |
| --- | --- |
| `PlayerPart` | `id`, `title`, `cover`, `spans`, `src`, `offset` and `duration` in seconds, `gain` (1 as recorded) |
| Options | `resolve(part, track)` for addresses, `leveling`, `patience` (5 s), `crossOrigin` |
| `mix.parts` | The parts now: `muted`, `solo`, `gain`, `audible`, `waiting`, `failed` |
| `setMuted(id, on)`, `setSolo(id, on, { add })` | Solo is one at a time, `add` keeps the others; it is louder than mute |
| `setGain(id, gain)`, `setLeveling(on)` | Up to 4. Louder than recorded and levelling go through Web Audio: a file of another site needs CORS and `crossOrigin`, else it stays at 1 |
| `setParts(track, parts)` | A recording that has grown, playing or not. A file that has grown needs a new `src` for the browser to read it again |
| `retry(id)` | Opens a failed part again |

`<LpPlayerVoices :mix :player :levels>` draws them: a row a person with the picture and the name, the wave on the shared
timeline, mute, and listening to one alone. `levels` go by the part's id (`null` while they load); without them a band shows
where the voice is, and a part's `spans` (seconds of the track) show when the person was there. Slots `name` and `actions`.
The keyboard seeks by `LpPlayerSeek`, so put one beside it. `mix.partsOf(track)` is the same data for a list of your own,
there before the sound too.

A part more than a tenth of a second off is sent back to its place, further ahead when it proves slow to begin. Its speed is
never bent for that: each change of speed is a click in every browser. When sound starts late for most of them the clock goes
to them instead. One that is heard and has nothing to play holds the others for `patience` seconds, then they go on and it
catches up; a muted one holds nobody. One that does not open is `failed` and the rest play; only when none opens is it the
player's error. More than eight parts share one output through Web Audio, as an output each takes some browsers seconds to
open; files of another site need `crossOrigin` for that, and keep their own output without it.

## Taking back a removal

A track taken out of the queue (Delete, its menu) or a cleared queue can be put back for `undoSeconds`: by the kit's own
toast, or Ctrl+Z (Cmd+Z) with the focus in the player, even when `hotkeys` lets the other keys work from anywhere. It
returns beside its old neighbours, wherever they are now. What plays goes on untouched; if the played track itself was taken out
and nothing else has been chosen since, it returns at the second it was left.

| Depth | How |
| --- | --- |
| Ready | `undo` on by default, `:undo="false"` for none; the toast needs `LpToaster` in the app, as every toast does. It stands above the player's buttons and the bar |
| Your words, the kit's logic | `:undo="(removal, undo) => ..."` with `removal.tracks` and `removal.cleared`; `labels.removed`, `cleared`, `undo` |
| All yours | `player.undoable`, `player.undo()`, `player.undoSeconds` |

`player.remove` and `player.clear` called by the app say nothing by themselves, but can be undone the same way.

## The screen stays on

While `LpLyrics` is in view with words in it and the player's music plays, the screen does not go dark. It is let go on a
pause, when the words close and in a hidden tab, and taken again on the return. Without support or permission nothing
happens. `:keep-awake="false"` on the lyrics, the full view or the bar turns it off; `useWakeLock(() => condition)` is the same
for a screen of your own.

## Three depths

Every part changes at three depths: a ready look by a prop; your own inside, with the opening, the focus, the keys and the
closing left to the kit; the whole of it, yours from top to bottom. In `LpPlayerBar` and `LpNowPlaying`:

| Part | Ready looks | Inside | Whole |
| --- | --- | --- | --- |
| Previous, back, play, forward, next, shuffle | `ui`, `size`, their place in the lists | `play-icon`, ... | `play`, ... |
| Volume | `variant`: `popover` `row` `slide` `button` | `volume-panel`, `volume-icon` | `volume` |
| Speed | `variant`: `popover` `row` `button` | `rate-panel`, `rate-icon` | `rate` |
| Repeat | `variant`: `button` `popover` `row` | `repeat-panel` (with `popover`), `repeat-icon` | `repeat` |
| Queue, lyrics, chapters | `variant`: `popover` `side` `view` | `queue-panel`, `lyrics-panel`, `chapters-panel`, `queue-icon`, ... | `queue`, `lyrics`, `chapters` (the button), `pane` (what it opens in the full view) |
| Seek bar | `variant`, `times`, `remaining` of `LpPlayerSeek` | `seek-rail` | `seek` |
| Cover | `ui.cover`: a circle, a wide one, a size | `cover-art` | `cover` |
| Title and artist | `ui` | `title-lines` | `title` |
| Error, no network, a refused start | `labels` | `notice` | `title` |
| A stream's mark | `labels` | `live` | `seek` |
| The bar | `controls`, `tools`, `mini`, `ui`, `position` | `start`, `actions`, `end` | `wide`, `mini` |
| The full view | `controls`, `tools`, `ui`, `playingFrom` | `background`, `top`, `actions`, `pane` | `default` in `LpNowPlaying`, `full` in the bar |

All of these are given the same thing, `PlayerScope`: `player`, `track`, `status`, `playing`, `time`, `duration`,
`buffered`, `progress`, `dragging`, `live`, `volume`, `muted`, `rate`, `repeat`, `shuffle`, `entries`, `chapters`,
`chapter`, `hasPrevious`, `hasNext`, `sleep`, `notice`, `view`, and `toggle`, `next`, `previous`, `seek`, `seekBy`,
`setVolume`, `toggleMute`, `setRate`, `setRepeat`, `toggleShuffle`, `setSleep`, `retry`, `show(view)`, `close`. A slot is
drawn again only for what it reads.

The lists:

| Component | Ready looks | Inside | Whole |
| --- | --- | --- | --- |
| `LpTrackList` | `numbered`, `sortable`, `queue`, `ui` | `leading`, `playing` (the moving bars), `title`, `trailing`: `track`, `index`, `current`, `playing`, `press`, `player` | `row` (the same), `empty`, `loading`, `menu` |
| `LpLyrics` | `size`, `ui` | `word`: `word`, `progress`; `backing`: `backing`, `progress`; `line`: `line`, `index`, `current`, `far`, `progress`, `go` | `empty` (the scope), `return`: `resume` |
| `LpChapterList` | `ui` | `trailing`: `chapter`, `index`, `current` | `chapter`: the same with `progress`, `go`; `empty` (the scope) |
| `LpCoverArt` | classes, `ui` | `fallback`, `loading`: `seed`, `tint` | your own picture in `cover-art` |

A look goes with the button's name: `:tools="[{ action: 'volume', variant: 'row' }, 'queue']"`.

## Keys, right click, wheel

With the focus in the player the keys always work; `hotkeys` lets them work from anywhere in the app (the plain up and
down arrows stay the page's there). They are `useHotkeys` bindings: out of fields and from under dialogs, by the key's
place on another layout, with the Mac's signs, in the key reference (`?`).

| Key | | Key | |
| --- | --- | --- | --- |
| Space, K | Play, pause | S | Shuffle |
| Left, Right | 5 seconds | R | Repeat |
| J, L | `skipSeconds` (15) back, on | Q | Queue |
| Shift+Left, Shift+P | Previous track | T | Lyrics |
| Shift+Right, Shift+N | Next track | F | Full view |
| Up, Down (Shift from anywhere) | Volume | 0-9 | A tenth of the track |
| M | Mute | ? | The list of keys |
| Ctrl+Z | Put back what was removed from the queue | | |

`keys` changes them: `{ next: "N", mute: false, like: { combo: "H", label: "Like", run: (player) => ... } }`.
In a list Up and Down go from row to row, Enter plays, Delete takes a row out of the queue; chapters go the same way.

A right click, a long press and the menu key open one menu: on a row, on the cover and the title (the current track), on
the seek bar (go here, copy the time), on the volume (levels, mute), on a line of the lyrics (play from here, copy), and on
the rest of the player (transport, modes, speed, volume, views, the sleep timer, copy the title). `menus` changes them:
`{ seek: false, player: (items, scope) => [...items, mine] }`; `menu` does on a component alone. Shift with the right
button, a selected text and a field keep the browser's own menu. A long press on the seek bar is aiming, so there the menu
is for a mouse and the menu key.

| Wheel over | Does | `wheel` |
| --- | --- | --- |
| The volume | 5% a notch, 1% with Shift or on a touchpad | `volume` |
| The seek bar | A sideways swipe or Shift; a plain wheel only with the focus | `seek` |
| The speed | A step | `rate` |
| The big cover | Nothing; `true` turns the volume | `cover` |
| A row, pressed | To the end of the queue; a link opens as in any page | `middleClick` of `LpTrackList` |

Each takes `false` or a function of the steps turned. A roll that began on the page goes on scrolling it when the player
slides under the pointer.

## Making it yours

The kit draws one good player; nothing in it is fixed. From the least work to the most:

| To change | Use |
| --- | --- |
| Which buttons, in what order | `controls`, `tools`, `mini`, `items`: `previous back play forward next shuffle repeat rate volume lyrics queue chapters` |
| A button of your own | Any other name in those lists and a slot of that name: `:controls="['play', 'share']"` with `#share="{ track, player }"` |
| How a built-in button looks | `variant`, the slots `X-icon` and `X-panel`, or the slot `X` |
| Colours, sizes, density | `ui` per part, `lpConfig({ ui })` for the whole app, `[data-part]` CSS, the theme's tokens |
| The cover's shape | Classes: `:ui="{ cover: 'rounded-full' }"`, `'aspect-video w-full'` |
| A region | Its slot; each gets the same `PlayerScope` |
| The background, from the artwork too | `#background` in `LpNowPlaying` |
| What a press on a track does | `:activate="(track, index, play) => ..."` |
| A row's menu | `:menu="(items, track, index) => [...items, mine]"`, or `false` |
| Motion | `motion`: a spring's feel, or `false`; `ui` for the rest; reduced motion is kept by itself |
| Keys, menus, the wheel | `keys`, `menus`, `wheel`; `hotkeys` for keys from anywhere |
| The full view | `full="none"` and `@open` for a page of your own, or `#full` to fill the kit's sheet |
| Where the sound comes from | `engine`, `resolve` |
| All of it | `useAudioPlayer()` and your own markup: every component here is written on that alone |

The parts, as `ui` and `[data-part]` know them:

| Component | Parts |
|---|---|
| `LpPlayerBar` | `root`, `wide`, `track`, `cover`, `veil`, `title`, `artist`, `notice`, `live`, `tools`, `mini`, `progress`, `progressFill`, `scrim`, `sheet` |
| `LpNowPlaying` | `root`, `top`, `playingFrom`, `close`, `body`, `cover`, `header`, `title`, `artist`, `notice`, `live`, `pane`, `heading`, `deck`, `tools` |
| `LpPlayerControls` | `root` |
| `LpPlayerButton` | `root`, `row`, `icon`, `ring`, `dot`, `panel`, `body`, `heading` |
| `LpPlayerVolume` | `root`, `button`, `icon`, `panel`, `value`, `slider` |
| `LpPlayerSeek` | `root`, `bar`, `rail`, `buffered`, `reach`, `progress`, `chapter`, `thumb`, `tooltip`, `time`, `live` |
| `LpTrackList` | `root`, `item`, `row`, `cover`, `veil`, `number`, `title`, `artist`, `duration`, `menu`, `grip` |
| `LpLyrics` | `root`, `lines`, `line`, `current`, `backing`, `beside`, `voice`, `tools`, `return` |
| `LpChapterList` | `root`, `row`, `current`, `time`, `title`, `rail`, `bar` |
| `LpCoverArt` | `root`, `image`, `fallback` |

- An icon grows and shrinks with its button: `ui: { root: 'size-14' }` is enough.
- Timed words take the colour of the line they are in, so `lyrics.current` colours what has been sung. What is still
  ahead in that line is `--lp-lyric-ahead` (the muted colour).
- A component standing in another keeps the name its owner gives it: the cover of a bar is `[data-part=cover]`.
- A row of a long list may be any height; the list measures it.
- A `variant` an action does not have is its own usual one instead, so one default for every button does no harm.

The preview's page has the volume at all three depths, and three players made only this way: a corner widget (round cover, three buttons), a podcast
(wide cover, 15-second steps, speed, chapters, a Share button) and a screen for a room (the artwork as the background,
the wave, large lyrics).

## Devices and combinations

Checked by `tests/browser/player.pw.ts`, the riskiest pairs rather than every one:

| Together | What must hold |
| --- | --- |
| The full view at 320 to 2560 px, phones on their side, 300x400; with a pane open | Every control whole, at least 44 px for a finger, no overlap, no sideways scroll |
| The bar at the same widths, both directions | The cover and the controls apart |
| Touch and a mouse on one screen | A tap opens the volume, a click mutes |
| The screen turns while the player opens | It lands whole |
| A notch at the side and a home bar under a phone on its side | The controls clear of both, the ground to the very edge |
| A press while it opens; a finger that lets go halfway | It turns round where it is |
| Reduced motion, dark, right to left, 360 px | It is there at once; the arrows follow the direction |
| Text at 200% upright, on its side, and in a 420 px column of a wide window | No button cut |
| The bar, the bottom navigation, the page | One stands on the other and the page is told of both |
| Two players | Neither touches the other |
| Keys from anywhere with a field, a focused button, an open menu, a modifier | They stay out |
| A page still rolling as the volume slides under the pointer | The volume stays |

## Decisions

- **The queue holds entries, not tracks.** Each has its own key, so one track can be queued twice and still be moved
  or removed on its own.
- **Shuffle reorders only what has not played** and nothing repeats within a round; turning it off restores the order.
- **A broken track is passed over**; a full round of failures stops instead of spinning. Offline waits for the network.
- **A refused autoplay is its own status**: the button shows play and the line says to press it.
- **A jump glides, the running does not.** After a press on a line, a key or a new track the fill and the thumb spring over
  and the clocks roll; the sound and what a screen reader is told are there at once. Under a finger nothing is late, a second
  jump takes over on the way, and reduced motion skips it.
- **Dragging the seek bar seeks once, on release.** Time redraws only when the thumb moves half a pixel or the second
  changes; there is no permanent animation frame.
- **Lyrics never fight the person.** A wheel, a touch or a scroll key stops the following; a button, a line press or a
  new track brings it back. No timer does.
- **Nothing in the player moves its neighbours** on a hover or a press: the volume opens over its button.
- **On a desktop the queue opens in a popover**, so the page stays usable; on a phone it is a pane of the full view.
- **Layout follows the container**, not the window: the bar is right in a narrow column too.
- **The full view has one column width.** The column is as wide as the cover the height leaves room for, so the cover,
  the seek bar and the buttons share both edges, and the queue or the lyrics start level with the cover. In a window
  about 640 px tall and lower the buttons need more room than the cover and it is narrower than they are.
- **The bar's seek bar runs under the title**, over the bar's whole free width, at every wide size.
- **The grip shows only where the order can change, and not on touch.** A finger holds the row and moves it; the row's
  menu has "Move up" and "Move down" for those who cannot.
- **An unavailable track stays readable**: its cover fades, its text does not (5.6:1 light, 7.3:1 dark).
- **The look is flat by default**: surfaces from the theme. Artwork behind the player is one slot away.
- **The full view grows out of the bar**: the cover flies from its place in the bar to its place in the view on one
  spring, which a finger can hold, and which turns round wherever it is. A cover of your own does the same when its
  parent carries `data-player-cover`.
- **Touch is told by the input, not the width**: targets grow wherever any coarse pointer exists, and a laptop with
  both keeps its hover and its grips.
- **A low box puts the cover beside the controls**; a phone on its side and a small window never scroll.
- **The cover gives way only where it has to.** With the words, the queue or the chapters open it stays large at the left, over the seek bar,
  wherever the box has the width for both; it goes into the corner in a narrow box and on a phone on its side.
- **Keys outside the player are asked for**, because Space belongs to the page. They keep out of fields and dialogs, leave a focused
  control its own keys, work on other layouts and appear in the key reference.
- **A track that was passed over is named for five seconds** in the line under the title.
- **Player icons are drawn in the kit's own component.** Each `lucide:*` name in `src/` is carried by every component,
  a button included; the lucide names used here were already in use.

## Rejected

| Idea | Why | If you want it |
| --- | --- | --- |
| Artwork behind the full view by default | Unreadable text on some covers | `#background` |
| The wave by default | Needs `levels`, which an app has to compute once | `variant="wave"`, `audioLevels` |
| Lyrics returning by a timer | Pulls the text from under someone reading | |
| `LpSortableList` for tracks | Not virtual; 2,000 rows would all be drawn. The reordering itself is shared | |
| A separate queue component | It is the same list: `queue` | |
| Keys from anywhere by default | Takes Space from the page | `hotkeys` |
| A side drawer for the queue on a desktop | Covers the page for a glance at what is next | `{ action: "queue", variant: "side" }` |
| A prop per button, size and position | Twenty flags still would not cover the next layout | Lists, slots and parts |

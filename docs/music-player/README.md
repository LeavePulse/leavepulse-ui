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
| `LpNowPlaying` | The full view: cover, controls, queue, lyrics. The bar opens it in a sheet, loaded on demand. |
| `LpTrackList` | An album, a playlist or, with `queue`, the player's own queue. Virtual past 50 rows. |
| `LpLyrics` | Lines by time (LRC, plain text or an array). |
| `LpCover` | A cover with a drawn stand-in. |
| `LpPlayerControls`, `LpPlayerSeek` | The transport and the seek bar on their own. |

Internal: `playerQueue.ts` (pure queue and lyrics logic), `playerEngine.ts` (the sound), `PlayerGlyph`, `PlayerTitle`,
`PlayingBars`, `playerProp.ts` (labels).

Changed in the kit: `VideoVolume` accepts any object with volume and mute (its behaviour is the same); in
`useDragDrop` the dragged copy is `inert`, because a row wrapped in a context menu made its copy take the pointer and
the drop found no zone. `LpObjectRow` got `menuTouch` (default true): off, a long press
is left to dragging the row.

## Data

```ts
interface PlayerTrack {
  id: string; title: string; artist?: string; album?: string
  src?: string            // or answered by options.resolve
  cover?: string; duration?: number; live?: boolean
  lyrics?: string | readonly LyricLine[]
  unavailable?: boolean   // listed, greyed, passed over
}
```

## `useAudioPlayer`

Options: `engine`, `resolve(track)` (signed or looked-up addresses), `remember` (true, or a storage name), `exclusive`
(true: starting here pauses the other tabs), `mediaSession` (true), `rewindAfter` (3 s).

State (refs): `entries`, `index`, `entry`, `track`, `status`, `wantsPlay`, `time`, `duration`, `live`, `buffered`,
`error`, `skipped`, `hasNext`, `hasPrevious`, `volume`, `muted`, `rate`, `repeat`, `shuffle`.
`status` is `idle | loading | playing | paused | blocked | offline | error`.

Methods: `play(tracks?, start?)`, `load(tracks, start?, at?)`, `pause`, `toggle`, `next`, `previous`, `jump(key)`,
`seek`, `seekBy`, `retry`, `add(tracks, "next" | "end")`, `remove(key)`, `move(key, to)`, `clear`, `setVolume`,
`setMuted`, `setRate`, `setRepeat`, `setShuffle`, `position()`, `destroy`.

Engine contract: `load`, `prepare?`, `play`, `pause`, `seek`, `setVolume`, `setRate?`, `unload`, `destroy`; it reports
`playing`, `paused`, `waiting`, `time`, `duration`, `buffered`, `ended`, `blocked`, `error`. The player believes only
what the engine reports, so a native decoder in a Tauri app fits without touching the interface.

## Components

All take `player`, `labels` and `ui` (classes per part) unless noted.

| Component | Props | Events | Slots |
| --- | --- | --- | --- |
| `LpPlayerBar` | `full: "sheet" \| "none"`, `always`, `position: "sticky" \| "static"`, `source`, `v-model:expanded`, `v-model:view` | `open(view)` | `actions`, `tools` |
| `LpNowPlaying` | `closable`, `source`, `v-model:view: "cover" \| "queue" \| "lyrics"` | `close` | `actions`, `tools` |
| `LpTrackList` | `tracks`, `queue`, `numbered`, `sortable`, `loading`, `menuItems(track, index)`, `label` | `select`, `update:tracks`, `move` | `trailing`, `empty` |
| `LpLyrics` | `lyrics`, `time` (without a player), `size: "md" \| "lg"` | `seek(seconds)` | |
| `LpPlayerControls` | `size: "md" \| "lg"`, `modes` | | |
| `LpPlayerSeek` | `times: "sides" \| "below" \| "none"`, `remaining` | | |
| `LpCover` (no `player`, `labels`) | `src`, `alt`, `seed` | | |

`LpTrackList` exposes `scrollToCurrent()`.

## Decisions

- **The queue holds entries, not tracks.** Each has its own key, so one track can be queued twice and still be moved
  or removed on its own.
- **Shuffle reorders only what has not played** and nothing repeats within a round; turning it off restores the order.
- **A broken track is passed over**; a full round of failures stops instead of spinning. Offline waits for the network.
- **A refused autoplay is its own status**: the button shows play and the line says to press it.
- **Dragging the seek bar seeks once, on release.** Time redraws only when the thumb moves half a pixel or the second
  changes; there is no permanent animation frame.
- **Lyrics never fight the person.** A wheel, a touch or a scroll key stops the following; a button, a line press or a
  new track brings it back. No timer does.
- **On a desktop the queue opens in a popover**, so the page stays usable; on a phone it is a pane of the full view.
- **Layout follows the container**, not the window: the bar is right in a narrow column too.
- **The full view has one column width.** The column is as wide as the cover the height leaves room for, so the cover,
  the seek bar and the buttons share both edges, and the queue or the lyrics start level with the cover. In a window
  about 640 px tall and lower the buttons need more room than the cover and it is narrower than they are.
- **The bar's seek bar runs under the title**, over the bar's whole free width, at every wide size.
- **The grip shows only where the order can change, and not on touch.** A finger holds the row and moves it; the row's
  menu has "Move up" and "Move down" for those who cannot.
- **An unavailable track stays readable**: its cover fades, its text does not (5.6:1 light, 7.3:1 dark).
- **The look is flat**: surfaces from the theme, no colours pulled from the artwork.
- **Player icons are drawn in the kit's own component.** Each `lucide:*` name in `src/` is carried by every component,
  a button included; the lucide names used here were already in use.

## Rejected

| Idea | Why |
| --- | --- |
| Blurred or tinted artwork behind the full view | Noise, a gradient, unreadable text on some covers |
| `LpWaveform` as the seek bar | Needs the whole file decoded; can become an option later |
| Lyrics returning by a timer | Pulls the text from under someone reading |
| `LpSortableList` for tracks | Not virtual; 2,000 rows would all be drawn |
| A separate queue component | It is the same list: `queue` |
| `LpObjectRow` alone as the list | It is the row inside `LpTrackList`; order, virtual rows and the playing mark are on top |
| Space as a global key by default | Takes the key from the page; planned as opt-in |
| A side drawer for the queue on a desktop | Covers the page for a glance at what is next |

## Open for stage 2

All of these are to be done.

- `LpAppShell` slot for the bar above the bottom navigation, counted in `--lp-shell-bottom`.
- RTL: track rows do not mirror yet, and Latin titles are cut at their start.
- At 360 px the error line is cut beside "Try again".
- Safe-area padding, the pixel look, a toast for a skipped track, opt-in hotkeys, saving the queue between visits.
- Sharing the keyboard reordering with `LpSortableList`.
- Locale packs, catalogue, playground, meta; unit and browser tests; the size budgets; SSR.

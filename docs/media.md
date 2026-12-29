# Audio and video: bring your own source, decoder, encoder or player

Nothing here has to be set: with an address everything plays through the browser. Each step can be replaced on its own.

## What to play: `MediaInput`

`LpVideoPlayer`, `LpVideoTrim`, `LpVideoBackdrop`, `LpVideoCompress` (`media`), a video in `LpLightbox` and
`LpMediaGallery` (`media` beside `src`), a track of `useAudioPlayer` and a part of `createMixEngine` all take the same thing:

| Value | When |
| --- | --- |
| `string` | An address the browser plays. |
| `Blob` / `File` | A file on the device. The kit makes the object URL and revokes it. |
| `MediaStream` | A camera, a screen, WebRTC. The stream stays the app's to stop. |
| `(el, { fail }) => close` | Anything else: open it on the element yourself, return how to let go, call `fail` when it cannot be played. |

```ts
import Hls from "hls.js"
import type { MediaOpener } from "@leavepulse/ui"

const hls = (url: string): MediaOpener => (el, { fail }) => {
  const player = new Hls()
  player.on(Hls.Events.ERROR, (_, error) => error.fatal && fail("load"))
  player.loadSource(url)
  player.attachMedia(el)
  return () => player.destroy()
}
```

For the whole app, so that components go on taking plain addresses:

```ts
provideLpConfig(lpConfig({ media: { open: (src) => (src.endsWith(".m3u8") ? hls(src) : undefined) } }))
```

Keep an opener in a constant or a `computed`: a new function is a new source, and the player opens it again.

## A player that is not a `<video>`

The `media` slot of `LpVideoPlayer` and `LpVideoTrim` puts any surface under the kit's controls: a canvas with a decoder
in WebAssembly, an embed, another library's element. `use` takes a `VideoSurface`: `currentTime`, `duration`, `paused`,
`volume`, `muted`, `playbackRate`, `play()`, `pause()` and the media events of those names. A `<video>` is one already.

```vue
<LpVideoPlayer title="Match">
  <template #media="{ use }"><canvas :ref="(el) => use(el ? decoderOver(el) : null)" /></template>
</LpVideoPlayer>
```

`LpLightbox` and `LpMediaGallery` have a `video` slot for the app's whole player.

## Stills

`stills: (seconds, size) => Still | null | Promise` gives the pictures of the seek bar and the trimmer: a sheet made on
the server, frames of the app's decoder. Without it they are read from a second copy of the video.

## Encoding

`LpVideoCompress` works through a `VideoTranscoder`: `available`, `probe`, `estimate`, `transcode`. Pass any part of it as
`transcoder`, or for the app as `lpConfig({ media: { transcoder } })`; the rest stays the browser's. `estimate` answers
`null` when the size cannot be told beforehand. `createBrowserTranscoder({ videoCodecs, audioCodecs, container })` keeps
WebCodecs and changes what comes out.

## Sound

- `useAudioPlayer({ resolve })` may answer any `MediaInput`. Only addresses are kept by `rememberQueue`; with `resolve`
  the rest is found again. `storage` keeps the settings, the queue and the places somewhere else than the kit's storage.
- `htmlEngine({ element })` and `createMixEngine({ element })` play on elements the app makes: `crossOrigin`, `setSinkId`,
  its own Web Audio graph. `createMixEngine({ output })` sends the mix into a node of that graph.
- `engine` replaces the sound altogether (`PlayerEngineFactory`).
- `audioLevels(source, { decode, request })` takes the app's decoder and fetch; `levelsOf` counts sound already decoded.
- Interface sounds: `lpConfig({ sound: { play } })` plays them by the app's means, `output` sends the kit's own into
  the app's graph.

## Reading codes

`LpQrScanner` takes `reader` (a function that looks at the frame), `camera` (a stream, or a way to open one) and
`constraints` for the camera it opens itself.

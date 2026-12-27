# Lyrics

`LpLyrics` shows lyrics on the player's clock; `useLyrics` is the same clock with no look. What is shown follows what
the text knows: a line with times only for itself lights up whole, a word with times fills, a word held long moves by its
letters. Nothing is invented unless `estimateWords` asks for it.

## Text

| Form | Example | Read by |
| --- | --- | --- |
| Plain | `Words without times` | `parseLyrics` |
| LRC | `[00:12.00]A line` | `parseLyrics` |
| LRC with word times | `[00:12.00]<00:12.00>Ev<00:12.30>ery <00:12.90>word<00:13.40>` | `parseLyrics` |
| Voices | `[00:12.00]v2: The other voice` | `parseLyrics` |
| Backing | `[bg: <00:12.40>behind <00:13.00>it<00:13.50>]` under its line | `parseLyrics` |
| TTML | `ttm:agent`, `x-bg`, `x-translation`, `x-roman`, translations in the head | `parseTtml`, loaded by `useLyrics` only for TTML |
| Data | `LyricLine[]` | as it is |

The text is not trusted: it becomes strings and numbers, never markup, and a time that makes no sense is passed over.

## Changing it

| Depth | What |
| --- | --- |
| Props | `variant` (`line`, `word`, `letter`), `estimateWords`, `offset`, `press` (`line`, `word`), `columns`, `voices` (name, colour, side), `v-model:languages`, `size`, `menu`, `ui` |
| Slots | `word` (`word`, `progress`), `backing` (`backing`, `progress`), `line` (`line`, `index`, `current`, `far`, `progress`, `go`), `empty`, `return` |
| No look | `useLyrics({ player })`: `rows`, `active`, `focus`, `position()`, `onFrame(paint)`, `refresh()` |

`LpNowPlaying backdrop` puts the cover's own colours behind the full view in large pools that wander slowly
(`LpShaderBackdrop preset="bloom" :colors`). Their brightness is held near the surface's, so the text keeps a contrast of
4.5 in every theme of the kit; another song pours its colours in, and a pause or reduced motion holds them still.

## How it works

- **The word is one piece of text.** The fill is a gradient clipped to it, so kerning, ligatures and joined scripts are
  untouched, and it runs the way the word is read. Letters are cut only for a held word, only in scripts whose letters
  stand apart, and are drawn over the places measured in the real word; the word itself is not in elements. A reader and
  a copy get plain words.
- **Nothing round it moves.** Fill, lift and swell change colour, `translate` and `transform`; no size changes when a line
  or a word lights up.
- **Frames are asked for only while something is being sung**, the music plays and the lyrics can be seen. The change of a
  line waits on one timer.
- **Following** sets the scroll position at once and lets each line glide to its place on a spring, the lower the later.
  Reduced motion: no glide, no lift, no letters, only colour.
- **A pause of four seconds** (`WAIT_SECONDS`) is counted down by three dots; a shorter one is a breath.

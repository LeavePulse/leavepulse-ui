<script setup lang="ts">
/*
 * The words of one line, filling as they are sung (inside LpLyrics).
 *
 * Only the word being sung is touched on a frame: its colour runs across it as
 * a gradient clipped to the text, so the text itself is never cut. A word held
 * long is drawn once more by letters over the same places, and those swell and
 * glow as the voice passes. Nothing here changes a size, so nothing round it moves.
 */
import { onBeforeUnmount, onMounted, ref, watch } from "vue"
import { holdOf, lettersOf, sharesOf, type LetterPlace } from "../composables/lyricLetters"
import { wordShare, type LyricWord } from "../composables/lyrics"
import { nodeWindow } from "../composables/realm"
import type { UseLyrics } from "../composables/useLyrics"

const props = defineProps<{
  words: readonly LyricWord[]
  /** The line is being sung. */
  lit: boolean
  /** `letter` also moves the letters of a word that is held. */
  variant: "word" | "letter"
  onFrame: UseLyrics["onFrame"]
  /** Colour and nothing else. */
  calm: boolean
}>()

const root = ref<HTMLElement | null>(null)

type State = "ahead" | "now" | "sung"
interface Drawn {
  el: HTMLElement
  text: Text
  state: State
  shares?: number[]
  rtl: boolean
  hold: number
  letters?: { layer: HTMLElement; els: HTMLElement[]; places: LetterPlace[] }
}
let drawn: Drawn[] = []

function collect() {
  drop()
  drawn = [...(root.value?.querySelectorAll<HTMLElement>("[data-word]") ?? [])].map((el, i) => ({ el, text: el.firstChild as Text, state: "ahead", rtl: false, hold: props.variant === "letter" && !props.calm && props.words[i] ? holdOf(props.words[i]) : 0 }))
}
function drop() {
  for (const word of drawn) unletter(word)
}
function unletter(word: Drawn) {
  word.letters?.layer.remove()
  word.letters = undefined
  word.el.removeAttribute("data-letters")
}
function enter(word: Drawn, data: LyricWord) {
  word.rtl = nodeWindow(word.el).getComputedStyle(word.el).direction === "rtl"
  word.el.style.setProperty("--lp-lyric-side", word.rtl ? "to left" : "to right")
  word.shares = sharesOf(data, word.text)
  if (word.hold) letter(word)
}
function letter(word: Drawn) {
  // The lift of the word itself would move what is being measured alike, so both boxes are read together.
  const places = lettersOf(word.text, word.el.getBoundingClientRect(), word.rtl)
  if (!places.length) return
  const doc = word.el.ownerDocument
  const layer = doc.createElement("span")
  layer.className = "lp-lyric-letters"
  layer.setAttribute("aria-hidden", "true")
  const els = places.map((place) => {
    const el = doc.createElement("span")
    // Drawn from an attribute: text here would be copied and found twice.
    el.dataset.letter = place.text
    el.style.left = `${place.left * 100}%`
    layer.append(el)
    return el
  })
  word.el.append(layer)
  word.el.setAttribute("data-letters", "")
  word.letters = { layer, els, places }
}

function draw(word: Drawn, share: number) {
  word.el.style.setProperty("--lp-lyric-sung", String(Math.round(share * 1000) / 1000))
  if (!word.letters) return
  const { els, places } = word.letters
  // The swell travels with the voice, a little wider than a letter, and dies down at both ends of the word.
  const spread = Math.max(0.16, 1.3 / places.length)
  const edges = Math.min(1, share * 6, (1 - share) * 6)
  places.forEach((place, i) => {
    const el = els[i]!
    const sung = Math.min(1, Math.max(0, (share - place.from) / Math.max(0.001, place.to - place.from)))
    const near = Math.exp(-(((share - (place.from + place.to) / 2) / spread) ** 2)) * edges * word.hold
    el.style.setProperty("--lp-letter-sung", `${Math.round(sung * 100)}%`)
    el.style.setProperty("--lp-letter-glow", String(Math.round(near * 100) / 100))
    el.style.transform = `translateY(${(-0.07 * near).toFixed(3)}em) scale(${(1 + 0.11 * near).toFixed(3)})`
  })
}

function paint(time: number) {
  drawn.forEach((word, i) => {
    const data = props.words[i]
    if (!data) return
    const state: State = time < data.start ? "ahead" : time >= data.end ? "sung" : "now"
    if (state === "now" && word.state !== "now") enter(word, data)
    if (state === "now") draw(word, wordShare(data, time, word.shares))
    if (state === word.state) return
    if (state !== "now") unletter(word)
    word.state = state
    word.el.dataset.word = state
  })
}

let stop: (() => void) | undefined
function follow() {
  stop?.()
  stop = props.lit ? props.onFrame(paint) : undefined
  // Gone dark in the middle of a word: it rests as text again.
  if (!props.lit) paint(Infinity)
}
onMounted(() => {
  watch(
    () => [props.words, props.variant, props.calm, props.onFrame] as const,
    () => {
      collect()
      follow()
    },
    { immediate: true, flush: "post" },
  )
  watch(() => props.lit, follow, { flush: "post" })
})
onBeforeUnmount(() => {
  stop?.()
  drop()
})
</script>

<template>
  <span ref="root" class="lp-lyric-words" :data-lit="lit || undefined" :data-calm="calm || undefined"><template v-for="(word, i) in words" :key="i"><span class="lp-lyric-word" data-word="ahead" :data-at="word.start">{{ word.text }}</span>{{ word.joined ? "" : " " }}</template></span>
</template>

<style scoped>
/* In the kit's layer, so a class of the app's wins. The words take the colour of the line they are in; what has not been sung yet is `--lp-lyric-ahead`. */
@layer components {
  .lp-lyric-word {
    position: relative;
    display: inline-block;
    max-width: 100%;
    overflow-wrap: anywhere;
    /* Room for tails and accents: the gradient is cut to the box. */
    padding-block: 0.14em;
    margin-block: -0.14em;
    transition:
      color var(--duration-medium) ease,
      translate 0.5s var(--ease-emphasized, ease);
  }
  .lp-lyric-words[data-lit] .lp-lyric-word {
    color: var(--lp-lyric-ahead, var(--color-muted));
    transition: translate 0.5s var(--ease-emphasized, ease);
  }
  .lp-lyric-words[data-lit] .lp-lyric-word:is([data-word="sung"], [data-word="now"]) {
    color: inherit;
  }
  .lp-lyric-words[data-lit]:not([data-calm]) .lp-lyric-word:is([data-word="sung"], [data-word="now"]) {
    translate: 0 -0.05em;
  }
  .lp-lyric-words[data-lit] .lp-lyric-word[data-word="now"] {
    --lp-lyric-edge: calc(var(--lp-lyric-sung, 0) * (100% + 0.6em));
    -webkit-text-fill-color: transparent;
    background: linear-gradient(var(--lp-lyric-side, to right), currentColor calc(var(--lp-lyric-edge) - 0.6em), var(--lp-lyric-ahead, var(--color-muted)) var(--lp-lyric-edge));
    -webkit-background-clip: text;
    background-clip: text;
  }
  .lp-lyric-words[data-calm] .lp-lyric-word {
    transition: none;
  }
  .lp-lyric-words[data-lit] .lp-lyric-word[data-letters] {
    background: none;
  }
  .lp-lyric-word :deep(.lp-lyric-letters) {
    position: absolute;
    inset: 0.14em 0 auto;
    pointer-events: none;
  }
  .lp-lyric-word :deep([data-letter]) {
    position: absolute;
    top: 0;
    white-space: pre;
    transform-origin: 50% 80%;
    -webkit-text-fill-color: color-mix(in oklab, currentColor var(--lp-letter-sung, 0%), var(--lp-lyric-ahead, var(--color-muted)));
    text-shadow: 0 0 0.35em color-mix(in oklab, currentColor calc(var(--lp-letter-glow, 0) * 55%), transparent);
  }
  .lp-lyric-word :deep([data-letter])::before {
    content: attr(data-letter);
  }
  @media (forced-colors: active) {
    .lp-lyric-words[data-lit] .lp-lyric-word:is([data-word]) {
      color: CanvasText;
      -webkit-text-fill-color: currentColor;
      background: none;
    }
    .lp-lyric-word :deep(.lp-lyric-letters) {
      display: none;
    }
  }
}
</style>

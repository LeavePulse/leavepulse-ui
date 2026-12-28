<script lang="ts">
export default { inheritAttrs: false }

/** The voices' parts, for its `ui` prop, `lpConfig({ ui: { playerVoices } })` and `[data-part]` CSS. */
export type PlayerVoicesPart = "root" | "row" | "who" | "avatar" | "title" | "note" | "wave" | "span" | "line" | "tools" | "button"
/** Loudness of one voice, as LpWaveform takes it; with its own step when it is not the list's; null while it is on the way. */
export type PlayerVoiceLevels = Uint8Array | readonly number[] | string | { levels: Uint8Array | readonly number[] | string; stepMs: number } | null
</script>

<script setup lang="ts">
/*
 * The voices of a recording, one row each on one timeline: who spoke when,
 * who is heard, one of them alone.
 *
 *   const mix = createMixEngine()
 *   const player = createAudioPlayer({ engine: mix.engine })
 *   <LpPlayerSeek :player="player" />
 *   <LpPlayerVoices :mix="mix" :player="player" :levels="levels" />
 *
 * - A press or a drag along any voice seeks. That is the pointer's way: the
 *   keyboard has LpPlayerSeek, so give the recording one.
 * - `levels` by the part's id draw a wave. Without them a plain band shows
 *   where the voice is; `spans` of a part are bands under its wave, for a
 *   person who came and went.
 * - A voice waited for or not opened says so under its name, in a room kept
 *   for it: the rows never move.
 * - By its own width: the wave beside the name, or under it.
 */
import { computed, ref } from "vue"
import type { MixEngine, MixPart } from "../composables/mixEngine"
import type { AudioPlayer } from "../composables/useAudioPlayer"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { usePlayerClock } from "../composables/usePlayerClock"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpAvatar from "./LpAvatar.vue"
import LpButton from "./LpButton.vue"
import LpIcon from "./LpIcon.vue"
import LpShift from "./LpShift.vue"
import LpWaveform from "./LpWaveform.vue"
import { PLAYER_LABELS, playerOf, type PlayerLabels } from "./playerProp"
import { useStrip } from "./strip"

const props = withDefaults(
  defineProps<{
    /** The engine whose parts these are. */
    mix: MixEngine
    /** The player it drives; the app's own by default. */
    player?: AudioPlayer
    /** Loudness by the part's id. */
    levels?: Readonly<Record<string, PlayerVoiceLevels>>
    /** How many ms one level covers, for those that do not say. */
    stepMs?: number
    labels?: Partial<PlayerLabels>
    /** Classes for the parts: root, row, who (the picture and the name), avatar, title, note (what is wrong with it), wave (what is pressed to seek), span (a band where the voice is present), line (where the recording is), tools, button. */
    ui?: UiOverrides<PlayerVoicesPart>
  }>(),
  { stepMs: 100 },
)
defineSlots<{
  /** In place of the picture and the name; the note under it stays. */
  name?(props: { part: MixPart }): unknown
  /** After the buttons of a row. */
  actions?(props: { part: MixPart }): unknown
}>()

const player = playerOf(props.player)
const text = useLabels<PlayerLabels>("audioPlayer", PLAYER_LABELS, () => props.labels)
/* By the player's track, not the engine's: under `preload: "none"` the voices are here before the sound. */
const parts = computed(() => props.mix.partsOf(player.track.value))
const nameOf = (part: MixPart) => part.title ?? part.id
const say = (words: string, part: MixPart) => words.replace("{name}", nameOf(part))

/* One strip for all of them: the waves stand in one column, and a hand is on one at a time. */
const under = ref<HTMLElement | null>(null)
const { now, read } = usePlayerClock(player, () => under.value?.clientWidth)
const total = player.duration
const strip = useStrip({
  el: () => under.value,
  value: () => now.value,
  max: () => total.value,
  enabled: () => total.value > 0,
  step: () => 5,
  page: () => 30,
  // A finger that turns out to scroll the page has gone nowhere.
  commitOnRelease: () => true,
  wheel: () => false,
  set(seconds) {
    player.seek(seconds)
    read()
  },
})
const at = strip.shown
const percent = (seconds: number) => `${total.value ? Math.min(100, Math.max(0, (seconds / total.value) * 100)) : 0}%`
function press(event: PointerEvent) {
  under.value = event.currentTarget as HTMLElement
  strip.onPointerdown(event)
}

function waveOf(part: MixPart) {
  const given = props.levels?.[part.id]
  if (given === undefined) return null
  if (given === null) return { levels: undefined, stepMs: props.stepMs, loading: true }
  return typeof given === "object" && "stepMs" in given ? { levels: given.levels, stepMs: given.stepMs, loading: false } : { levels: given, stepMs: props.stepMs, loading: false }
}
/* What does not change as it plays is worked out once, however many there are. */
const rows = computed(() =>
  parts.value.map((part) => {
    const start = part.offset ?? 0
    const end = part.duration ? start + part.duration : total.value
    const wave = waveOf(part)
    return { part, start, length: Math.max(0, end - start), wave, spans: part.spans ?? (wave ? [] : [{ start, end }]) }
  }),
)

const ui = useUi<PlayerVoicesPart>(
  "playerVoices",
  () => ({
    root: "m-0 flex min-w-0 list-none flex-col gap-3 p-0 @lg:gap-0",
    row: "relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 @lg:grid-cols-[11rem_minmax(0,1fr)_auto]",
    who: "flex h-10 min-w-0 items-center gap-2 @lg:h-11",
    avatar: "transition-opacity duration-(--duration-medium) motion-reduce:transition-none",
    title: "truncate text-sm font-medium leading-5 transition-colors duration-(--duration-medium) motion-reduce:transition-none",
    note: "flex h-4 items-center gap-1 text-xs leading-4",
    wave: "relative col-span-2 row-start-2 h-8 cursor-pointer touch-pan-y select-none @lg:col-span-1 @lg:col-start-2 @lg:row-start-1",
    span: "absolute inset-y-0 overflow-hidden rounded-inner bg-ink/[0.07]",
    // Beside each other the rows' lines meet and are one; under each other each wave has its own.
    line: "pointer-events-none absolute inset-y-0 w-px -translate-x-1/2 bg-ink/70 rtl:translate-x-1/2 @lg:-inset-y-1.5",
    tools: "col-start-2 row-start-1 flex items-center gap-1 @lg:col-start-3",
    button: "any-pointer-coarse:size-10",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div class="@container min-w-0">
    <ul :class="rootClass" :aria-label="text.voices" data-lp-player-voices data-part="root" v-bind="rest">
      <li v-for="{ part, start, length, wave, spans } in rows" :key="part.id" :class="ui.row" data-part="row" :data-heard="part.audible && !part.failed ? '' : undefined">
        <div :class="ui.who" data-part="who">
          <div class="min-w-0 flex-1">
            <slot name="name" :part="part">
              <div class="flex min-w-0 items-center gap-2">
                <LpAvatar size="sm" :src="part.cover" :alt="nameOf(part)" :identicon="part.id" :class="[ui.avatar, part.audible && !part.failed ? '' : 'opacity-50']" data-part="avatar" />
                <div class="min-w-0 flex-1">
                  <p :class="[ui.title, part.audible && !part.failed ? 'text-ink' : 'text-muted']" data-part="title">{{ nameOf(part) }}</p>
                  <LpShift presence>
                    <p v-if="part.failed || part.waiting" :class="[ui.note, part.failed ? 'text-[color-mix(in_oklab,var(--color-danger)_60%,var(--color-ink))]' : 'text-muted']" data-part="note">
                      <LpIcon v-if="!part.failed" name="lucide:loader-circle" class="size-3 animate-spin motion-reduce:animate-none" />{{ part.failed ? text.voiceFailed : text.voiceWaiting }}
                    </p>
                  </LpShift>
                </div>
              </div>
            </slot>
          </div>
        </div>
        <div :class="ui.wave" data-part="wave" @pointerdown="press">
          <span v-for="(span, i) in spans" :key="i" :class="ui.span" :style="{ insetInlineStart: percent(span.start), width: percent(span.end - span.start) }" data-part="span" />
          <LpWaveform
            v-if="wave && total"
            class="pointer-events-none"
            :levels="wave.levels"
            :step-ms="wave.stepMs"
            :loading="wave.loading"
            :offset="start"
            :duration="length"
            :timeline="total"
            :progress="at"
            :muted="!part.audible || part.failed"
            :interactive="false"
            :menu="false"
            :height="32"
            aria-hidden="true"
          />
          <span v-if="total" :class="ui.line" :style="{ insetInlineStart: percent(at) }" data-part="line" />
        </div>
        <div :class="ui.tools" data-part="tools">
          <LpButton v-if="part.failed" size="sm" variant="ghost" icon="lucide:refresh-cw" :aria-label="say(text.retryVoice, part)" :class="ui.button" data-part="button" @click="mix.retry(part.id)" />
          <LpButton v-else size="sm" variant="ghost" :icon="part.muted ? 'lucide:volume-x' : 'lucide:volume-2'" :aria-label="say(text.muteVoice, part)" :pressed="part.muted" :class="ui.button" data-part="button" @click="mix.setMuted(part.id, !part.muted)" />
          <LpButton size="sm" variant="ghost" icon="lucide:headphones" :aria-label="say(text.onlyVoice, part)" :pressed="part.solo" :disabled="part.failed" :class="ui.button" data-part="button" @click="mix.setSolo(part.id, !part.solo)" />
          <slot name="actions" :part="part" />
        </div>
      </li>
    </ul>
  </div>
</template>

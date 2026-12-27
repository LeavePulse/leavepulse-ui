<script setup lang="ts">
import { reactive, ref } from "vue"
import { LpLyrics, provideLpConfig } from "../../src"
import { HARBOUR_WORDS, KETTLE_WORDS, SNOW_WORDS } from "../../preview/playground/support/music-words"
import { staged } from "../../preview/playground/support/music-stage"

const query = new URLSearchParams(location.search)
const HELD = "[00:01.00]<00:01.00>Short <00:01.40>and <00:01.80>looong<00:04.80>\n[bg: <00:03.00>behind<00:05.50>]\n[00:06.00]<00:06.00>office <00:06.50>end<00:07.00>\n[00:08.00]Whole line"
const ARABIC = "[00:01.00]v1: <00:01.00>ضوء <00:02.00>القمر <00:03.00>بعيد<00:05.00>\n[00:06.00]v2: <00:06.00>قل <00:07.00>لي<00:08.00>\n[00:09.00]v1: <00:09.00>نعم<00:10.00>"
if (query.get("dir")) document.documentElement.dir = query.get("dir")!
const words = { held: HELD, duet: KETTLE_WORDS, snow: SNOW_WORDS, harbour: HARBOUR_WORDS, arabic: ARABIC }[query.get("words") ?? "held"]!

provideLpConfig({ ui: JSON.parse(query.get("ui") ?? "{}") })
/* By hand: the time is whatever the test says. */
const time = ref(0)
const pressed = ref<number[]>([])
/* With a player whose clock runs by itself. */
const player = staged("paused", [{ id: "one", title: "One", artist: "A", duration: 60, lyrics: words }], 1)
Object.assign(window, { lyrics: reactive({ time, pressed }), player })
</script>

<template>
  <div class="max-w-xl p-4">
    <LpLyrics v-if="query.has('player')" :player="player" class="h-80" size="lg" />
    <LpLyrics v-else :lyrics="words" :time="time" :class="query.has('low') ? 'h-40' : 'h-80'" size="lg" press="word" :estimate-words="query.has('estimate')" @seek="(at) => pressed.push(at)" />
  </div>
</template>

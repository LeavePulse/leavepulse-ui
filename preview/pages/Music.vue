<script setup lang="ts">
/*
 * The music player: a working one (press a track), then every state it can be
 * in, side by side, on players that make no sound.
 */
import { computed, onBeforeUnmount, ref } from "vue"
import { LpBottomNav, LpButton, LpCoverArt, LpIcon, LpLyrics, LpNowPlaying, LpPlayerBar, LpSegmented, LpTrackList, useAudioPlayer, useToast, type AudioPlayer, type PlayerTrack } from "../../src"
import { ALBUM, EPISODE, like, liked, RADIO, soundOf } from "../playground/support/music"
import { staged, type Scene } from "../playground/support/music-stage"
import Depths from "./music/Depths.vue"
import Kept from "./music/Kept.vue"
import Podcast from "./music/Podcast.vue"
import Stage from "./music/Stage.vue"
import Widget from "./music/Widget.vue"

const player = useAudioPlayer({ resolve: soundOf })
const tracks = ref<PlayerTrack[]>([...ALBUM])
const long = Array.from({ length: 2000 }, (_, i) => ({ ...ALBUM[i % 4 === 3 ? 5 : i % 4]!, id: `${ALBUM[i % 4 === 3 ? 5 : i % 4]!.id}-${i}` }))
const LISTS = { playlist: tracks, long: ref(long), loading: ref([]) }
const which = ref<keyof typeof LISTS>("playlist")

const made: AudioPlayer[] = []
const hold = (scene: Scene, list?: readonly PlayerTrack[], at?: number, start?: number) => {
  const one = staged(scene, list, at, start)
  made.push(one)
  return one
}
const BARS: { name: string; player: AudioPlayer }[] = [
  { name: "Playing", player: hold("playing", ALBUM, 41) },
  { name: "Long names, paused", player: hold("paused", ALBUM, 23, 1) },
  { name: "No cover", player: hold("paused", ALBUM, 12, 3) },
  { name: "Loading", player: hold("loading", ALBUM, 0, 2) },
  { name: "Live, no length", player: hold("playing", [RADIO], 754) },
  { name: "Refused by the browser", player: hold("blocked", ALBUM) },
  { name: "No network", player: hold("offline", ALBUM, 30) },
  { name: "A track that will not play", player: hold("error", [ALBUM[2]!]) },
  { name: "Nothing chosen (show-empty)", player: hold("empty") },
]
const full = hold("playing", ALBUM, 38)
const cover = hold("playing", ALBUM, 38)
const queue = hold("paused", ALBUM, 38)
const lyrics = hold("playing", ALBUM, 38)
const noWords = hold("paused", [{ ...ALBUM[3]!, lyrics: undefined }], 12)
const nothing = hold("empty")
const plain = hold("paused", ALBUM, 12, 2)
const PHONES = computed(() => [
  { name: "Cover", player: cover, view: "cover" as const },
  { name: "Queue", player: queue, view: "queue" as const },
  { name: "Lyrics", player: lyrics, view: "lyrics" as const },
  { name: "Lyrics without times", player: plain, view: "lyrics" as const },
  { name: "No cover, no lyrics", player: noWords, view: "lyrics" as const },
  { name: "Nothing chosen", player: nothing, view: "queue" as const },
])
const widget = hold("paused", ALBUM, 41)
const podcast = hold("paused", [EPISODE, ...ALBUM.slice(0, 2)], 764)
const depths = hold("paused", ALBUM, 38)
const stage = hold("paused", ALBUM, 38)
const ownWords = hold("paused", ALBUM, 5.6)
const twoColumns = hold("paused", ALBUM, 2, 3)
const unsure = hold("paused", ALBUM, 38)
const shelf = staged("empty", [], 0, 0, { resume: true })
shelf.load([EPISODE, { ...EPISODE, id: "second-episode", title: "The Last Stop, Explained", chapters: undefined }])
made.push(shelf)
const toast = useToast()
const NAV = [
  { id: "home", label: "Home", icon: "lucide:house" },
  { id: "search", label: "Search", icon: "lucide:search" },
  { id: "library", label: "Library", icon: "lucide:library" },
]
onBeforeUnmount(() => made.forEach((one) => one.destroy()))
</script>

<template>
  <div class="mx-auto flex max-w-6xl flex-col gap-12 py-6">
    <header class="flex flex-col gap-1">
      <h1 class="text-2xl font-semibold text-ink">Music player</h1>
      <p class="max-w-2xl text-muted">Press a track: it plays, and the bar at the bottom is the app's one line. The tunes are synthesized in this page.</p>
    </header>

    <section class="flex flex-col gap-3" data-shot="list">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h2 class="text-lg font-semibold text-ink">Tracks</h2>
        <LpSegmented v-model="which" size="sm" :options="[{ value: 'playlist', label: 'Playlist' }, { value: 'long', label: '2,000 tracks' }, { value: 'loading', label: 'Loading' }]" />
      </div>
        <LpTrackList v-if="which === 'playlist'" :tracks="tracks">
          <template #trailing="{ track }">
            <LpButton variant="muted" size="sm" square :class="['relative z-1 pointer-coarse:size-11 max-sm:hidden', liked.has(track.id) ? 'text-brand [&_path]:fill-current' : '']" :aria-pressed="liked.has(track.id)" :aria-label="`Like ${track.title}`" @click="like(track.id)"><LpIcon name="lucide:heart" :size="15" /></LpButton>
          </template>
        </LpTrackList>
        <LpTrackList v-else :tracks="LISTS[which].value" :loading="which === 'loading'" numbered />
    </section>

    <section class="flex flex-col gap-6" data-shot="own">
      <div class="flex max-w-2xl flex-col gap-1">
        <h2 class="text-lg font-semibold text-ink">Other players from the same parts</h2>
        <p class="text-muted">Only the public components, their lists, slots and classes: a corner widget, a podcast with chapters, a screen for a room.</p>
      </div>
      <Widget :player="widget" />
      <div class="h-[44rem]"><Podcast :player="podcast" @share="toast.info('Shared')" /></div>
      <div class="h-[40rem]"><Stage :player="stage" /></div>
    </section>

    <section class="flex flex-col gap-6" data-shot="kept">
      <div class="flex max-w-2xl flex-col gap-1">
        <h2 class="text-lg font-semibold text-ink">Nothing is lost</h2>
        <p class="text-muted">What was taken out of the queue comes back to its place, and with <code class="text-ink">resume</code> a long recording goes on from where it was left. While the lyrics are open and the music plays, the screen stays on.</p>
      </div>
      <Kept :queue="unsure" :shelf="shelf" />
    </section>

    <section class="flex flex-col gap-6" data-shot="depths">
      <div class="flex max-w-2xl flex-col gap-1">
        <h2 class="text-lg font-semibold text-ink">Every part changes at three depths</h2>
        <p class="text-muted">The volume here; the speed, repeat, seek bar, title, cover, queue and lyrics go the same way, with the same data.</p>
      </div>
      <Depths :player="depths" />
    </section>

    <section class="flex flex-col gap-6" data-shot="lyrics">
      <div class="flex max-w-2xl flex-col gap-1">
        <h2 class="text-lg font-semibold text-ink">Lyrics drawn your way</h2>
        <p class="text-muted">A slot for a word gets how much of it has been sung; a translation takes a second column where there is room. The rest, with its code, is on the Lyrics page.</p>
      </div>
      <LpButton size="sm" class="self-start" @click="(ownWords.toggle(), twoColumns.toggle())">Play or pause both</LpButton>
      <div class="grid gap-6 lg:grid-cols-[2fr_3fr]">
        <LpLyrics class="h-80" :player="ownWords" size="lg">
          <template #word="{ word, progress }"><span class="inline-block rounded-control" :style="{ background: `color-mix(in oklab, var(--color-brand) ${progress * 35}%, transparent)` }">{{ word.text }}</span></template>
        </LpLyrics>
        <LpLyrics class="h-80" :player="twoColumns" :languages="['roman', 'en']" columns size="lg" />
      </div>
    </section>

    <section class="flex flex-col gap-5" data-shot="bars">
      <h2 class="text-lg font-semibold text-ink">The bar in each state</h2>
      <div v-for="bar in BARS" :key="bar.name" class="flex flex-col gap-1.5">
        <p class="text-sm text-muted">{{ bar.name }}</p>
        <LpPlayerBar :player="bar.player" show-empty position="static" class="rounded-card shadow-none" />
      </div>
    </section>

    <section class="flex flex-col gap-4 max-sm:hidden" data-shot="wide">
      <h2 class="text-lg font-semibold text-ink">Full view, wide</h2>
      <div class="h-[44rem]"><LpNowPlaying :player="full" view="lyrics" backdrop playing-from="Small Hours" /></div>
    </section>

    <section class="flex flex-col gap-4" data-shot="phones">
      <h2 class="text-lg font-semibold text-ink">Full view, narrow</h2>
      <div class="grid justify-items-center gap-8 md:grid-cols-2 lg:grid-cols-3">
        <figure v-for="phone in PHONES" :key="phone.name" class="flex w-full max-w-[24.375rem] flex-col gap-2">
          <figcaption class="text-sm text-muted">{{ phone.name }}</figcaption>
          <div class="h-[46rem]"><LpNowPlaying :player="phone.player" :view="phone.view" closable /></div>
        </figure>
        <figure class="flex w-full max-w-[24.375rem] flex-col gap-2">
          <figcaption class="text-sm text-muted">Mini player over the navigation</figcaption>
          <div class="flex flex-col">
            <LpPlayerBar :player="cover" position="static" />
            <LpBottomNav :items="NAV" model-value="library" class="static" />
          </div>
        </figure>
      </div>
    </section>

    <section class="flex flex-col gap-3" data-shot="covers">
      <h2 class="text-lg font-semibold text-ink">Covers</h2>
      <div class="flex flex-wrap gap-4">
        <LpCoverArt v-for="t in ALBUM" :key="t.id" :src="t.cover" :seed="t.album" class="size-24" />
        <LpCoverArt v-for="seed in ['One', 'Two', 'Three', 'Four']" :key="seed" :seed="seed" class="size-24" />
      </div>
    </section>

    <span class="sr-only">{{ player.status.value }}</span>
  </div>
</template>

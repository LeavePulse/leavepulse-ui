<script setup lang="ts">
import { computed, defineComponent, h, reactive, ref } from "vue"
import { LpAppShell, LpButton, LpChapterList, LpCoverArt, LpLyrics, LpNowPlaying, LpPlayerBar, LpPlayerButton, LpPlayerControls, LpPlayerSeek, LpPlayerVolume, LpTrackList, type AudioPlayer, type PlayerTrack } from "../../src"
import { staged, type Scene } from "../../preview/playground/support/music-stage"
import { ALBUM, EPISODE, RADIO } from "../../preview/playground/support/music"

/* `?part=bar|full|list|shell|podcast|own|two|looks|slot`, `&scene=playing`, `&dir=rtl`, `&theme=light`, `&motion=off`, `&keys`. */
const query = new URLSearchParams(location.search)
const part = query.get("part") ?? "bar"
const scene = (query.get("scene") ?? "paused") as Scene
document.documentElement.dir = query.get("dir") ?? "ltr"
if (query.get("theme")) document.documentElement.dataset.theme = query.get("theme")!
// The page itself has no ground of its own.
document.body.classList.add("bg-surface", "text-ink")
const player = staged(scene, query.has("radio") ? [RADIO, RADIO] : part === "podcast" ? [EPISODE, ...ALBUM.slice(0, 2)] : ALBUM, part === "podcast" ? 764 : 30, part === "podcast" || query.get("of") === "lyrics" ? 0 : 1)
const second = staged("paused", ALBUM.slice(4), 5)
Object.assign(window, { player })
const list = ref<PlayerTrack[]>(ALBUM.slice())
const order = computed(() => list.value.map((track) => track.id).join(" "))
const shared = ref("")
const motion = query.get("motion") !== "off"
const keys = query.has("keys")
const mineKeys = query.has("mykeys") ? { next: "n", mute: false as const, like: { combo: "h", label: "Like", run: () => void (shared.value = "liked") } } : undefined
const menus = query.has("menu") ? { player: false as const, seek: (items: { label: string }[]) => [...items, { label: "Mine" }] } : undefined
const linkOf = (track: PlayerTrack) => `#${track.id}`
/** `&slot=name` fills that one slot of the component `&of=` names. */
const slot = query.get("slot") ?? ""
const PARTS = { bar: LpPlayerBar, full: LpNowPlaying, list: LpTrackList, lyrics: LpLyrics, chapters: LpChapterList, cover: LpCoverArt }
const of = (query.get("of") ?? "bar") as keyof typeof PARTS
const slotted = PARTS[of]
const given = JSON.parse(query.get("props") ?? "{}")
/** `part=kept`: every component on a player that lives in the Options API's data(), and on one in reactive(). */
const EVERY = [LpPlayerControls, LpPlayerSeek, LpPlayerVolume, LpTrackList, LpLyrics, LpChapterList, LpNowPlaying, LpPlayerBar]
const every = (one: AudioPlayer, queue = true) => EVERY.map((part) => h(part as never, { player: one, ...(part === LpTrackList && queue ? { queue: true } : {}) })).concat(h(LpPlayerButton, { player: one, action: "play" }))
const Kept = defineComponent({
  data: () => ({ player: staged("paused", ALBUM, 12) }),
  render() {
    return h("div", { "data-testid": "data" }, every(this.player))
  },
})
const state = reactive({ player })
const Held = () => h("div", { "data-testid": "reactive" }, every(state.player))
const NAV = [{ items: [{ id: "a", label: "Home", icon: "lucide:house", to: "/a" }, { id: "b", label: "Search", icon: "lucide:search", to: "/b" }, { id: "c", label: "Library", icon: "lucide:library", to: "/c" }] }]
</script>

<template>
  <LpAppShell v-if="part === 'shell'" :sections="NAV as never" title="Music" bottom-nav>
    <LpTrackList :tracks="list" :player="player" />
    <template #player><LpPlayerBar :player="player" /></template>
  </LpAppShell>
  <div v-else-if="part === 'kept'"><Kept /><Held /></div>
  <div v-else-if="part === 'full'" class="h-dvh"><LpNowPlaying :player="player" :hotkeys="keys" :view="(query.get('view') as never) ?? 'cover'" /></div>
  <div v-else-if="part === 'podcast'" class="h-dvh"><LpNowPlaying :player="player" view="chapters" :controls="['rate', 'back', 'play', 'forward', 'chapters']" :tools="[]" /></div>
  <div v-else-if="part === 'list'" class="p-2">
    <LpTrackList v-model:tracks="list" :player="player" sortable />
    <p data-testid="order">{{ order }}</p>
  </div>
  <div v-else-if="part === 'looks'" class="flex flex-col gap-24 p-4 pt-60">
    <LpPlayerControls v-for="variant in ['popover', 'row', 'slide', 'button'] as const" :key="variant" :data-testid="variant" :player="player" :items="['shuffle', { action: 'volume', variant }, 'next']" />
    <LpPlayerControls data-testid="others" :player="player" :items="[{ action: 'rate', variant: 'button' }, 'rate', { action: 'repeat', variant: 'popover' }, { action: 'queue', variant: 'side' }, { action: 'lyrics', variant: 'popover' }]" />
    <LpPlayerControls data-testid="rows" :player="player" :items="[{ action: 'rate', variant: 'row' }, { action: 'repeat', variant: 'row' }]" />
  </div>
  <div v-else-if="part === 'slot'" :class="of === 'full' ? 'h-dvh' : 'p-4 pt-60'">
    <component :is="slotted" v-bind="{ ...(of === 'cover' ? {} : { player }), ...(of === 'list' && !given.queue ? { tracks: list } : {}), ...given }">
      <template #[slot]="scope">
        <button type="button" data-testid="mine" @click="scope.setVolume?.(0.25)">mine {{ Math.round((scope.volume ?? 0) * 100) }} {{ scope.track?.title ?? scope.line?.text ?? scope.chapter?.title ?? "" }}</button>
      </template>
    </component>
  </div>
  <div v-else class="flex min-h-dvh flex-col">
    <div class="flex-1 p-4">
      <input aria-label="Field" class="border" />
      <LpButton>Before</LpButton>
      <p data-testid="shared">{{ shared }}</p>
      <LpTrackList v-if="query.has('links')" :tracks="list" :player="player"><template #title="{ track }"><a class="relative z-1" :href="linkOf(track)">{{ track.title }}</a></template></LpTrackList>
      <LpTrackList v-else :tracks="list" :player="player" />
      <LpPlayerControls v-if="part === 'two'" data-testid="second" :player="second" />
    </div>
    <LpPlayerBar
      :player="player"
      :hotkeys="keys"
      :motion="motion"
      :keys="mineKeys"
      :menus="menus"
      :controls="part === 'own' ? ['play', 'share'] : undefined"
      :tools="part === 'own' ? [] : undefined"
      :mini="part === 'own' ? ['share', 'play'] : undefined"
    >
      <template v-if="part === 'own'" #share="{ track }"><LpButton @click="shared = track?.id ?? ''">Share</LpButton></template>
    </LpPlayerBar>
  </div>
</template>

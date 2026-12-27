<script lang="ts">
export default { inheritAttrs: false }

/** The track list's parts, for its `ui` prop, `lpConfig({ ui: { trackList } })` and `[data-part]` CSS. */
export type TrackListPart = "root" | "row" | "cover" | "number" | "duration" | "grip"
</script>

<script setup lang="ts">
/*
 * Tracks to play: an album, a playlist, search results, or the queue itself.
 *
 *   <LpTrackList :tracks="album.tracks" numbered />
 *   <LpTrackList v-model:tracks="playlist.tracks" sortable />
 *   <LpTrackList queue />
 *
 * - A press on a row plays the list from there; on the current one, pauses.
 *   The current track is marked by the brand on its title and by moving bars.
 * - `sortable` gives each row a grip: drag it, or hold it with Space and move
 *   it with the arrows. The queue is sortable by nature.
 * - Rows are LpObjectRow, one height each, and past fifty only those in view
 *   are drawn, whatever scrolls the page.
 * - Right click, long press and the "…" button open the same menu: play next,
 *   add to queue (or remove from it), then the app's own `menuItems`.
 */
import { computed, nextTick, ref } from "vue"
import { useAnnounce } from "../composables/useAnnounce"
import type { AudioPlayer } from "../composables/useAudioPlayer"
import { useDragDrop } from "../composables/useDragDrop"
import { matchesCombo } from "../composables/useHotkeys"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import type { PlayerTrack } from "../composables/playerQueue"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useVirtualRows } from "../composables/useVirtualRows"
import LpButton from "./LpButton.vue"
import LpCover from "./LpCover.vue"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import LpDropdownMenu from "./LpDropdownMenu.vue"
import LpEmptyState from "./LpEmptyState.vue"
import LpIcon from "./LpIcon.vue"
import LpLiveRegion from "./LpLiveRegion.vue"
import LpObjectRow from "./LpObjectRow.vue"
import PlayerGlyph from "./PlayerGlyph.vue"
import PlayGlyph from "./PlayGlyph.vue"
import PlayingBars from "./PlayingBars.vue"
import { PLAYER_LABELS, playerOf, type PlayerLabels } from "./playerProp"
import { formatTime } from "./timeSpan"

const props = withDefaults(
  defineProps<{
    /** What to list. Left out with `queue`. */
    tracks?: readonly PlayerTrack[]
    /** Shows the player's own queue from the current track on, to jump in, reorder and clear out. */
    queue?: boolean
    /** The player to play in; the app's own by default. */
    player?: AudioPlayer
    /** The place in the list instead of the cover: an album, whose tracks share one picture. */
    numbered?: boolean
    /** Rows can be put in another order (`update:tracks`, `move`). */
    sortable?: boolean
    /** Placeholder rows while the list is on its way. */
    loading?: boolean
    /** The app's own items for a track's menu, after the kit's. */
    menuItems?: (track: PlayerTrack, index: number) => ContextMenuItemDef[]
    /** The list's accessible name. */
    label?: string
    labels?: Partial<PlayerLabels>
    /** Classes for the parts: root, row, cover, number, duration, grip. */
    ui?: UiOverrides<TrackListPart>
  }>(),
  { tracks: () => [] },
)
const emit = defineEmits<{
  /** A row was pressed; the kit has already acted on it. */
  (e: "select", track: PlayerTrack, index: number): void
  (e: "update:tracks", tracks: PlayerTrack[]): void
  (e: "move", track: PlayerTrack, from: number, to: number): void
}>()
defineSlots<{
  /** After the title and the artist, before the length: a heart, a badge. */
  trailing?(props: { track: PlayerTrack; index: number }): unknown
  /** In place of the built-in empty state. */
  empty?(): unknown
}>()

const player = playerOf(props.player)
const text = useLabels<PlayerLabels>("audioPlayer", PLAYER_LABELS, () => props.labels)

interface Row {
  key: string
  track: PlayerTrack
}
/** Rows of the queue that are not shown: what has already played. */
const past = computed(() => (props.queue ? Math.max(0, player.index.value) : 0))
const rows = computed<Row[]>(() => {
  if (props.queue) return player.entries.value.slice(past.value) as Row[]
  const seen = new Map<string, number>()
  return props.tracks.map((track) => {
    const again = seen.get(track.id) ?? 0
    seen.set(track.id, again + 1)
    return { key: again ? `${track.id}~${again}` : track.id, track }
  })
})
const isCurrent = (row: Row) => (props.queue ? row.key === player.entry.value?.key : row.track.id === player.track.value?.id)
const sorts = computed(() => props.queue || props.sortable)

function press(row: Row, index: number) {
  emit("select", row.track, index)
  if (isCurrent(row)) player.toggle()
  else if (props.queue) player.jump(row.key)
  else player.play(props.tracks, index)
}

/* Reorder: one move for the pointer, the keys and the queue alike. */
const root = ref<HTMLElement | null>(null)
const announcer = useAnnounce()
function moveTo(from: number, to: number) {
  const row = rows.value[from]
  if (!row || from === to || to < 0 || to >= rows.value.length) return
  if (props.queue) player.move(row.key, to + past.value)
  else {
    const tracks = [...props.tracks]
    tracks.splice(to, 0, ...tracks.splice(from, 1))
    emit("update:tracks", tracks)
  }
  emit("move", row.track, from, to)
  announcer.say(text.value.moved.replace("{title}", row.track.title).replace("{position}", String(to + 1)).replace("{total}", String(rows.value.length)))
}
const indexOf = (key: string) => rows.value.findIndex((row) => row.key === key)
const { dragging, animateReorder } = useDragDrop<string, string>({
  root,
  enabled: sorts,
  onDrop(key, _zone, _from, { before }) {
    const from = indexOf(key)
    const target = before === null ? rows.value.length : indexOf(before)
    moveTo(from, target > from ? target - 1 : target)
  },
})
const grabbed = ref<{ key: string; from: number } | null>(null)
function onGripKeydown(event: KeyboardEvent, row: Row, index: number) {
  const holding = grabbed.value?.key === row.key
  if (event.key === " " || event.key === "Enter") {
    event.preventDefault()
    grabbed.value = holding ? null : { key: row.key, from: index }
    return
  }
  const to = event.key === "Escape" && holding ? grabbed.value!.from : ({ ArrowUp: index - 1, ArrowDown: index + 1, Home: 0, End: rows.value.length - 1 } as Record<string, number>)[event.key]
  if (to === undefined || (!holding && !matchesCombo(event, ["Alt+ArrowUp", "Alt+ArrowDown"]))) return
  event.preventDefault()
  if (event.key === "Escape") grabbed.value = null
  animateReorder(() => moveTo(index, to))
  void nextTick(() => root.value?.querySelector<HTMLElement>(`[data-track-grip="${CSS.escape(row.key)}"]`)?.focus())
}

/** Every row is this tall, so a long list knows where each one stands without measuring. */
const ROW = 60
const list = ref<HTMLElement | null>(null)
const { range, rows: drawn, rowAttrs, scrollToIndex } = useVirtualRows({
  count: () => rows.value.length,
  key: (index) => rows.value[index]?.key ?? String(index),
  rowHeight: () => (rows.value.length > 50 ? ROW : undefined),
  list,
  keep: () => (dragging.value ? indexOf(dragging.value) : null),
})
defineExpose({
  /** Scrolls the current track into view. */
  scrollToCurrent: () => scrollToIndex(rows.value.findIndex(isCurrent), "center"),
})

function menuOf(row: Row, index: number): ContextMenuItemDef[] {
  const own = props.menuItems?.(row.track, index) ?? []
  const kit: ContextMenuItemDef[] = props.queue
    ? [
        { label: text.value.playNext, icon: "lucide:arrow-up-to-line", disabled: index < 2, onSelect: () => moveTo(index, 1) },
        { label: text.value.remove, icon: "lucide:x", onSelect: () => player.remove(row.key) },
      ]
    : [
        { label: text.value.playNext, icon: "lucide:arrow-right", disabled: row.track.unavailable, onSelect: () => player.add(row.track, "next") },
        { label: text.value.addToQueue, icon: "lucide:plus", disabled: row.track.unavailable, onSelect: () => player.add(row.track) },
      ]
  // The grip is not shown to a finger, which holds the row instead; these are the way for a screen reader there.
  if (sorts.value)
    kit.push(
      { label: text.value.moveUp, icon: "lucide:arrow-up", disabled: index === 0, separatorBefore: true, onSelect: () => animateReorder(() => moveTo(index, index - 1)) },
      { label: text.value.moveDown, icon: "lucide:arrow-down", disabled: index === rows.value.length - 1, onSelect: () => animateReorder(() => moveTo(index, index + 1)) },
    )
  return own.length ? [...kit, { ...own[0]!, separatorBefore: true }, ...own.slice(1)] : kit
}
const lengthOf = (track: PlayerTrack) => (track.live ? text.value.live : track.duration ? formatTime(track.duration * 1000, "clock") : "")

const ui = useUi<TrackListPart>(
  "trackList",
  () => ({
    root: "relative @container",
    row: "h-15 rounded-control",
    cover: "size-10",
    number: "grid size-10 place-items-center text-sm tabular-nums text-muted",
    // A narrow queue gives the length up for the name: its row also holds a menu and a grip.
    duration: ["min-w-10 text-end text-sm tabular-nums text-muted", sorts.value ? "@max-md:hidden" : ""].join(" "),
    grip: "grid h-11 w-6 shrink-0 cursor-grab touch-none place-items-center rounded-inner text-muted outline-none lp-state hover:text-ink focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing pointer-coarse:hidden",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div ref="root" :class="rootClass" v-bind="rest" data-lp-track-list data-part="root">
    <div v-if="loading" aria-busy="true">
      <LpObjectRow v-for="i in 5" :key="i" loading :class="ui.row" />
    </div>
    <slot v-else-if="!rows.length" name="empty">
      <LpEmptyState compact :title="queue ? text.queueEmpty : text.nothing" :description="queue ? text.queueEmptyHint : undefined">
        <template #media><span class="grid size-11 place-items-center rounded-pill bg-surface-soft text-muted"><PlayerGlyph name="queue" :size="20" /></span></template>
      </LpEmptyState>
    </slot>
    <ul v-else ref="list" class="m-0 list-none p-0" :aria-label="label ?? (queue ? text.queue : undefined)" data-drop-zone="tracks" data-drop-sort>
      <li v-if="range.before" aria-hidden="true" :style="{ height: `${range.before}px` }" />
      <li
        v-for="index in drawn"
        :key="rows[index]!.key"
        v-bind="rowAttrs(index)"
        :data-drag-key="sorts ? rows[index]!.key : undefined"
        class="group/track rounded-control data-[drag-source]:opacity-40"
        :class="grabbed?.key === rows[index]!.key ? 'bg-brand/10 ring-1 ring-brand' : ''"
        :aria-current="isCurrent(rows[index]!) ? 'true' : undefined"
        :aria-setsize="rows.length"
        :aria-posinset="index + 1"
      >
        <LpObjectRow
          :title="rows[index]!.track.title"
          :sub="rows[index]!.track.unavailable ? text.unavailable : rows[index]!.track.artist"
          :label="isCurrent(rows[index]!) && player.wantsPlay.value ? text.pause : text.playTrack.replace('{title}', rows[index]!.track.title)"
          :selected="isCurrent(rows[index]!)"
          selected-look="quiet"
          :disabled="rows[index]!.track.unavailable"
          :menu="menuOf(rows[index]!, index)"
          :menu-touch="!sorts"
          :class="[ui.row, rows[index]!.track.unavailable ? 'opacity-100! [&_[data-part=title]]:text-muted' : '']"
          interactive
          @select="press(rows[index]!, index)"
        >
          <template #leading>
            <span class="relative block" :class="numbered ? ui.number : ''">
              <LpCover v-if="!numbered" :src="rows[index]!.track.cover" :seed="rows[index]!.track.album ?? rows[index]!.track.id" :class="[ui.cover, rows[index]!.track.unavailable ? 'opacity-45' : '']" data-part="cover" />
              <span v-else-if="!isCurrent(rows[index]!)" class="pointer-fine:group-hover/track:opacity-0">{{ index + 1 }}</span>
              <span
                class="absolute inset-0 grid place-items-center rounded-control transition-opacity duration-(--duration-fast) motion-reduce:transition-none"
                :class="[
                  numbered ? 'text-brand' : 'bg-black/55 text-white',
                  isCurrent(rows[index]!) ? '' : rows[index]!.track.unavailable ? 'opacity-0' : 'opacity-0 pointer-fine:group-hover/track:opacity-100',
                ]"
                aria-hidden="true"
              >
                <PlayingBars v-if="isCurrent(rows[index]!)" :playing="player.status.value === 'playing'" />
                <PlayGlyph v-else :size="14" />
              </span>
            </span>
          </template>
          <template #trailing>
            <span class="flex items-center gap-2">
              <slot name="trailing" :track="rows[index]!.track" :index="index" />
              <span :class="ui.duration" data-part="duration">{{ lengthOf(rows[index]!.track) }}</span>
            </span>
          </template>
          <template #actions>
            <LpDropdownMenu :items="menuOf(rows[index]!, index)" right-click-too>
              <template #trigger>
                <LpButton variant="muted" size="sm" square class="pointer-coarse:size-11" :aria-label="text.trackMenu.replace('{title}', rows[index]!.track.title)"><LpIcon name="lucide:ellipsis" :size="16" /></LpButton>
              </template>
            </LpDropdownMenu>
            <span
              v-if="sorts"
              :data-track-grip="rows[index]!.key"
              :class="ui.grip"
              data-part="grip"
              role="button"
              tabindex="0"
              :aria-label="text.reorder.replace('{title}', rows[index]!.track.title)"
              :aria-description="text.reorderHelp"
              :aria-pressed="grabbed?.key === rows[index]!.key"
              @keydown="onGripKeydown($event, rows[index]!, index)"
              @blur="grabbed = null"
            >
              <LpIcon name="lucide:grip-vertical" :size="15" />
            </span>
          </template>
        </LpObjectRow>
      </li>
      <li v-if="range.after" aria-hidden="true" :style="{ height: `${range.after}px` }" />
    </ul>
    <LpLiveRegion :text="announcer.text" assertive />
  </div>
</template>

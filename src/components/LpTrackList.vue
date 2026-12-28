<script lang="ts">
export default { inheritAttrs: false, appDefaults: true }

/** The track list's parts, for its `ui` prop, `lpConfig({ ui: { trackList } })` and `[data-part]` CSS. */
export type TrackListPart = "root" | "item" | "row" | "cover" | "veil" | "number" | "title" | "artist" | "duration" | "menu" | "grip"

/** What the slots of a row are given. */
export interface TrackRowScope {
  player: AudioPlayer
  track: PlayerTrack
  index: number
  /** The track the player is on. */
  current: boolean
  /** And its sound is going. */
  playing: boolean
  /** What a press on the row does. */
  press: () => void
}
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
 * - Right click, long press and the "…" button open the same menu: play, play
 *   next, add to queue (or remove from it), and what `menu` makes of them;
 *   `activate` changes what a press does, `middleClick` what the wheel's button does
 *   (to the end of the queue; a link inside a row keeps its new tab).
 * - Up and down go from row to row, Enter plays, Delete takes a row out of
 *   the queue, and Ctrl+Z or the toast puts it back for a few seconds (`undo`).
 * - The `row` slot draws whole rows, and there is a slot for each thing in
 *   one: leading, playing (the moving bars), title, trailing.
 */
import { computed, nextTick, ref, watch, type ComponentPublicInstance } from "vue"
import type { AudioPlayer } from "../composables/useAudioPlayer"
import { useDragDrop } from "../composables/useDragDrop"
import { rowIn, rowOut } from "../composables/listMotion"
import { reorderItems, useReorderKeys, useReorderVoice } from "../composables/reorderKeys"
import { rowStep } from "../composables/rowKeys"
import { matchesCombo } from "../composables/useHotkeys"
import { useLabels } from "../composables/useLpConfig"
import { mergeClass, useMergedAttrs } from "../composables/useMergedClass"
import type { PlayerTrack } from "../composables/playerQueue"
import { scrollToElement } from "../composables/scroll"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useVirtualRows } from "../composables/useVirtualRows"
import LpButton from "./LpButton.vue"
import LpCoverArt from "./LpCoverArt.vue"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import LpDropdownMenu from "./LpDropdownMenu.vue"
import LpIcon from "./LpIcon.vue"
import LpLiveRegion from "./LpLiveRegion.vue"
import LpObjectRow from "./LpObjectRow.vue"
import PlayerEmpty from "./PlayerEmpty.vue"
import PlayGlyph from "./PlayGlyph.vue"
import PlayingBars from "./PlayingBars.vue"
import { apart, clearItem } from "./playerMenus"
import { usePartScope, type PlayerSlot } from "./playerParts"
import { usePlayerUndo, type PlayerUndo } from "./playerUndo"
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
    /** Where the grip of a sortable list stands in a row. */
    grip?: "start" | "end"
    /** Placeholder rows while the list is on its way. */
    loading?: boolean
    /** A row's menu: false for none, or a function that gets the kit's items and answers the ones to show, in its own order and with the app's own. */
    menu?: boolean | ((items: ContextMenuItemDef[], track: PlayerTrack, index: number) => ContextMenuItemDef[])
    /** What a press on a row does instead of playing from it. `play` is that usual action. */
    activate?: (track: PlayerTrack, index: number, play: () => void) => void
    /** What a press with the wheel does: puts the track at the end of the queue, nothing (false), or your own. */
    middleClick?: boolean | ((track: PlayerTrack, index: number) => void)
    /** What a removal from the queue offers: a toast with Undo and Ctrl+Z (default), nothing (false), or your own way to say it. */
    undo?: PlayerUndo
    /** The list's accessible name. */
    label?: string
    labels?: Partial<PlayerLabels>
    /** Classes for the parts: root, item (the place a row stands in; `data-grabbed` while the keys carry it), row, cover, veil (over the cover, under the moving bars), number, title, artist, duration, menu (the "…" button), grip. */
    ui?: UiOverrides<TrackListPart>
  }>(),
  { tracks: () => [], menu: true, activate: undefined, middleClick: true, grip: "start", undo: undefined },
)
const emit = defineEmits<{
  /** A row was pressed; the kit has already acted on it. */
  (e: "select", track: PlayerTrack, index: number): void
  (e: "update:tracks", tracks: PlayerTrack[]): void
  (e: "move", track: PlayerTrack, from: number, to: number): void
}>()
defineSlots<{
  /** A whole row. Its place in the list, its menu and dragging stay. */
  row?(props: TrackRowScope): unknown
  /** In place of the cover or the number, the playing mark included. */
  leading?(props: TrackRowScope): unknown
  /** In place of the moving bars on the current track. */
  playing?(props: TrackRowScope): unknown
  /** In place of the title. */
  title?(props: TrackRowScope): unknown
  /** After the title and the artist, before the length: a heart, a badge. */
  trailing?(props: TrackRowScope): unknown
  /** In place of the built-in empty state. */
  empty?: PlayerSlot
  /** In place of the placeholder rows. */
  loading?(): unknown
}>()

const player = playerOf(props.player)
const scope = usePartScope(player)
const text = useLabels<PlayerLabels>("audioPlayer", PLAYER_LABELS, () => props.labels)
const taking = usePlayerUndo(player, () => text.value, () => props.undo)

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
  if (props.activate) props.activate(row.track, index, () => start(row, index))
  else start(row, index)
}
function start(row: Row, index: number) {
  if (isCurrent(row)) player.toggle()
  else if (props.queue) player.jump(row.key)
  else player.play(props.tracks, index)
}

const rowScope = (row: Row, index: number): TrackRowScope => {
  const current = isCurrent(row)
  return { player, track: row.track, index, current, playing: current && player.status.value === "playing", press: () => press(row, index) }
}
function onMiddle(event: MouseEvent, row: Row, index: number) {
  if (event.button !== 1 || !props.middleClick || (event.target as Element).closest("a[href]")) return
  event.preventDefault()
  if (typeof props.middleClick === "function") return props.middleClick(row.track, index)
  if (row.track.unavailable) return
  if (props.queue) shift(index, rows.value.length - 1)
  else {
    player.add(row.track)
    live.say(text.value.added.replace("{title}", row.track.title))
  }
}
/** The page would start to scroll by itself. */
const noAutoscroll = (event: MouseEvent) => event.button === 1 && props.middleClick && !(event.target as Element).closest("a[href]") && event.preventDefault()

/* From row to row; what is inside a row keeps its own keys. */
function onListKeydown(event: KeyboardEvent) {
  const item = (event.target as Element).closest<HTMLElement>("li[data-track-index]")
  if (!item) return
  const index = Number(item.dataset.trackIndex)
  const last = rows.value.length - 1
  if ((event.key === "Delete" || event.key === "Backspace") && props.queue && !event.defaultPrevented && !(event.ctrlKey || event.metaKey || event.altKey || event.shiftKey)) {
    event.preventDefault()
    return takeOut(index)
  }
  if (props.queue && !event.defaultPrevented && !event.repeat && matchesCombo(event, "Ctrl+Z")) {
    const before = new Set(rows.value.map((row) => row.key))
    if (!taking.undo()) return
    event.preventDefault()
    const back = rows.value.findIndex((row) => !before.has(row.key))
    return focusRow(back < 0 ? index : back)
  }
  const to = rowStep(event, index, last)
  if (to !== null) focusRow(to)
}
/** Out of the queue, and the focus on the one that takes its place. */
function takeOut(index: number) {
  taking.remove(rows.value[index]!.key)
  focusRow(Math.min(index, rows.value.length - 1))
}
function focusRow(index: number) {
  scrollToIndex(index, "nearest")
  void nextTick(() => requestAnimationFrame(() => root.value?.querySelector<HTMLElement>(`li[data-track-index="${index}"] :is(button, [tabindex="0"], a[href])`)?.focus()))
}

/* Reorder: one move for the pointer, the keys and the queue alike. */
const root = ref<HTMLElement | null>(null)
const { live, say, step } = useReorderVoice(
  () => ({ grabbed: text.value.grabbed, moved: text.value.moved, dropped: text.value.dropped, cancelled: text.value.moveCancelled }),
  () => rows.value.length,
)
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
}
/** A move of one press, from a menu or the wheel's button. */
function shift(from: number, to: number) {
  const row = rows.value[from]
  if (!row || from === to) return
  step(false)
  animateReorder(() => moveTo(from, to))
  say("moved", row.track.title, to)
}
const indexOf = (key: string) => rows.value.findIndex((row) => row.key === key)
const { dragging, animateReorder } = useDragDrop<string, string>({
  root,
  enabled: sorts,
  onDrop(key, _zone, _from, { before }) {
    const from = indexOf(key)
    const target = before === null ? rows.value.length : indexOf(before)
    const to = target > from ? target - 1 : target
    const name = rows.value[from]?.track.title
    moveTo(from, to)
    if (name !== undefined) say("dropped", name, to)
  },
})
const { grabbed, ...keys } = useReorderKeys({
  count: () => rows.value.length,
  move: (from, to) => {
    if (from === to) return
    step(!!grabbed.value)
    animateReorder(() => moveTo(from, to))
  },
  say: (what, key, index) => say(what, rows.value.find((row) => row.key === key)?.track.title ?? "", index),
  async focus(key) {
    await nextTick()
    // Carried from one end of a long list to the other, it is not drawn there yet, and then glides: the browser would scroll after it.
    await scrollToIndex(indexOf(key), "nearest")
    root.value?.querySelector<HTMLElement>(`[data-track-grip="${CSS.escape(key)}"]`)?.focus({ preventScroll: on.value })
  },
})

const list = ref<HTMLElement | null>(null)
const setList = (group: Element | ComponentPublicInstance | null) => void (list.value = ((group as ComponentPublicInstance | null)?.$el as HTMLElement | undefined) ?? null)

/*
 * A row taken out folds up and one put in opens, by its height, as in
 * LpSortableList. Rows come and go for other reasons too: scrolling draws and
 * drops them, another list takes the place of this one. Only a few rows that
 * really joined or left move.
 */
const FEW = 8
const opens = new Set<string>()
const folds = new Set<string>()
watch(
  () => rows.value.map((row) => row.key),
  (now, before) => {
    const [is, was] = [new Set(now), new Set(before)]
    const came = now.filter((key) => !was.has(key))
    const left = before.filter((key) => !is.has(key))
    opens.clear()
    folds.clear()
    if (came.length + left.length > FEW || left.length === before.length) return
    came.forEach((key) => opens.add(key))
    left.forEach((key) => folds.add(key))
  },
)
const KEY = "data-lp-virtual-row"
const onRowEnter = (el: Element, done: () => void) => (opens.delete(el.getAttribute(KEY) ?? "") ? rowIn(el, done) : done())
function onRowLeave(el: Element, done: () => void) {
  if (!folds.has(el.getAttribute(KEY) ?? "")) return done()
  // On its way out it is no row any more: not for the keys, a drag or the heights.
  for (const name of [KEY, "data-track-index", "data-drag-key"]) el.removeAttribute(name)
  ;(el as HTMLElement).inert = true
  rowOut(el, done)
}
/** How tall a row is, from the first one drawn: a long list knows where the rest will stand, however tall `ui.row` makes them. */
const rowTall = ref(60)
const { on, range, rows: drawn, rowAttrs, scrollToIndex } = useVirtualRows({
  count: () => rows.value.length,
  key: (index) => rows.value[index]?.key ?? String(index),
  estimate: () => (rows.value.length > 50 ? rowTall.value : undefined),
  list,
  keep: () => {
    const held = dragging.value ?? grabbed.value?.key
    return held ? indexOf(held) : null
  },
})
defineExpose({
  /** Scrolls the current track into view. */
  scrollToCurrent: () => (on.value ? scrollToIndex(rows.value.findIndex(isCurrent), "center") : scrollToElement(list.value?.querySelector("[aria-current]"), { block: "center" })),
})

function menuOf(row: Row, index: number): ContextMenuItemDef[] {
  if (!props.menu) return []
  const current = isCurrent(row)
  const pauses = current && player.showsPause.value
  const kit: ContextMenuItemDef[] = [{ label: pauses ? text.value.pause : text.value.play, icon: pauses ? "lucide:pause" : "lucide:play", shortcut: "Enter", disabled: row.track.unavailable, onSelect: () => start(row, index) }]
  kit.push(...(props.queue
    ? [
        { label: text.value.playNext, icon: "lucide:arrow-up-to-line", disabled: index < 2, onSelect: () => shift(index, 1) },
        { label: text.value.toEnd, icon: "lucide:arrow-down-to-line", disabled: index === rows.value.length - 1, onSelect: () => shift(index, rows.value.length - 1) },
        { label: text.value.remove, icon: "lucide:x", shortcut: "Delete", onSelect: () => takeOut(index) },
        clearItem(text.value, taking),
      ]
    : [
        { label: text.value.playNext, icon: "lucide:arrow-right", disabled: row.track.unavailable, onSelect: () => player.add(row.track, "next") },
        { label: text.value.addToQueue, icon: "lucide:plus", disabled: row.track.unavailable, onSelect: () => player.add(row.track) },
      ]))
  // The grip is not shown to a finger, which holds the row instead; these are the way for a screen reader there.
  if (sorts.value) kit.push(...apart(reorderItems({ up: text.value.moveUp, down: text.value.moveDown, ...(props.queue ? {} : { top: text.value.moveTop, bottom: text.value.moveBottom }) }, index, rows.value.length - 1, (to) => shift(index, to))))
  return typeof props.menu === "function" ? props.menu(kit, row.track, index) : kit
}
const lengthOf = (track: PlayerTrack) => (track.live ? text.value.live : track.duration ? formatTime(track.duration * 1000, "clock") : "")

const ui = useUi<TrackListPart>(
  "trackList",
  () => ({
    root: "relative @container",
    // A button reached by the keys stops a little inside the edge of what scrolls, with its ring whole.
    item: "group/track rounded-tile **:scroll-my-2 data-[drag-source]:opacity-40 data-grabbed:bg-brand/10 data-grabbed:ring-1 data-grabbed:ring-brand",
    // The grip at the start stands in the row's own padding, so the pictures keep one line.
    row: ["h-15", sorts.value && props.grip === "start" ? "transition-[background-color,box-shadow,opacity,padding] any-pointer-fine:ps-8" : ""].join(" "),
    cover: "size-10",
    veil: "absolute inset-0 grid place-items-center rounded-control transition-opacity duration-(--duration-fast) motion-reduce:transition-none",
    title: "",
    artist: "",
    menu: "any-pointer-coarse:size-11",
    number: "grid size-10 place-items-center text-sm tabular-nums text-muted",
    // A narrow queue gives the length up for the name: its row also holds a menu and a grip.
    duration: ["min-w-10 text-end text-sm tabular-nums text-muted", sorts.value ? "@max-md:hidden" : ""].join(" "),
    grip: `${props.grip === "start" ? "absolute top-1/2 -start-7 z-2 -translate-y-1/2" : ""} grid size-6 shrink-0 cursor-grab touch-none place-items-center rounded-inner text-muted outline-none lp-state hover:bg-ink/[0.06] hover:text-ink focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing not-any-pointer-fine:hidden`,
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
watch(
  [list, () => ui.value.row],
  () => {
    const tall = list.value?.querySelector<HTMLElement>("[data-track-index]")?.offsetHeight
    if (tall) rowTall.value = tall
  },
  { flush: "post" },
)
</script>

<template>
  <div ref="root" :class="rootClass" data-lp-track-list data-part="root" v-bind="rest">
    <div v-if="loading" aria-busy="true">
      <slot name="loading"><LpObjectRow v-for="i in 5" :key="i" loading :class="ui.row" :ui="{ skeleton: numbered ? 'm-3 size-4 rounded-inner' : 'size-10 rounded-control' }" /></slot>
    </div>
    <slot v-else-if="!rows.length" name="empty" v-bind="scope">
      <PlayerEmpty name="queue" :title="queue ? text.queueEmpty : text.nothing" :description="queue ? text.queueEmptyHint : undefined" />
    </slot>
    <TransitionGroup v-else :ref="setList" tag="ul" :css="false" class="m-0 list-none p-0" :aria-label="label ?? (queue ? text.queue : undefined)" data-drop-zone="tracks" data-drop-sort @keydown="onListKeydown" @enter="onRowEnter" @leave="onRowLeave">
      <li v-if="range.before" key="lp-before" aria-hidden="true" :style="{ height: `${range.before}px` }" />
      <li
        v-for="index in drawn"
        :key="rows[index]!.key"
        v-bind="rowAttrs(index)"
        :data-track-index="index"
        :data-drag-key="sorts ? rows[index]!.key : undefined"
        :class="ui.item"
        data-part="item"
        :data-grabbed="grabbed?.key === rows[index]!.key || undefined"
        :aria-current="isCurrent(rows[index]!) ? 'true' : undefined"
        :aria-setsize="rows.length"
        :aria-posinset="index + 1"
        @mousedown="noAutoscroll"
        @auxclick="onMiddle($event, rows[index]!, index)"
      >
        <LpContextMenu v-if="$slots.row" :items="menuOf(rows[index]!, index)" :touch="!sorts">
          <div><slot name="row" v-bind="rowScope(rows[index]!, index)" /></div>
        </LpContextMenu>
        <LpObjectRow
          v-else
          :title="rows[index]!.track.title"
          :label="isCurrent(rows[index]!) && player.wantsPlay.value ? text.pause : text.playTrack.replace('{title}', rows[index]!.track.title)"
          :selected="isCurrent(rows[index]!)"
          selected-look="quiet"
          :disabled="rows[index]!.track.unavailable"
          :menu="props.menu ? menuOf(rows[index]!, index) : undefined"
          :menu-touch="!sorts"
          :class="[ui.row, rows[index]!.track.unavailable ? 'opacity-100! [&_[data-part=title]]:text-muted' : '']"
          :ui="{ title: ui.title }"
          interactive
          @select="press(rows[index]!, index)"
        >
          <template #title>
            <slot name="title" v-bind="rowScope(rows[index]!, index)"><span dir="auto" class="block w-fit max-w-full lp-cut">{{ rows[index]!.track.title }}</span></slot>
          </template>
          <template v-if="rows[index]!.track.unavailable || rows[index]!.track.artist" #sub>
            <span dir="auto" :class="mergeClass('block w-fit max-w-full lp-cut', ui.artist)" data-part="artist">{{ rows[index]!.track.unavailable ? text.unavailable : rows[index]!.track.artist }}</span>
          </template>
          <template #leading>
            <span
              v-if="sorts && grip === 'start'"
              :data-track-grip="rows[index]!.key"
              :class="ui.grip"
              data-part="grip"
              role="button"
              tabindex="0"
              :aria-label="text.reorder.replace('{title}', rows[index]!.track.title)"
              :aria-description="text.reorderHelp"
              :aria-pressed="grabbed?.key === rows[index]!.key"
              @keydown="keys.onKeydown($event, rows[index]!.key, index)"
              @blur="keys.onBlur(rows[index]!.key)"
            >
              <LpIcon name="lucide:grip-vertical" :size="14" />
            </span>
            <slot name="leading" v-bind="rowScope(rows[index]!, index)">
            <span :class="['relative block', numbered ? ui.number : '']" :data-part="numbered ? 'number' : undefined">
              <LpCoverArt v-if="!numbered" :src="rows[index]!.track.cover" :seed="rows[index]!.track.album ?? rows[index]!.track.id" :class="[ui.cover, rows[index]!.track.unavailable ? 'opacity-45' : '']" data-part="cover" />
              <span v-else-if="!isCurrent(rows[index]!)" class="pointer-fine:group-hover/track:opacity-0">{{ index + 1 }}</span>
              <span
                :class="mergeClass(
                  numbered ? 'text-brand' : 'bg-black/55 text-white',
                  isCurrent(rows[index]!) ? '' : rows[index]!.track.unavailable ? 'opacity-0' : 'opacity-0 pointer-fine:group-hover/track:opacity-100',
                  ui.veil,
                )"
                data-part="veil"
                aria-hidden="true"
              >
                <slot v-if="isCurrent(rows[index]!)" name="playing" v-bind="rowScope(rows[index]!, index)"><PlayingBars :playing="player.status.value === 'playing'" /></slot>
                <PlayGlyph v-else :size="14" />
              </span>
            </span>
            </slot>
          </template>
          <template #trailing>
            <span class="flex items-center gap-2">
              <slot name="trailing" v-bind="rowScope(rows[index]!, index)" />
              <span :class="ui.duration" data-part="duration">{{ lengthOf(rows[index]!.track) }}</span>
            </span>
          </template>
          <template #actions>
            <LpDropdownMenu v-if="props.menu" :items="menuOf(rows[index]!, index)" right-click-too>
              <template #trigger>
                <LpButton variant="muted" size="sm" square :class="ui.menu" data-part="menu" :aria-label="text.trackMenu.replace('{title}', rows[index]!.track.title)"><LpIcon name="lucide:ellipsis" :size="16" /></LpButton>
              </template>
            </LpDropdownMenu>
            <span
              v-if="sorts && grip === 'end'"
              :data-track-grip="rows[index]!.key"
              :class="ui.grip"
              data-part="grip"
              role="button"
              tabindex="0"
              :aria-label="text.reorder.replace('{title}', rows[index]!.track.title)"
              :aria-description="text.reorderHelp"
              :aria-pressed="grabbed?.key === rows[index]!.key"
              @keydown="keys.onKeydown($event, rows[index]!.key, index)"
              @blur="keys.onBlur(rows[index]!.key)"
            >
              <LpIcon name="lucide:grip-vertical" :size="14" />
            </span>
          </template>
        </LpObjectRow>
      </li>
      <li v-if="range.after" key="lp-after" aria-hidden="true" :style="{ height: `${range.after}px` }" />
    </TransitionGroup>
    <LpLiveRegion :text="live.text" assertive />
  </div>
</template>

<script lang="ts">
// The consumer's `class` is merged into the root's own (below) rather than
// appended to it, so opt out of the automatic pass-through that would add it
// a second time, unmerged.
export default { inheritAttrs: false }

/** The map picker's parts, for its `ui` prop, `lpConfig({ ui: { mapPicker } })` and `[data-part]` CSS. */
export type MapPickerPart = "root" | "viewport" | "layer" | "tile" | "pin" | "marker" | "controls" | "loader" | "attribution" | "control"
</script>

<script setup lang="ts">
/*
 * Point picker on a raster tile map — drag to pan, wheel or the buttons to
 * zoom, click to drop the pin, arrows and +/−/0 from the keyboard.
 *
 * No mapping library: a slippy map is a grid of <img> tiles placed by the Web
 * Mercator maths in ./address.ts, which is a fraction of what wrapping one
 * would cost — and the kit stays dependency-free.
 *
 * Two things keep it smooth. Panning moves ONE transform on the tile layer:
 * tiles are positioned against a fixed world anchor, so dragging never touches
 * their styles and Vue has nothing to patch per frame. Zooming scales that same
 * layer first and swaps the tile pyramid only once the animation lands, which
 * is how the zoom reads as continuous instead of as a hard cut between levels.
 */
import { clamp } from "../composables/clamp"
import { computed, onBeforeUnmount, ref, watch } from "vue"
import { createDragSession, slopFor, type DragSession } from "../composables/gesture"
import { glide, type Glide } from "../composables/useGesture"
import { nodeWindow } from "../composables/realm"
import { matchesCombo } from "../composables/useHotkeys"
import { type LatLon, OSM_TILES, type TileSource, project, tileUrl, unproject } from "./address"
import LpIcon from "./LpIcon.vue"
import LpLoader from "./LpLoader.vue"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useLabels } from "../composables/useLpConfig"
import { useResizeObserver } from "../composables/useResizeObserver"
import { LazyMenu, menuTarget, useMenuHost } from "../composables/menuHost"
import { joinMenus } from "./menuText"
import type { UseMenuItems } from "./menuItems"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"

/** Wording of the map picker's controls. */
export type MapPickerLabels = {
  zoomIn: string
  zoomOut: string
  locate: string
  recentre: string
  map: string
}

const props = withDefaults(
  defineProps<{
    /** Picked point. Bind with v-model; undefined leaves the map unpinned. */
    modelValue?: LatLon
    /** Tile server. Defaults to OpenStreetMap; swap for your own. */
    tiles?: TileSource
    /** Zoom used on first paint, and when a point arrives from outside. */
    zoom?: number
    /** Where to look when there is no point yet. */
    center?: LatLon
    disabled?: boolean
    /** Any CSS length. */
    height?: string
    /** Offer the "use my location" control (needs a secure context). */
    locatable?: boolean
    zoomInLabel?: string
    zoomOutLabel?: string
    locateLabel?: string
    recentreLabel?: string
    /** Accessible name of the map itself. */
    mapLabel?: string
    /**
     * Class overrides per part: root (the box), viewport (the draggable map), layer
     * (one zoom level's tiles), tile, pin (the marker's anchor), marker (the pin
     * glyph), controls (the button column), control (each zoom, recentre and locate
     * button), loader (the tiles-loading spinner), attribution.
     */
    ui?: UiOverrides<MapPickerPart>
    /**
     * The right-click menu on the map (also Shift+F10 / the menu key): Pick
     * this place, Copy coordinates, Zoom in, Zoom out, Reset view. False
     * leaves the browser's own menu. Words: scope "menu".
     */
    menu?: boolean
    /** The app's own items, below the map's. */
    menuItems?: ContextMenuItemDef[]
  }>(),
  {
    ui: undefined,
    menu: true,
    tiles: () => OSM_TILES,
    zoom: 13,
    center: () => ({ lat: 50.11, lon: 14.44 }),
    height: "20rem",
    locatable: true,
  },
)

const emit = defineEmits<{ (e: "update:modelValue", value: LatLon): void }>()

const labelSet = useLabels<MapPickerLabels>("mapPicker", {
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  locate: "Use my location",
  recentre: "Back to the pin",
  map: "Map — arrows pan, +/− zoom, Enter drops the pin in the centre",
})
const text = computed(() => ({
  zoomIn: props.zoomInLabel ?? labelSet.value.zoomIn,
  zoomOut: props.zoomOutLabel ?? labelSet.value.zoomOut,
  locate: props.locateLabel ?? labelSet.value.locate,
  recentre: props.recentreLabel ?? labelSet.value.recentre,
  map: props.mapLabel ?? labelSet.value.map,
}))

const PAN_STEP = 80
const ZOOM_MS = 220

/*
 * Tiles already fetched this session, by URL. The browser's HTTP cache stops
 * the network request, but a fresh <img> still fades in from nothing — which
 * looks like a reload every time you zoom back to a level you've seen. Tracking
 * them here lets a known tile paint at full opacity straight away. Module-level
 * on purpose: two pickers, or one remounted inside a dialog, share the benefit.
 */
const seenTiles = new Set<string>()

const tileSize = computed(() => props.tiles.tileSize ?? 256)
const minZoom = computed(() => props.tiles.minZoom ?? 1)
const maxZoom = computed(() => props.tiles.maxZoom ?? 19)

const viewport = ref<HTMLElement | null>(null)
const viewWidth = ref(0)
const viewHeight = ref(0)
const level = ref(clampZoom(props.zoom))
const mapCenter = ref<LatLon>(props.modelValue ?? props.center)

// True for the length of a zoom, which is the only time the layers' transforms
// are allowed to transition — during a pan they change every frame and easing
// them would lag the map behind the cursor.
const zooming = ref(false)
let zoomTimer: ReturnType<typeof setTimeout> | undefined
let pruneTimer: ReturnType<typeof setTimeout> | undefined

function clampZoom(value: number) {
  return Math.round(clamp(value, minZoom.value, maxZoom.value))
}

/** World-pixel coordinate of the viewport's top-left corner, at `level`. */
const origin = computed(() => {
  const point = project(mapCenter.value.lat, mapCenter.value.lon, level.value, tileSize.value)
  return { x: point.x - viewWidth.value / 2, y: point.y - viewHeight.value / 2 }
})

interface Tile {
  key: string
  url: string
  left: number
  top: number
  loaded: boolean
}

/*
 * One zoom level's worth of tiles. Each layer keeps its own anchor — a whole
 * tile near the view it was built for — and every tile offset is measured from
 * it, so panning never touches a tile's style: only the layer's translate
 * moves.
 *
 * Zooming pushes a new layer instead of replacing the old one. The outgoing
 * level stays mounted underneath, scaled to match, until the incoming one has
 * painted — otherwise every zoom flashes the background through the gap while
 * the new tiles are still in flight.
 */
interface Layer {
  id: number
  level: number
  anchor: { x: number; y: number }
  tiles: Tile[]
  range: { firstX: number; firstY: number; lastX: number; lastY: number }
}

const layers = ref<Layer[]>([])
let nextLayerId = 1

const active = computed<Layer | undefined>(() => layers.value[layers.value.length - 1])

function anchorFor(atLevel: number) {
  const size = tileSize.value
  const factor = 2 ** (atLevel - level.value)
  return {
    x: Math.floor((origin.value.x * factor) / size) * size,
    y: Math.floor((origin.value.y * factor) / size) * size,
  }
}

function pushLayer() {
  layers.value = [
    ...layers.value,
    {
      id: nextLayerId++,
      level: level.value,
      anchor: anchorFor(level.value),
      tiles: [],
      range: { firstX: 0, firstY: 0, lastX: -1, lastY: -1 },
    },
  ]
  refreshTiles()
}

/** Drop everything under the active layer once it has something to show. */
function pruneLayers() {
  if (layers.value.length < 2) return
  layers.value = [layers.value[layers.value.length - 1]]
}

function reanchor() {
  const layer = active.value
  if (!layer) return
  const next = anchorFor(layer.level)
  const dx = layer.anchor.x - next.x
  const dy = layer.anchor.y - next.y
  if (!dx && !dy) return
  layer.anchor = next
  // Offsets are measured from the anchor, so moving it has to move them by the
  // same amount or the grid jumps.
  for (const tile of layer.tiles) {
    tile.left += dx
    tile.top += dy
  }
}

/** Rebuild the visible set. Existing tiles keep their identity (and their
 *  loaded flag), so a pan only appends the row or column that came into view. */
/** Rebuild the active layer's tiles. Mounted tiles keep their identity (and
 *  their loaded flag), so a pan only appends the row that came into view. */
function refreshTiles() {
  const layer = active.value
  if (!layer || !viewWidth.value || !viewHeight.value) return
  const size = tileSize.value
  const count = 2 ** layer.level
  // A margin of one tile all round means the edge is already painted by the
  // time a drag exposes it.
  const firstX = Math.floor(origin.value.x / size) - 1
  const firstY = Math.floor(origin.value.y / size) - 1
  const lastX = Math.floor((origin.value.x + viewWidth.value) / size) + 1
  const lastY = Math.floor((origin.value.y + viewHeight.value) / size) + 1

  // Most frames of a drag stay inside the tiles already mounted; rebuilding the
  // list for those would hand Vue a fresh array 60 times a second for nothing.
  const seen = layer.range
  if (
    seen.firstX === firstX &&
    seen.firstY === firstY &&
    seen.lastX === lastX &&
    seen.lastY === lastY
  ) {
    return
  }
  layer.range = { firstX, firstY, lastX, lastY }

  const previous = new Map(layer.tiles.map((tile) => [tile.key, tile]))
  const next: Tile[] = []
  for (let y = firstY; y <= lastY; y++) {
    // No tile rows exist past the poles; the x axis wraps instead, so the map
    // keeps going east and west forever.
    if (y < 0 || y >= count) continue
    for (let x = firstX; x <= lastX; x++) {
      const wrapped = ((x % count) + count) % count
      const key = `${layer.level}/${x}/${y}`
      const existing = previous.get(key)
      if (existing) {
        next.push(existing)
        continue
      }
      const url = tileUrl(props.tiles, layer.level, wrapped, y)
      next.push({
        key,
        url,
        left: x * size - layer.anchor.x,
        top: y * size - layer.anchor.y,
        // Anything fetched before paints at once: replaying the fade on a
        // cached tile is what makes a zoom look like a reload.
        loaded: seenTiles.has(url),
      })
    }
  }
  layer.tiles = next
}

const loadingTiles = computed(() => active.value?.tiles.some((tile) => !tile.loaded) ?? false)

function onTileLoad(tile: Tile) {
  tile.loaded = true
  seenTiles.add(tile.url)
  // The outgoing level is only worth keeping until the new one has painted.
  if (!loadingTiles.value) pruneLayers()
}

/*
 * Where a layer sits right now. Its own level's pixels are scaled to the
 * current level's, then translated — so an older layer under the active one
 * lines up exactly and, once `zooming` turns the transition on, glides into
 * place instead of cutting.
 */
function layerStyle(layer: Layer) {
  const factor = 2 ** (layer.level - level.value)
  const originX = origin.value.x * factor
  const originY = origin.value.y * factor
  return {
    transform: `scale(${1 / factor}) translate3d(${layer.anchor.x - originX}px, ${layer.anchor.y - originY}px, 0)`,
    transformOrigin: "0 0",
    transition: zooming.value
      ? "transform var(--duration-medium) var(--ease-emphasized)"
      : undefined,
  }
}

/** Pin position in viewport pixels — it belongs to the map, not to a layer. */
const pin = computed(() => {
  if (!props.modelValue) return null
  const point = project(props.modelValue.lat, props.modelValue.lon, level.value, tileSize.value)
  return { left: point.x - origin.value.x, top: point.y - origin.value.y }
})

function viewportPoint(e: { clientX: number; clientY: number }) {
  const rect = viewport.value?.getBoundingClientRect()
  return rect ? { x: e.clientX - rect.left, y: e.clientY - rect.top } : { x: 0, y: 0 }
}

function toLatLon(at: { x: number; y: number }): LatLon {
  return unproject(origin.value.x + at.x, origin.value.y + at.y, level.value, tileSize.value)
}

const panning = ref(false)
// A drag is a pan, not a pick: a press that never leaves the slop drops the
// pin on release, one that does pans. The kit's drag session makes that call
// and measures the speed at release, and glide coasts on from it.
let session: DragSession | null = null
let coast: Glide | null = null

function stopGlide() {
  coast?.stop()
  coast = null
}

function onPointerDown(e: PointerEvent) {
  if (props.disabled || e.button !== 0 || zooming.value) return
  stopGlide()
  panning.value = true
  session = createDragSession({ x: e.clientX, y: e.clientY }, e.timeStamp, { slop: slopFor(e.pointerType) })
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
}

function onPointerMove(e: PointerEvent) {
  if (!panning.value || !session) return
  const frame = session.move({ x: e.clientX, y: e.clientY }, e.timeStamp)
  if (frame.phase !== "drag") return
  panBy(-(frame.first ? frame.movement.x : frame.delta.x), -(frame.first ? frame.movement.y : frame.delta.y))
}

function onPointerUp(e: PointerEvent) {
  if (!panning.value || !session) return
  panning.value = false
  ;(e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId)
  const end = session.end({ x: e.clientX, y: e.clientY }, e.timeStamp)
  session = null
  if (end.phase !== "drag") {
    if (!props.disabled && e.type !== "pointercancel") emit("update:modelValue", toLatLon(viewportPoint(e)))
    return
  }
  if (e.type === "pointercancel") return
  coast = glide(end.velocity, (dx, dy) => panBy(-dx, -dy), { win: nodeWindow(e.currentTarget as Node) })
}

function panBy(dx: number, dy: number) {
  mapCenter.value = unproject(
    origin.value.x + dx + viewWidth.value / 2,
    origin.value.y + dy + viewHeight.value / 2,
    level.value,
    tileSize.value,
  )
  refreshTiles()
}

/*
 * Zoom: adopt the new level immediately and stack a layer for it. The layers
 * below still describe the old level, so their transforms change too — with
 * `zooming` on, that change is a transition, which is what makes the outgoing
 * tiles scale smoothly under the arriving ones rather than blink out.
 */
function zoomBy(delta: number, at?: { x: number; y: number }) {
  if (props.disabled) return
  const target = clampZoom(level.value + delta)
  if (target === level.value) return
  stopGlide()

  const point = at ?? { x: viewWidth.value / 2, y: viewHeight.value / 2 }
  const ground = toLatLon(point)
  // Recentre so the ground under the anchor point stays under it afterwards.
  const world = project(ground.lat, ground.lon, target, tileSize.value)

  level.value = target
  mapCenter.value = unproject(
    world.x - point.x + viewWidth.value / 2,
    world.y - point.y + viewHeight.value / 2,
    target,
    tileSize.value,
  )

  zooming.value = true
  pushLayer()

  clearTimeout(zoomTimer)
  zoomTimer = setTimeout(() => (zooming.value = false), ZOOM_MS)
  // Backstop: a tile that never loads (offline, 404) must not leave the old
  // level stacked underneath forever.
  clearTimeout(pruneTimer)
  pruneTimer = setTimeout(pruneLayers, 1200)
}

function onWheel(e: WheelEvent) {
  if (props.disabled) return
  e.preventDefault()
  zoomBy(e.deltaY < 0 ? 1 : -1, viewportPoint(e))
}

function onDoubleClick(e: MouseEvent) {
  zoomBy(1, viewportPoint(e))
}

function onKeydown(e: KeyboardEvent) {
  if (props.disabled) return
  if (matchesCombo(e, ["+", "=", "-", "0"])) {
    e.preventDefault()
    if (matchesCombo(e, "0")) recentre()
    else zoomBy(matchesCombo(e, "-") ? -1 : 1)
    return
  }
  switch (e.key) {
    case "ArrowUp":
      e.preventDefault()
      panBy(0, -PAN_STEP)
      break
    case "ArrowDown":
      e.preventDefault()
      panBy(0, PAN_STEP)
      break
    case "ArrowLeft":
      e.preventDefault()
      panBy(-PAN_STEP, 0)
      break
    case "ArrowRight":
      e.preventDefault()
      panBy(PAN_STEP, 0)
      break
    // Without this a keyboard could pan and zoom but never actually pick.
    case "Enter":
    case " ": {
      const el = viewport.value
      if (!el) return
      e.preventDefault()
      emit("update:modelValue", toLatLon({ x: el.clientWidth / 2, y: el.clientHeight / 2 }))
      break
    }
  }
}

const canRecentre = computed(() => {
  if (!pin.value) return false
  const { left, top } = pin.value
  return left < 0 || top < 0 || left > viewWidth.value || top > viewHeight.value
})

function recentre() {
  if (!props.modelValue) return
  stopGlide()
  mapCenter.value = props.modelValue
  reanchor()
  refreshTiles()
}

const locating = ref(false)

function locate() {
  if (!navigator.geolocation || locating.value) return
  locating.value = true
  navigator.geolocation.getCurrentPosition(
    (position) => {
      locating.value = false
      const next = { lat: position.coords.latitude, lon: position.coords.longitude }
      emit("update:modelValue", next)
      mapCenter.value = next
      reanchor()
      refreshTiles()
    },
    () => {
      locating.value = false
    },
    { enableHighAccuracy: true, timeout: 10_000 },
  )
}

/** Back where the map started: on the pin (or `center`) at the first zoom. */
function resetView() {
  if (props.disabled) return
  stopGlide()
  mapCenter.value = props.modelValue ?? props.center
  const target = clampZoom(props.zoom)
  if (target !== level.value) {
    level.value = target
    pushLayer()
    return
  }
  reanchor()
  refreshTiles()
}

// Where on the map the menu was asked for: the pointer, or the middle from the keyboard.
let menuAt = { x: 0, y: 0 }
function onMapMenu(event: MouseEvent) {
  const keyboard = event.clientX === 0 && event.clientY === 0
  menuAt = keyboard ? { x: viewWidth.value / 2, y: viewHeight.value / 2 } : viewportPoint(event)
  menuHost.onContextMenu(event)
}
function menuFor(m: UseMenuItems): ContextMenuItemDef[] {
  const l = m.labels.value
  const at = menuAt
  const pinned = props.modelValue
  return [
    { label: l.pickHere, icon: "lucide:map-pin", onSelect: () => emit("update:modelValue", toLatLon(at)) },
    { ...m.copyItem(pinned ? `${pinned.lat.toFixed(6)}, ${pinned.lon.toFixed(6)}` : "", l.copyCoordinates), icon: "lucide:crosshair" },
    { label: text.value.zoomIn, icon: "lucide:zoom-in", separatorBefore: true, disabled: level.value >= maxZoom.value, onSelect: () => zoomBy(1, at) },
    { label: text.value.zoomOut, icon: "lucide:zoom-out", disabled: level.value <= minZoom.value, onSelect: () => zoomBy(-1, at) },
    { label: l.resetView, icon: "lucide:locate-fixed", onSelect: resetView },
  ]
}
const menuHost = useMenuHost(
  (event) => {
    const target = menuTarget(event)
    return target && (props.menu && !props.disabled) ? target : null
  },
  (m) => joinMenus(menuFor(m), props.menuItems),
)

// A point set from outside (a suggestion picked in the form, say) recentres the
// map; panning afterwards must not yank it back, so only the value is watched.
watch(
  () => props.modelValue,
  (value) => {
    if (!value || panning.value) return
    mapCenter.value = value
    if (level.value < props.zoom) {
      level.value = clampZoom(props.zoom)
      pushLayer()
      return
    }
    reanchor()
    refreshTiles()
  },
)

watch(
  () => props.tiles,
  () => {
    layers.value = []
    pushLayer()
  },
)

useResizeObserver(viewport, (entry) => {
  if (!entry) return
  viewWidth.value = entry.contentRect.width
  viewHeight.value = entry.contentRect.height
  if (!layers.value.length) {
    pushLayer()
    return
  }
  reanchor()
  refreshTiles()
})

onBeforeUnmount(() => {
  clearTimeout(zoomTimer)
  clearTimeout(pruneTimer)
  stopGlide()
})

defineExpose({ zoomIn: () => zoomBy(1), zoomOut: () => zoomBy(-1), recentre, locate })

const CONTROL =
  "flex size-8 items-center justify-center rounded-control bg-black/45 text-white/90 outline-none backdrop-blur-sm lp-press hover:bg-black/65 hover:scale-105 focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40"

// The picker is a bordered box with a fixed frame; a consumer fitting it into a panel of their own needs the border and radius to be overridable.
const ui = useUi<MapPickerPart>(
  "mapPicker",
  () => ({
    root: "relative overflow-hidden rounded-control border border-line bg-surface-soft",
    viewport: "absolute inset-0 touch-none select-none outline-none lp-state focus-visible:ring-2 focus-visible:ring-ring",
    layer: "absolute left-0 top-0 will-change-transform motion-reduce:transition-none",
    tile: "absolute max-w-none",
    pin: "pointer-events-none absolute",
    marker: "block animate-[map-pin-in_var(--duration-medium)_var(--ease-emphasized)] text-danger drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)] motion-reduce:animate-none",
    controls: "absolute right-2 top-2 flex flex-col gap-1.5",
    loader: "pointer-events-none absolute left-2 top-2 text-[16px] text-white/70 drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]",
    attribution: "pointer-events-none absolute bottom-0 right-0 rounded-tl-control bg-black/45 px-1.5 py-0.5 text-[10px] text-white/75 backdrop-blur-sm",
    control: CONTROL,
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div
    :class="rootClass"
    data-lp-map-picker
    data-part="root"
    v-bind="rest"
    :style="{ height }"
  >
    <div
      ref="viewport"
      :class="[ui.viewport, disabled ? 'cursor-not-allowed opacity-55' : panning ? 'cursor-grabbing' : 'cursor-grab']"
      data-part="viewport"
      :tabindex="disabled ? -1 : 0"
      role="application"
      :aria-label="text.map"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
      @wheel="onWheel"
      @dblclick="onDoubleClick"
      @keydown="onKeydown"
      @contextmenu="onMapMenu"
    >
      <!-- Oldest level first, so an arriving one paints over the one it
           replaces and the swap has no gap to show through. -->
      <div
        v-for="layer in layers"
        :key="layer.id"
        :class="ui.layer" data-part="layer"
        :style="layerStyle(layer)"
      >
        <img
          v-for="tile in layer.tiles"
          :key="tile.key"
          :src="tile.url"
          alt=""
          draggable="false"
          :class="[ui.tile, tile.loaded ? '' : 'animate-[map-tile-in_var(--duration-medium)_ease] motion-reduce:animate-none']"
          data-part="tile"
          :style="{
            left: `${tile.left}px`,
            top: `${tile.top}px`,
            width: `${tileSize}px`,
            height: `${tileSize}px`,
          }"
          @load="onTileLoad(tile)"
        />
      </div>

      <span
        v-if="pin"
        :class="ui.pin" data-part="pin"
        :style="{ left: `${pin.left}px`, top: `${pin.top}px`, transform: 'translate(-50%, -100%)' }"
      >
        <LpIcon
          name="lucide:map-pin"
          :size="30"
          :class="ui.marker" data-part="marker"
        />
      </span>
    </div>

    <div :class="ui.controls" data-part="controls">
      <button
        :class="ui.control"
        data-part="control"
        type="button"
        :disabled="disabled || level >= maxZoom"
        :title="text.zoomIn"
        :aria-label="text.zoomIn"
        @click="zoomBy(1)"
      >
        <LpIcon name="lucide:plus" :size="16" />
      </button>
      <button
        :class="ui.control"
        data-part="control"
        type="button"
        :disabled="disabled || level <= minZoom"
        :title="text.zoomOut"
        :aria-label="text.zoomOut"
        @click="zoomBy(-1)"
      >
        <LpIcon name="lucide:minus" :size="16" />
      </button>
      <button
        v-if="canRecentre"
        :class="ui.control"
        data-part="control"
        type="button"
        :title="text.recentre"
        :aria-label="text.recentre"
        @click="recentre"
      >
        <LpIcon name="lucide:locate-fixed" :size="16" />
      </button>
      <button
        v-if="locatable"
        :class="ui.control"
        data-part="control"
        type="button"
        :disabled="disabled || locating"
        :title="text.locate"
        :aria-label="text.locate"
        :aria-busy="locating || undefined"
        @click="locate"
      >
        <!-- At once, since it takes the crosshair's place; silent, since the
             button's aria-busy already says it. -->
        <LpLoader v-if="locating" size="inline" :delay="0" aria-hidden="true" class="text-[16px]" />
        <LpIcon v-else name="lucide:crosshair" :size="16" />
      </button>
    </div>

    <!-- Driven by `active` so cached tiles show nothing and a pan does not
         blink it. Silent: tiles load on every pan and zoom, and announcing
         each batch would only be noise. -->
    <LpLoader
      :active="loadingTiles"
      size="inline"
      aria-hidden="true"
      :class="ui.loader" data-part="loader"
    />

    <p
      v-if="props.tiles.attribution"
      :class="ui.attribution" data-part="attribution"
    >
      {{ props.tiles.attribution }}
    </p>
    <LazyMenu v-if="menuHost.wanted.value" v-bind="menuHost.props" />
  </div>
</template>

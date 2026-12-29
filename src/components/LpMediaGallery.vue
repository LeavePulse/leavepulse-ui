<script lang="ts">
/** The media gallery's parts, for its `ui` prop, `lpConfig({ ui: { mediaGallery } })` and `[data-part]` CSS. */
export type MediaGalleryPart = "root" | "tile" | "image" | "cover" | "coverLabel" | "more" | "hover" | "icon"
</script>

<script setup lang="ts">
/*
 * A grid of thumbnails that opens into the lightbox.
 *
 * The pairing is the point: LpLightbox already knows how to page, zoom, rotate
 * and download a set of images, but it has no way in — something has to show
 * the set and say which one was clicked. That something is otherwise rewritten
 * per feature, each time with its own idea of what a missing image looks like
 * and whether the keyboard can reach it.
 *
 * Deliberately nothing but a grid. Column counts and gaps are all it decides;
 * a layout where the first image is large and the next two are narrow is a
 * composition, and it belongs to the feature that wants it — which can lay its
 * own elements over this grid, or pass `columns` per breakpoint and be done.
 * The kit's job is the part that repeats: the thumbnails, the focus ring, the
 * counter on an overflowing set, and the wiring to the lightbox.
 *
 * Items are LightboxItem, not a shape of this component's own, so a set can go
 * straight from here into the lightbox with nothing in between. `thumb` is the
 * small source when one exists; without it the grid shows `src`, which is
 * correct but heavier, and that is the caller's call to make.
 *
 * An item marked `spoiler` arrives covered and takes a click to uncover. The
 * cover is per image and the reveal is remembered per image, because a set is
 * usually mixed — one marked screenshot among plain ones.
 */
import { computed, ref, watch } from "vue"
import { fileNameOf, isVideoItem, type LightboxItem } from "./lightbox"
import { joinMenus, useMenuItems } from "./menuItems"
import { afterMenuCloses } from "../composables/menuRoot"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useLabels } from "../composables/useLpConfig"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import LpIcon from "./LpIcon.vue"
import LpLightbox from "./LpLightbox.vue"
import VideoThumb from "./VideoThumb.vue"

/** Wording of the media gallery. `{n}` and `{total}` are replaced. */
export type MediaGalleryLabels = {
  gallery: string
  image: string
  spoiler: string
  showSpoiler: string
  showMore: string
}

const DEFAULT_LABELS: MediaGalleryLabels = {
  /** Accessible name of the grid. */
  gallery: "Media",
  /** Name of an image without a title; `{n}` and `{total}` are replaced. */
  image: "Image {n} of {total}",
  /** The word on a covered image. */
  spoiler: "Spoiler",
  /** Accessible name of a covered image. */
  showSpoiler: "Spoiler — show image",
  /** Accessible name of the overflow tile; `{n}` is the hidden count. */
  showMore: "Show {n} more",
}

const props = withDefaults(
  defineProps<{
    /** Images in the set. The same shape LpLightbox takes. */
    items: LightboxItem[]
    /**
     * Thumbnails per row. A number is that many at every width; an object is
     * per breakpoint, e.g. `{ base: 2, md: 3, lg: 4 }`.
     */
    columns?: number | { base?: number; sm?: number; md?: number; lg?: number; xl?: number }
    /** Space between thumbnails, as a Tailwind gap step. */
    gap?: 0 | 0.5 | 1 | 1.5 | 2 | 3 | 4
    /** Shape of each cell. `auto` lets the image decide its own height. */
    aspect?: "square" | "video" | "auto"
    /**
     * Show at most this many, with the remainder as a "+N" badge over the last
     * visible one — the usual treatment for a set too big for the space it has.
     * Clicking the badge opens the lightbox at the first hidden image, because
     * that is the one the count is about.
     */
    max?: number
    /** Open the lightbox on click. Off makes the grid a pure display. */
    openable?: boolean
    /** Passed through to the lightbox. */
    downloadable?: boolean
    /** Passed through to the lightbox. */
    rotatable?: boolean
    /** Accessible name for the grid. Defaults to the `gallery` label. */
    ariaLabel?: string
    /**
     * Right-click menu for a thumbnail (download, copy link, set as cover…),
     * headed by the image's title and the thumbnail itself. Return [] for an
     * image without one; it keeps the browser's own menu.
     */
    itemMenu?: (item: LightboxItem, index: number) => ContextMenuItemDef[]
    /**
     * The kit's own items in a thumbnail's right-click menu (also Shift+F10 /
     * the menu key), above `itemMenu`'s: Open (with `openable`), Copy link and
     * Download (with `downloadable`). A covered spoiler has none. False keeps
     * only `itemMenu`. Words: scope "menu".
     */
    menu?: boolean
    labels?: Partial<MediaGalleryLabels>
    /**
     * Classes per part: root (the grid), tile (a thumbnail's button), image,
     * cover (the spoiler's veil), coverLabel (its word), more (the "+N" on the
     * last tile), hover (the open hint over a tile), icon (its glyph).
     */
    ui?: UiOverrides<MediaGalleryPart>
  }>(),
  {
    columns: 3,
    gap: 2,
    aspect: "square",
    openable: true,
    downloadable: true,
    rotatable: true,
    menu: true,
  },
)

const shared = useMenuItems()

/** A thumbnail's menu: the kit's Open, Copy link and Download, then the app's `itemMenu`. */
function tileMenu(item: LightboxItem, i: number): ContextMenuItemDef[] {
  const own: ContextMenuItemDef[] = []
  if (props.menu && !isHidden(item)) {
    const l = shared.labels.value
    if (props.openable) own.push({ label: l.open, icon: "lucide:maximize-2", onSelect: () => afterMenuCloses(() => activate(i)) })
    own.push({ label: l.copyLink, icon: "lucide:link", onSelect: () => shared.copyText(new URL(item.src, document.baseURI).href) })
    if (props.downloadable) own.push(shared.downloadItem(item.src, fileNameOf(item)))
  }
  return joinMenus(own, props.itemMenu?.(item, i))
}

const text = useLabels<MediaGalleryLabels>("mediaGallery", DEFAULT_LABELS, () => props.labels)

/** `{n}` is the image's position, `{total}` the size of the set. */
function fill(template: string, n: number, total = 0): string {
  return template.replace("{n}", String(n)).replace("{total}", String(total))
}

/*
 * The menu's heading names the image. A covered one shows neither its picture
 * nor its title there: the heading would uncover in a right click what the
 * tile keeps covered until someone asks for it.
 */
function menuTitle(item: LightboxItem, i: number): string {
  if (isHidden(item)) return text.value.spoiler
  return item.title || fill(text.value.image, i + 1, shown.value.length)
}

const emit = defineEmits<{
  /** A thumbnail was activated, before the lightbox opens. */
  (e: "select", item: LightboxItem, index: number): void
  /** A spoiler was uncovered. */
  (e: "reveal", item: LightboxItem): void
  /** An image failed to load from both its thumbnail and its source and left the grid. */
  (e: "broken", item: LightboxItem): void
  (e: "update:open", value: boolean): void
}>()

defineSlots<{
  /** Replace a cell's contents. Gets the item and its index. */
  item(props: { item: LightboxItem; index: number }): unknown
  /** Another player for a video opened in the viewer (LpLightbox's `video`). */
  video(props: { item: LightboxItem; index: number }): unknown
  /** Shown instead of the grid when `items` is empty. */
  empty(): unknown
}>()

const open = ref(false)
const index = ref(0)

// Closing happens inside the lightbox (Escape, the scrim, the X), so the gallery
// reports both edges of v-model:open, not only the one it starts.
watch(open, (value, was) => {
  if (!value && was) emit("update:open", false)
})

/*
 * Images that failed to load. A thumbnail that fails falls back to the full
 * source once; when that fails too the image leaves the grid and the lightbox
 * and `broken` says so. A cell of grey with a broken-picture glyph tells the
 * viewer nothing they can act on, and paging the lightbox onto it is worse.
 * Keyed by `src`, like `revealed`, so a reordered set keeps the right ones out.
 */
const fellBack = ref(new Set<string>())
const broken = ref(new Set<string>())
const shown = computed(() =>
  broken.value.size ? props.items.filter((item) => !broken.value.has(item.src)) : props.items,
)

function thumbOf(item: LightboxItem): string {
  return item.thumb && !fellBack.value.has(item.src) ? item.thumb : item.src
}

function onImageError(item: LightboxItem) {
  if (item.thumb && item.thumb !== item.src && !fellBack.value.has(item.src)) {
    fellBack.value = new Set(fellBack.value).add(item.src)
    return
  }
  if (broken.value.has(item.src)) return
  broken.value = new Set(broken.value).add(item.src)
  emit("broken", item)
}

// `max` counts what is SHOWN, so the badge reads "+N more" rather than "N
// total". A set of 7 capped at 4 shows 4 cells, the last one badged +3.
const visible = computed(() =>
  props.max && shown.value.length > props.max ? shown.value.slice(0, props.max) : shown.value,
)
const hiddenCount = computed(() => Math.max(shown.value.length - visible.value.length, 0))

/*
 * Column classes are written out rather than interpolated. Tailwind scans
 * source text for complete class names, so `grid-cols-${n}` compiles to
 * nothing — the class exists in the DOM and never in the stylesheet. This is
 * the same reason the kit's other size maps are written as literals.
 */
const COLS: Record<number, string> = {
  1: "grid-cols-1",
  2: "grid-cols-2",
  3: "grid-cols-3",
  4: "grid-cols-4",
  5: "grid-cols-5",
  6: "grid-cols-6",
}
const COLS_SM: Record<number, string> = {
  1: "sm:grid-cols-1",
  2: "sm:grid-cols-2",
  3: "sm:grid-cols-3",
  4: "sm:grid-cols-4",
  5: "sm:grid-cols-5",
  6: "sm:grid-cols-6",
}
const COLS_MD: Record<number, string> = {
  1: "md:grid-cols-1",
  2: "md:grid-cols-2",
  3: "md:grid-cols-3",
  4: "md:grid-cols-4",
  5: "md:grid-cols-5",
  6: "md:grid-cols-6",
}
const COLS_LG: Record<number, string> = {
  1: "lg:grid-cols-1",
  2: "lg:grid-cols-2",
  3: "lg:grid-cols-3",
  4: "lg:grid-cols-4",
  5: "lg:grid-cols-5",
  6: "lg:grid-cols-6",
}
const COLS_XL: Record<number, string> = {
  1: "xl:grid-cols-1",
  2: "xl:grid-cols-2",
  3: "xl:grid-cols-3",
  4: "xl:grid-cols-4",
  5: "xl:grid-cols-5",
  6: "xl:grid-cols-6",
}

const GAPS: Record<number, string> = {
  0: "gap-0",
  0.5: "gap-0.5",
  1: "gap-1",
  1.5: "gap-1.5",
  2: "gap-2",
  3: "gap-3",
  4: "gap-4",
}

const ASPECTS = {
  square: "aspect-square",
  video: "aspect-video",
  auto: "",
} as const

const columnClass = computed(() => {
  const c = props.columns
  if (typeof c === "number") return COLS[c] ?? COLS[3]!
  return [
    COLS[c.base ?? 1] ?? COLS[1],
    c.sm ? COLS_SM[c.sm] : "",
    c.md ? COLS_MD[c.md] : "",
    c.lg ? COLS_LG[c.lg] : "",
    c.xl ? COLS_XL[c.xl] : "",
  ]
    .filter(Boolean)
    .join(" ")
})

const ui = useUi<MediaGalleryPart>(
  "mediaGallery",
  () => ({
    root: ["grid", columnClass.value, GAPS[props.gap] ?? GAPS[2]].join(" "),
    tile: "group relative overflow-hidden rounded-card bg-surface-soft outline-none focus-visible:ring-2 focus-visible:ring-ring",
    image: "size-full object-cover transition-transform duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100",
    cover: "pointer-events-none absolute inset-0 flex items-center justify-center",
    coverLabel: "rounded-pill bg-black/55 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-white",
    more: "pointer-events-none absolute inset-0 flex items-center justify-center text-lg font-medium text-white",
    hover: "pointer-events-none absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition-[background-color,opacity] duration-[var(--duration-fast)] group-hover:bg-black/25 group-hover:opacity-100 motion-reduce:transition-none",
    icon: "text-white",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)

function activate(i: number) {
  const item = shown.value[i]
  if (!item) return
  // `select` reports the position in the caller's own array, which is the one
  // they can do anything with — the lightbox's filtered index is internal.
  emit("select", item, props.items.indexOf(item))
  if (!props.openable) return
  // Covered images are not in the lightbox's list, so the index has to be
  // translated into it.
  const at = openIndexOf(i)
  if (at === -1) return
  index.value = at
  if (!open.value) emit("update:open", true)
  open.value = true
}

/** The badge is about the FIRST hidden image, so that is where it opens. */
function openOverflow() {
  activate(visible.value.length)
}

/*
 * Which spoilers have been opened.
 *
 * Keyed by `src` rather than by index, because the index is not a name: a set
 * that gains an image at the front, or is filtered, shifts every position under
 * the cursor, and a grid keyed by index would then show the wrong picture as
 * already-revealed — which for a spoiler is the one failure that matters.
 */
const revealed = ref(new Set<string>())

function isHidden(item: LightboxItem): boolean {
  return Boolean(item.spoiler) && !revealed.value.has(item.src)
}

/*
 * A covered tile takes its click to uncover itself and STOPS there — it does
 * not also open the lightbox. Revealing and viewing are two separate requests,
 * and running them together puts a picture nobody has agreed to see yet
 * full-screen on the first click. The second click opens it like any other.
 */
function reveal(item: LightboxItem) {
  // A new Set, not .add(): a Set mutated in place is the same object, so a
  // computed reading it never sees a change.
  revealed.value = new Set(revealed.value).add(item.src)
  emit("reveal", item)
}

/*
 * The lightbox never receives a covered image. Paging through the set with the
 * arrow keys would otherwise walk straight into one full-screen, having asked
 * nobody — the grid's cover would have been for nothing. Items already revealed
 * pass through untouched, so opening the one you just uncovered still lands on
 * it.
 */
const openItems = computed(() => shown.value.filter((item) => !isHidden(item)))

/** Index within `openItems` of the grid item at `i`, or -1 when it is covered. */
function openIndexOf(i: number): number {
  const item = shown.value[i]
  return item ? openItems.value.indexOf(item) : -1
}

defineExpose({
  /** Open the lightbox at an index — for a "view all" button outside the grid. */
  openAt: (i: number) => {
    const item = props.items[i]
    if (item) activate(shown.value.indexOf(item))
  },
  /** Uncover every spoiler in the set. */
  revealAll: () => {
    const next = new Set(revealed.value)
    for (const item of props.items) if (item.spoiler) next.add(item.src)
    revealed.value = next
  },
})
</script>

<template>
  <div v-if="!shown.length">
    <slot name="empty" />
  </div>

  <div v-else role="group" :aria-label="ariaLabel ?? text.gallery" :class="rootClass" v-bind="rest" data-lp-media-gallery data-part="root">
    <LpContextMenu
      v-for="(item, i) in visible"
      :key="item.src + i"
      :items="tileMenu(item, i)"
      :title="menuTitle(item, i)"
      :title-image="isHidden(item) ? undefined : isVideoItem(item) ? item.poster ?? item.thumb : thumbOf(item)"
      :subtitle="isHidden(item) ? undefined : item.description"
    >
    <button
      type="button"
      :class="[ui.tile, ASPECTS[aspect], openable ? 'cursor-pointer' : 'cursor-default']"
      data-part="tile"
      :aria-label="
        isHidden(item)
          ? text.showSpoiler
          : hiddenCount && i === visible.length - 1
            ? fill(text.showMore, hiddenCount)
            : menuTitle(item, i)
      "
      @click="
        isHidden(item)
          ? reveal(item)
          : hiddenCount && i === visible.length - 1
            ? openOverflow()
            : activate(i)
      "
    >
      <slot name="item" :item="item" :index="i">
        <!-- decoding=async + loading=lazy: a gallery is often far down a page,
             and a grid of full-size sources is the difference between a page
             that settles and one that fetches a megabyte per cell on load.

             On the overflow cell the image carries the blur and the dimming
             itself instead of wearing a scrim — see the "+N" span below for
             why. `scale-[1.06]` goes with the blur: blurring samples past the
             image's own edge, so its outermost pixels fade toward transparent
             and the tile gets a soft translucent rim. Growing the image a
             little pushes that feathered edge outside the clip. -->
        <!-- A video shows its poster or first frame under a play badge, the cover and the overflow dimming riding on it as on a picture. -->
        <VideoThumb
          v-if="isVideoItem(item)"
          :item="item"
          :alt="isHidden(item) ? '' : item.title || ''"
          :media-class="[
            'transition-transform duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100',
            isHidden(item)
              ? 'scale-[1.12] blur-[18px] brightness-[0.6] saturate-[1.1] group-hover:scale-[1.12]'
              : '',
            !isHidden(item) && hiddenCount && i === visible.length - 1
              ? 'scale-[1.06] blur-[2px] brightness-[0.45] group-hover:scale-[1.06]'
              : '',
          ]"
        />
        <img
          v-else
          :src="thumbOf(item)"
          :alt="isHidden(item) ? '' : item.title || ''"
          loading="lazy"
          decoding="async"
          @error="onImageError(item)"
          data-part="image"
          :class="[
            ui.image,
            isHidden(item)
              ? 'scale-[1.12] blur-[18px] brightness-[0.6] saturate-[1.1] group-hover:scale-[1.12]'
              : '',
            !isHidden(item) && hiddenCount && i === visible.length - 1
              ? 'scale-[1.06] blur-[2px] brightness-[0.45] group-hover:scale-[1.06]'
              : '',
          ]"
        >
      </slot>

      <!-- The overflow count on the LAST visible cell. Part of that cell's
           button rather than a sibling, so the tile stays one tab stop and one
           hit target.

           The DARKENING is not here — it rides on the image's own filter (see
           the `img` above). A scrim laid over the image as its own layer is the
           bug LpColorPicker's s/v square documents: a rounded clip is
           antialiased, so the pixels along each corner's arc get only partial
           coverage of the overlay, and the UNDARKENED image shows through the
           rest of the way — a bright fringe tracing the radius, faint at 100%
           and obvious zoomed. Dimming the image itself means the corner clips a
           finished pixel, which fades toward transparent instead of toward
           something that should never be on show. -->
      <!-- A covered tile says so in words. The blur alone is ambiguous — a
           heavily blurred photograph reads as one that failed to load, and the
           label is the difference between "broken" and "click to see". -->
      <span
        v-if="isHidden(item)"
        :class="ui.cover"
        data-part="cover"
      >
        <span :class="ui.coverLabel" data-part="coverLabel">
          {{ text.spoiler }}
        </span>
      </span>

      <span
        v-else-if="hiddenCount && i === visible.length - 1"
        :class="ui.more"
        data-part="more"
      >
        +{{ hiddenCount }}
      </span>

      <span
        v-else-if="openable"
        :class="ui.hover"
        aria-hidden="true"
        data-part="hover"
      >
        <LpIcon name="lucide:maximize-2" :size="18" :class="ui.icon" data-part="icon" />
      </span>
    </button>
    </LpContextMenu>

    <LpLightbox
      v-if="openable"
      v-model:open="open"
      v-model:index="index"
      :items="openItems"
      :downloadable="downloadable"
      :rotatable="rotatable"
    >
      <template v-if="$slots.video" #video="shownVideo"><slot name="video" v-bind="shownVideo" /></template>
    </LpLightbox>
  </div>
</template>

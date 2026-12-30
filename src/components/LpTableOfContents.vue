<script lang="ts">
/** The table of contents' parts, for its `ui` prop, `lpConfig({ ui: { tableOfContents } })` and `[data-part]` CSS. */
export type TableOfContentsPart = "root" | "title" | "list" | "item" | "link" | "indicator"
</script>

<script setup lang="ts">
/*
 * On-this-page table of contents with scroll-spy. Data-driven: pass the heading
 * tree (id + text, optional nested children) and it renders a rail of anchor
 * links, tracking which section is in view from heading positions and sliding
 * a brand indicator to it (motion-v shared layoutId — same feel as Tabs/Sidebar).
 *
 * The kit convention for a docs/article TOC so apps stop re-implementing the
 * scroll-spy + active-link math. Clicking a link smooth-scrolls to the heading and
 * marks it active immediately (so the pill doesn't lag the scroll).
 */
import { Motion } from "motion-v"
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from "vue"
import { useLabels } from "../composables/useLpConfig"
import { useView, viewDocument, viewWindow } from "../composables/useView"
import { atScrollEnd, scrollMarginTop, scrollParent, scrollToElement } from "../composables/scroll"
import { usePillTransition } from "../composables/usePillTransition"
import { useUi, type UiOverrides } from "../composables/useUi"
import { labelCaseVars, type LabelCase } from "./labelCase"
import { LazyMenu, useMenuHost } from "../composables/menuHost"
import { extrasFor, joinMenus, type MenuExtras } from "./menuItems"

export interface TocLink {
  id: string
  text: string
  depth?: number
  children?: TocLink[]
}

/** Wording of the table of contents. */
export type TableOfContentsLabels = {
  title: string
}

const props = withDefaults(
  defineProps<{
    links: TocLink[]
    /** Heading shown above the list (defaults to the `title` label). */
    title?: string
    /**
     * The heading's case: `upper` in capitals with letter spacing, `none` as
     * written. Unset, the theme decides through `--lp-toc-heading-transform` /
     * `--lp-toc-heading-tracking` (capitals unless a theme changes them).
     */
    headingCase?: LabelCase
    /**
     * The least distance, px from the top, of the scroll-spy trigger line. The
     * line sits at a quarter of the view when that is lower: a heading a
     * couple of lines down already starts what is being read, and a fixed line
     * near the top kept the previous section lit under it.
     */
    offset?: number
    labels?: Partial<TableOfContentsLabels>
    /**
     * The bar glides under the hovered link and springs back on leave (the
     * default), as in LpTabs. False pins it to the section in view: calmer for
     * a rail beside the text, which the pointer crosses on its way to scroll.
     */
    hoverFollow?: boolean
    /**
     * Class overrides per part: root (the nav), title (the heading above the
     * list), list (the rail), item (one row), link, indicator (the bar beside
     * the lit link).
     */
    ui?: UiOverrides<TableOfContentsPart>
    /**
     * The right-click menu (also Shift+F10 / the menu key on a link), headed
     * by the section: Scroll to, Copy link to section. False leaves the
     * browser's own menu. Words: scope "menu".
     */
    menu?: boolean
    /**
     * A click writes the section into the address (`#id`), so the page can be
     * shared or reloaded at it. False leaves the address alone: for an app
     * whose router lives in the hash, or a rail inside a dialog.
     */
    hash?: boolean
    /** The app's own items, below the section's: a list, or a function of the section. */
    menuItems?: MenuExtras<TocLink>
  }>(),
  { offset: 96, hoverFollow: true, menu: true, hash: true },
)

/* Loaded on the first right-click; the section is the link carrying the click. */
const sectionMenu = useMenuHost(
  (event) => {
    const el = (event.target as Element).closest?.<HTMLAnchorElement>("a[data-lp-toc-link]")
    const link = el && rows.value.find((row) => row.link.id === el.dataset.lpTocLink)?.link
    return link && el ? { link, el } : null
  },
  (items, { link, el }) => {
    const l = items.labels.value
    return {
      title: link.text,
      items: joinMenus(
        [
          { label: l.scrollTo, icon: "lucide:arrow-down", onSelect: () => el.click() },
          { label: l.copySectionLink, icon: "lucide:hash", onSelect: () => items.copyText(el.href) },
        ],
        extrasFor(props.menuItems, link),
      ),
    }
  },
  { enabled: () => props.menu },
)

const text = useLabels<TableOfContentsLabels>("toc", { title: "On this page" }, () => props.labels)
const heading = computed(() => props.title ?? text.value.title)

const ui = useUi<TableOfContentsPart>(
  "tableOfContents",
  () => ({
    root: "text-sm",
    title:
      "mb-2.5 text-[11px] font-semibold text-muted [letter-spacing:var(--lp-toc-heading-tracking,0.08em)] [text-transform:var(--lp-toc-heading-transform,uppercase)]",
    list: "relative flex flex-col gap-0.5 border-l border-line",
    item: "flex flex-col",
    link: "relative -ml-px block py-1 leading-snug transition-colors duration-[var(--duration-fast)]",
    indicator: "absolute -left-px top-0 h-full w-0.5 rounded-full bg-brand",
  }),
  () => props.ui,
)

// Every level of the tree as one ordered list; depth drives the indent, so
// links nested deeper than two levels render instead of vanishing.
interface TocRow {
  link: TocLink
  depth: number
}
function flatten(links: TocLink[], depth = 0): TocRow[] {
  return links.flatMap((link) => [{ link, depth }, ...flatten(link.children ?? [], depth + 1)])
}
const rows = computed(() => flatten(props.links))

const activeId = ref<string>("")
// The id the pointer is hovering (null when not hovering). The indicator bar
// follows the hovered link, falling back to the scroll-spy active one — same
// feel as LpTabs/LpSidebar.
const hoveredId = ref<string | null>(null)
const pillId = `lp-toc-${useId()}`
const pillTransition = usePillTransition()

// Which link the bar sits under: hovered wins, else the active (in-view) one.
const litId = computed(() => hoveredId.value ?? activeId.value)

// Flatten to the ordered list of ids we observe (parents + children).
function flatIds(links: TocLink[]): string[] {
  return links.flatMap((l) => [l.id, ...(l.children ? flatIds(l.children) : [])])
}

let stopSpy: (() => void) | null = null

// While a click-driven smooth scroll is in flight, freeze scroll-spy so the bar
// doesn't skip through every heading the page passes on the way to the target.
let spySuppressed = false
let rafId: number | null = null
let safetyTimer: ReturnType<typeof setTimeout> | null = null

/*
 * The current section is read from positions on every scroll, not from which
 * headings cross a thin band: a band misses the moment no heading is in it,
 * and scrolling back to the top then left the second section lit. The active
 * heading is the last one whose top has passed the offset line; above the
 * first, the first; at the very end of the scroll, the last, which a short
 * final section could otherwise never reach. Works for the window and for a
 * scroll area the headings live in.
 */
// Headings sit in the document this list renders in, a frame's inside one.
const host = useView()

function setup() {
  stopSpy?.()
  stopSpy = null
  const ids = flatIds(props.links)
  if (!ids.length) return
  const page = viewDocument(host.value)
  const win = viewWindow(host.value)
  const first = page.getElementById(ids[0]!)
  const scroller = first ? scrollParent(first) : null
  let frame = 0

  const measure = () => {
    frame = 0
    if (spySuppressed) return
    const top = scroller ? scroller.getBoundingClientRect().top : 0
    const headings = ids.map((id) => page.getElementById(id)).filter((el): el is HTMLElement => !!el)
    if (!headings.length) return
    let current = headings[0]!.id
    const view = scroller ? scroller.clientHeight : win.innerHeight
    const line = Math.max(props.offset, view / 4)
    for (const el of headings) if (el.getBoundingClientRect().top - top <= line + 1) current = el.id
    const scrolled = scroller ? scroller.scrollTop : win.scrollY
    const end = atScrollEnd(headings[0])
    if (scrolled > 0 && end) current = headings[headings.length - 1]!.id
    activeId.value = current
  }
  const onScroll = () => {
    if (!frame) frame = requestAnimationFrame(measure)
  }
  const target: HTMLElement | Window = scroller ?? win
  target.addEventListener("scroll", onScroll, { passive: true })
  win.addEventListener("resize", onScroll)
  measure()
  stopSpy = () => {
    target.removeEventListener("scroll", onScroll)
    win.removeEventListener("resize", onScroll)
    if (frame) cancelAnimationFrame(frame)
  }
}

// Suppress scroll-spy until the smooth scroll settles. The unfreeze isn't on a
// fixed delay — we watch scrollY frame-by-frame (rAF) and stop the moment the
// position holds for a full frame. A long safety timeout is only a fallback so
// spy can never stay frozen forever if the scroll never starts or is cut short.
function unfreeze() {
  spySuppressed = false
  if (rafId != null) cancelAnimationFrame(rafId)
  if (safetyTimer != null) clearTimeout(safetyTimer)
  rafId = null
  safetyTimer = null
}

function suppressSpyUntilScrollEnds(target: HTMLElement) {
  spySuppressed = true
  if (rafId != null) cancelAnimationFrame(rafId)
  if (safetyTimer != null) clearTimeout(safetyTimer)
  const scroller = scrollParent(target)
  const win = viewWindow(host.value)
  const position = () => (scroller ? scroller.scrollTop : win.scrollY)
  let last = position()
  const tick = () => {
    const y = position()
    if (y === last) {
      unfreeze() // position held for a frame → scrolling has come to rest
      return
    }
    last = y
    rafId = requestAnimationFrame(tick)
  }
  // Start on the next frame so the first sample isn't the pre-scroll y.
  rafId = requestAnimationFrame(tick)
  // Fallback: never stay frozen longer than any scroll could plausibly take.
  safetyTimer = setTimeout(unfreeze, 1000)
}

function onClick(id: string, ev: MouseEvent) {
  const el = viewDocument(host.value).getElementById(id)
  if (!el) return
  ev.preventDefault()
  activeId.value = id // mark immediately so the bar jumps to the clicked item
  suppressSpyUntilScrollEnds(el)
  // Only the nearest scrolling box moves: scrollIntoView also shifted every
  // overflow-hidden ancestor, the shell itself among them.
  scrollToElement(el, { block: "start", behavior: "smooth", margin: scrollMarginTop(el) })
  // Keep the router's own state: replacing it with null broke scroll
  // restoration and back/forward bookkeeping in vue-router apps.
  if (props.hash) history.replaceState(history.state, "", `#${id}`)
}

onMounted(setup)
watch(() => props.links, setup, { deep: true })
onBeforeUnmount(() => {
  stopSpy?.()
  unfreeze()
})
</script>

<template>
  <nav :aria-label="heading" :class="ui.root" data-lp-table-of-contents data-part="root" @contextmenu="sectionMenu.onContextMenu">
    <p
      :class="ui.title"
      data-part="title"
      :style="labelCaseVars('lp-toc-heading', headingCase)"
    >
      {{ heading }}
    </p>
    <ul :class="ui.list" data-part="list" @mouseleave="hoveredId = null">
      <li v-for="{ link, depth } in rows" :key="link.id" :class="ui.item" data-part="item">
        <a
          :href="`#${link.id}`"
          data-part="link"
          :data-lp-toc-link="link.id"
          :class="[
            ui.link,
            depth > 0 ? 'text-[13px]' : '',
            litId === link.id ? 'text-brand' : 'text-muted hover:text-ink',
          ]"
          :style="{ paddingLeft: `${0.875 + depth * 0.875}rem` }"
          :aria-current="activeId === link.id ? 'location' : undefined"
          @click="onClick(link.id, $event)"
          @mouseenter="hoverFollow && (hoveredId = link.id)"
        >
          <Motion
            v-if="litId === link.id"
            :layout-id="pillId"
            :transition="pillTransition"
            :class="ui.indicator"
            data-part="indicator"
          />
          {{ link.text }}
        </a>
      </li>
    </ul>
    <LazyMenu v-if="sectionMenu.wanted.value" v-bind="sectionMenu.props" />
  </nav>
</template>

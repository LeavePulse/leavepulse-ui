<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** The timeline's parts, for its `ui` prop, `lpConfig({ ui: { timeline } })` and `[data-part]` CSS. */
export type TimelinePart = "root" | "item" | "line" | "marker" | "dot" | "content" | "header" | "title" | "time" | "description" | "pending"

/** One event on an LpTimeline. */
export interface TimelineItem {
  id: string | number
  title: string
  description?: string
  /** When: a Date, ISO string or epoch ms reads as relative time ("3 min ago"); any other string is shown as written. */
  time?: Date | string | number
  icon?: string
  /** The dot's tone: success, warning, danger, brand, neutral (or the kit's aliases). */
  tone?: string
}
</script>

<script setup lang="ts">
/*
 * What happened, in order: a server's restarts and deploys, an audit log, a
 * backup history, the launcher's patch notes.
 *
 *   <LpTimeline :items="events" />
 *   <LpTimeline :items="events"><template #item="{ item }">…the body…</template></LpTimeline>
 *
 * - A line down the side with a dot (or an icon) per event in its tone, the
 *   time beside the title, an optional description, and `#item` for a body
 *   of the app's own (a diff, a link, a button).
 * - An ordered list to a screen reader; times are <time> elements.
 * - `pending` adds a last event still in progress, its dot pulsing.
 * - Events rise in one after another on first show, and a new one arriving
 *   later rises in on its own. `itemMenu(item)` gives an event a right-click
 *   menu (open the deploy, copy its id…).
 */
import { forwardContextMenu } from "../composables/menuRoot"
import { onMounted, ref } from "vue"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import LpIcon from "./LpIcon.vue"
import LpRelativeTime from "./LpRelativeTime.vue"
import { toneLook } from "./tone"

const props = defineProps<{
  items: TimelineItem[]
  /** A trailing event still underway ("Deploying…"). */
  pending?: string
  /** An event's right-click menu. */
  itemMenu?: (item: TimelineItem) => ContextMenuItemDef[]
  /**
   * Classes per part: root (the list), item (an event), line (the rule to the
   * next one), marker (the dot's or icon's box), dot (the plain dot), content
   * (the text column), header (title and time), title, time, description,
   * pending (the trailing event underway).
   */
  ui?: UiOverrides<TimelinePart>
}>()

/* The cascade is for the first show: kept, it delayed every later move and arrival. */
const firstShow = ref(true)
onMounted(() => setTimeout(() => (firstShow.value = false), 900))

const isMoment = (t: TimelineItem["time"]) =>
  t instanceof Date || typeof t === "number" || (typeof t === "string" && /^\d{4}-\d{2}-\d{2}/.test(t))

const ui = useUi<TimelinePart>(
  "timeline",
  () => ({
    root: "relative m-0 flex list-none flex-col p-0",
    item: "relative rounded-control pb-5 outline-none last:pb-0 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface",
    line: "absolute bottom-0 start-[11px] top-[22px] w-px bg-line",
    marker: "relative z-[1] -mt-0.5 grid size-6 shrink-0 place-items-center rounded-full",
    dot: "size-2.5 rounded-full ring-4 ring-surface",
    content: "flex min-w-0 flex-1 flex-col gap-0.5",
    header: "flex flex-wrap items-baseline justify-between gap-x-3",
    title: "m-0 text-sm font-medium text-ink",
    time: "shrink-0 text-xs text-muted",
    description: "m-0 text-sm text-muted",
    pending: "relative flex gap-3",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <TransitionGroup
    tag="ol"
    appear
    v-bind="rest"
    :class="rootClass"
    enter-active-class="transition-[opacity,translate] duration-[var(--duration-slow)] ease-[var(--ease-emphasized)] motion-reduce:transition-none"
    enter-from-class="opacity-0 translate-y-2"
    move-class="transition-transform duration-[var(--duration-medium)] ease-[var(--ease-emphasized)]"
    data-lp-timeline
    data-part="root"
  >
    <!-- The item is the group's child itself; the menu sits inside it (a wrapper is not one element to animate). -->
    <!-- With an item menu each event is a stop, so Shift+F10 / the menu key reach it. -->
    <li
      v-for="(item, i) in items"
      :key="item.id"
      :tabindex="itemMenu ? 0 : undefined"
      @contextmenu="forwardContextMenu"
      :class="ui.item"
      :style="{ transitionDelay: firstShow ? `${Math.min(i, 8) * 45}ms` : undefined }" data-part="item">
      <LpContextMenu :items="itemMenu ? itemMenu(item) : []" :title="item.title">
      <div class="flex gap-3">
        <!-- The line runs from this marker to the next. -->
        <span v-if="i < items.length - 1 || pending" :class="ui.line" aria-hidden="true" data-part="line" />
        <!-- Its middle on the title's line: a 24px marker against a 20px line. -->
        <span
          :class="[ui.marker, item.icon ? [toneLook(item.tone).softBg, toneLook(item.tone).text] : '']"
          aria-hidden="true"
          data-part="marker"
        >
          <LpIcon v-if="item.icon" :name="item.icon" :size="13" />
          <span v-else :class="[ui.dot, toneLook(item.tone).bg]" data-part="dot" />
        </span>
        <div :class="ui.content" data-part="content">
          <div :class="ui.header" data-part="header">
            <p :class="ui.title" data-part="title">{{ item.title }}</p>
            <template v-if="item.time !== undefined">
              <LpRelativeTime v-if="isMoment(item.time)" :date="item.time" :class="ui.time" data-part="time" />
              <span v-else :class="ui.time" data-part="time">{{ item.time }}</span>
            </template>
          </div>
          <p v-if="item.description" :class="ui.description" data-part="description">{{ item.description }}</p>
          <slot name="item" :item="item" :index="i" />
        </div>
      </div>
      </LpContextMenu>
    </li>
    <li v-if="pending" key="lp-timeline-pending" :class="ui.pending" data-part="pending">
      <span class="relative z-[1] -mt-0.5 grid size-6 shrink-0 place-items-center" aria-hidden="true">
        <span class="absolute size-2.5 animate-ping rounded-full bg-brand/60 motion-reduce:animate-none" data-lp-progress />
        <span class="size-2.5 rounded-full bg-brand" />
      </span>
      <p class="m-0 text-sm text-muted">{{ pending }}</p>
    </li>
  </TransitionGroup>
</template>

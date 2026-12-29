<script lang="ts">
// The consumer's class merges with the root's own.
export default { inheritAttrs: false }

/** The page's parts, for its `ui` prop, `lpConfig({ ui: { page } })` and `[data-part]` CSS. */
export type PagePart = "root" | "header" | "heading" | "title" | "description" | "actions" | "tabs" | "toolbar" | "columns" | "aside" | "body"

/** Wording of the page's own controls. */
export interface PageLabels extends Record<string, string> {
  /** The "…" button that holds the page's secondary actions. */
  more: string
}

export const PAGE_LABELS: PageLabels = { more: "More actions" }

/** The column widths a page is laid out in. */
export type PageWidth = "read" | "list" | "grid" | "full"

/** Max width of each preset, in px; `full` has none. */
export const PAGE_WIDTH_PX: Record<Exclude<PageWidth, "full">, number> = { read: 760, list: 1040, grid: 1240 }
</script>

<script setup lang="ts">
/*
 * The frame of one page: a header (title, a line under it, one primary action
 * on the right with the rest in a "…" menu), one strip of tabs, one toolbar,
 * then the content, in a column of a fixed width centred in the space the app
 * gives it.
 *
 *   <LpPage title="Keycards" width="list" :menu="[{ label: 'Export CSV', onSelect }]">
 *     <template #actions><LpButton variant="solid" icon="lucide:plus">Request a key</LpButton></template>
 *     <template #tabs><LpTabs v-model="tab" :items="tabs" overflow="more" /></template>
 *     <template #toolbar><LpFilterBar v-model:search="q" :filters="filters" /></template>
 *     …the page
 *   </LpPage>
 *
 * Why a component and not a class: every app that grew past ten screens drew
 * its pages four ways, a title at 14, 16 or 18 px, the primary action in the
 * header on one page and in the content on the next, columns of 1024 and 1152
 * with different left edges, filters above or below the tabs. The frame holds
 * the rhythm so a page only brings its content.
 *
 * Widths (`width`): `read` 760 for forms, settings and documents; `list` 1040
 * for lists of people and objects, journals; `grid` 1240 for dashboards and
 * a profile with its `#aside`; `full` for editors and canvases. Inside
 * LpAppShell give the shell's page part no width of its own
 * (`:ui="{ page: 'max-w-none' }"`), or its default 1152 caps the grid.
 *
 * Rhythm: header to tabs 24px, tabs to toolbar 16, toolbar to content 16,
 * blocks of content 32 apart (the body is a column with that gap; `ui.body`
 * changes it).
 *
 * A page whose content fills the window (a console tab, a map) reads
 * `--lp-body-height`, set on the page: the height left under its header, tabs
 * and toolbar, from LpAppShell's `--lp-content-height` (the dynamic viewport
 * outside a shell). `<LpLogViewer height="fill" class="h-(--lp-body-height)" />`
 */
import { computed, ref } from "vue"
import { useResizeObserver } from "../composables/useResizeObserver"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpButton from "./LpButton.vue"
import LpDropdownMenu from "./LpDropdownMenu.vue"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import LpIcon from "./LpIcon.vue"

const props = withDefaults(
  defineProps<{
    title?: string
    /** One line under the title: what this page is for. Leave it out once people know. */
    description?: string
    /** Iconify name before the title. */
    icon?: string
    /** The column: `read` 760, `list` 1040, `grid` 1240, `full` the whole width. */
    width?: PageWidth
    /** Title size: `lg` 32px (a page of its own), `md` 20px (under an app header that already names it). */
    size?: "lg" | "md"
    /** The heading element of the title. */
    as?: "h1" | "h2"
    /**
     * Secondary actions, in a "…" menu beside the primary one: export, the
     * journal, settings. The header keeps one filled button; everything else
     * is a menu away (and in the command palette, from the same items).
     */
    menu?: ContextMenuItemDef[]
    labels?: Partial<PageLabels>
    /**
     * Classes for the parts: root (the centred column), header, heading (the
     * title block), title, description, actions, tabs, toolbar, columns (the
     * aside and body row), aside, body.
     */
    ui?: UiOverrides<PagePart>
  }>(),
  { width: "list", size: "lg", as: "h1" },
)

defineSlots<{
  /** Title markup, when a string is not enough (a name with an avatar). */
  title?: () => unknown
  /** Beside the title: a status, a count. */
  meta?: () => unknown
  description?: () => unknown
  /** The one primary action, top right. */
  actions?: () => unknown
  /** One strip of tabs (LpTabs, `overflow="more"`). */
  tabs?: () => unknown
  /** Search and filters for what follows (LpFilterBar). */
  toolbar?: () => unknown
  /** A fixed column at the left: a person's passport beside their profile. */
  aside?: () => unknown
  default?: () => unknown
}>()

const text = useLabels<PageLabels>("page", PAGE_LABELS, () => props.labels)

const WIDTH: Record<PageWidth, string> = {
  read: "max-w-[760px]",
  list: "max-w-[1040px]",
  grid: "max-w-[1240px]",
  full: "max-w-none",
}

const hasHeader = computed(() => !!props.title || !!props.description)

const ui = useUi<PagePart>(
  "page",
  () => ({
    root: `mx-auto flex w-full min-w-0 flex-col ${WIDTH[props.width]}`,
    header: "mb-6 flex flex-wrap items-start justify-between gap-x-6 gap-y-3",
    // The least width sends the actions under the heading on a phone, before they squeeze it to a word a line.
    heading: "min-w-[min(100%,12rem)] flex-1 [overflow-wrap:anywhere]",
    title: props.size === "lg" ? "text-page font-bold tracking-tight text-ink" : "text-xl font-semibold tracking-tight text-ink",
    description: props.size === "lg" ? "mt-1.5 text-sm text-muted" : "mt-1 text-sm text-muted",
    actions: "flex max-w-full shrink-0 flex-wrap items-center gap-2",
    tabs: "mb-4 min-w-0",
    toolbar: "mb-4 min-w-0",
    columns: "flex min-w-0 flex-col gap-8 lg:flex-row lg:items-start",
    aside: "w-full shrink-0 lg:sticky lg:top-[calc(var(--lp-shell-top,0px)+1.5rem)] lg:w-80",
    body: "flex min-w-0 flex-1 flex-col gap-8",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)

/* How far the body starts below the page's top: what the header, tabs and toolbar take. */
const rootEl = ref<HTMLElement | null>(null)
const bodyEl = ref<HTMLElement | null>(null)
const bodyOffset = ref(0)
useResizeObserver(rootEl, (_, el) => {
  const body = bodyEl.value
  if (body) bodyOffset.value = Math.max(0, Math.round(body.getBoundingClientRect().top - el.getBoundingClientRect().top))
}, { immediate: true })
const bodyVars = computed(() => ({ "--lp-body-height": `calc(var(--lp-content-height, 100dvh) - ${bodyOffset.value}px)` }))
</script>

<template>
  <div ref="rootEl" v-bind="rest" :class="rootClass" :style="bodyVars" :data-width="width" data-lp-page data-part="root">
    <header v-if="hasHeader || $slots.title || $slots.actions || menu?.length" :class="ui.header" data-part="header">
      <div :class="ui.heading" data-part="heading">
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
          <LpIcon v-if="icon" :name="icon" :size="size === 'lg' ? 26 : 20" class="shrink-0 text-muted" />
          <component :is="as" :class="ui.title" data-part="title">
            <slot name="title">{{ title }}</slot>
          </component>
          <slot name="meta" />
        </div>
        <p v-if="description || $slots.description" :class="ui.description" data-part="description">
          <slot name="description">{{ description }}</slot>
        </p>
      </div>
      <div v-if="$slots.actions || menu?.length" :class="ui.actions" data-part="actions">
        <LpDropdownMenu v-if="menu?.length" :items="menu" :title="title" align="end">
          <template #trigger>
            <LpButton variant="ghost" square icon="lucide:ellipsis" :aria-label="text.more" :title="text.more" />
          </template>
        </LpDropdownMenu>
        <slot name="actions" />
      </div>
    </header>
    <div v-if="$slots.tabs" :class="ui.tabs" data-part="tabs">
      <slot name="tabs" />
    </div>
    <div v-if="$slots.toolbar" :class="ui.toolbar" data-part="toolbar">
      <slot name="toolbar" />
    </div>
    <div :class="ui.columns" data-part="columns">
      <aside v-if="$slots.aside" :class="ui.aside" data-part="aside">
        <slot name="aside" />
      </aside>
      <div ref="bodyEl" :class="ui.body" data-part="body">
        <slot />
      </div>
    </div>
  </div>
</template>

<script lang="ts">
/** The item's parts, for its `ui` prop, `lpConfig({ ui: { catalogItem } })` and `[data-part]` CSS. */
export type CatalogItemPart = "root" | "image" | "title" | "summary" | "meta" | "tags" | "actions"

/** One figure under the summary: downloads, stars, players… A number is shown compact ("3.6M"). */
export interface CatalogItemStat {
  icon: string
  value: number | string
  /** What it counts, for the tooltip and screen readers: "{count} downloads". */
  label: string
}

export interface CatalogItemLabels extends Record<string, string> {
  add: string
  added: string
  remove: string
  open: string
  openPage: string
  copyName: string
  by: string
  updated: string
}
</script>

<script setup lang="ts">
/**
 * One entry of a catalogue a user picks from: an app store, a plugin or theme
 * marketplace, a template gallery, a list of mods or game servers. Its
 * picture (or two letters of its title), the title and who made it, a summary
 * clamped to two lines, a few figures and when it was updated, tags; and a
 * toggle that picks it ("Add") or puts it back ("Added").
 *
 *   <LpCatalogItem title="Sodium" byline="jellysquid3" :image="icon"
 *     :stats="[{ icon: 'lucide:download', value: 9_200_000, label: '{count} downloads' }]"
 *     :tags="['optimization', 'fabric']" :selected="picked" @toggle="pick" @open="show" />
 *
 * `unavailable` (a reason) keeps the entry findable and readable but turns
 * its Add off; the reason shows on hover and on focus, the button staying a
 * Tab stop so the keyboard reaches it too. `#badges` puts the app's own
 * badges before the tags; `#actions` replaces the toggle.
 *
 * Keyboard: the entry is a Tab stop; Enter opens it, Space toggles it.
 * Right-click, Shift+F10 or the menu key: Add / Remove, Open, Open page (with
 * `href`), Copy name, then `menuItems`. `row` for a list, `card` for a grid;
 * LpResultList lays many of them out with arrow keys between them.
 */
import { computed, getCurrentInstance } from "vue"
import { LazyMenu, useMenuHost } from "../composables/menuHost"
import { useLabels } from "../composables/useLpConfig"
import { useLocale } from "../composables/useLocale"
import { useUi, type UiOverrides } from "../composables/useUi"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import LpAvatar from "./LpAvatar.vue"
import LpBadge from "./LpBadge.vue"
import LpButton from "./LpButton.vue"
import LpIcon from "./LpIcon.vue"
import LpRelativeTime from "./LpRelativeTime.vue"
import LpTooltip from "./LpTooltip.vue"
import { compactNumber } from "./format"
import { fillLabel, joinMenus } from "./menuText"

const props = withDefaults(
  defineProps<{
    title: string
    /** Who made it; shown as "by {author}". */
    byline?: string
    summary?: string
    /** Its picture; without one, two letters of the title. */
    image?: string
    stats?: CatalogItemStat[]
    /** When it was last updated, shown relative ("2mo ago"). */
    updatedAt?: string | number | Date
    tags?: string[]
    /** How many tags to show before "+n". Default 3. */
    maxTags?: number
    /** Show a tag as written by the source ("kitchen-sink") through this. */
    tagLabel?: (value: string) => string
    /**
     * Lines the title may take before its ellipsis: 1 (default) or 2, as on
     * LpObjectRow. On two the byline moves under the title when they do not
     * fit side by side.
     */
    lines?: 1 | 2
    /** `row` (a line in a list) or `card` (a tile in a grid). */
    variant?: "row" | "card"
    /** Draw the Add / Added toggle (default true). Off, `#actions` is all there is. */
    selectable?: boolean
    /** It is picked: the toggle reads "Added" and is pressed. */
    selected?: boolean
    /** A change for it is under way: the toggle spins and waits. */
    busy?: boolean
    /** Why it cannot be picked; its Add is off and says this. */
    unavailable?: string
    /** Its own page; the menu offers Open page. */
    href?: string
    /** The right-click menu (default true). */
    menu?: boolean
    /** The app's own entries, after the built-in ones. */
    menuItems?: ContextMenuItemDef[]
    labels?: Partial<CatalogItemLabels>
    /** Classes for the parts: root, image, title, summary, meta, tags, actions. */
    ui?: UiOverrides<CatalogItemPart>
  }>(),
  { variant: "row", lines: 1, selectable: true, selected: false, busy: false, maxTags: 3, menu: true },
)

const emit = defineEmits<{
  /** Opened: a click on it, Enter, or Open in its menu. */
  (e: "open"): void
  /** Pick it (`next` true) or put it back. */
  (e: "toggle", next: boolean): void
  /** Open page was picked. Unbound, `href` opens in a new tab. */
  (e: "openPage", url: string): void
}>()

defineSlots<{
  /** The app's badges, before the tags. */
  badges?(): unknown
  /** Replaces the toggle. A click in it does not open the item. */
  actions?(props: { selected: boolean; unavailable: boolean }): unknown
}>()

const l = useLabels<CatalogItemLabels>(
  "catalogItem",
  {
    add: "Add",
    added: "Added",
    remove: "Remove",
    open: "Open",
    openPage: "Open page",
    copyName: "Copy name",
    by: "by {author}",
    updated: "Updated",
  },
  () => props.labels,
)
const locale = useLocale()

/* Which optional events the app handles: a declared emit's listener stays on the vnode props, not in $attrs. */
const instance = getCurrentInstance()
const handles = (name: string) => Boolean(instance?.vnode.props?.[name])

const tags = computed(() => props.tags ?? [])
const shownTags = computed(() => tags.value.slice(0, props.maxTags))
const moreTags = computed(() => tags.value.length - shownTags.value.length)
const tagText = (value: string) => props.tagLabel?.(value) ?? value
const statText = (s: CatalogItemStat) => (typeof s.value === "number" ? compactNumber(Math.max(0, s.value), { locale: locale.value, plainDecimals: 0 }) : s.value)
const statTitle = (s: CatalogItemStat) => fillLabel(s.label, { count: typeof s.value === "number" ? s.value.toLocaleString(locale.value) : s.value })

function open() {
  emit("open")
}

function toggle() {
  if (props.busy) return
  // An unavailable entry can still be put back if it got picked some other way.
  if (props.unavailable && !props.selected) return
  emit("toggle", !props.selected)
}

function openPage() {
  const url = props.href
  if (!url) return
  if (handles("onOpenPage")) emit("openPage", url)
  else window.open(url, "_blank", "noopener,noreferrer")
}

function onKeydown(event: KeyboardEvent) {
  // Only on the entry itself: a key on one of its buttons is that button's.
  if (event.target !== event.currentTarget) return
  if (event.key === "Enter") {
    event.preventDefault()
    open()
  } else if (event.key === " ") {
    event.preventDefault()
    if (props.selectable) toggle()
  }
}

const menu = useMenuHost(
  () => true,
  (b) => {
    const own: ContextMenuItemDef[] = []
    if (props.selectable) {
      own.push(
        props.selected
          ? { label: l.value.remove, icon: "lucide:minus", disabled: props.busy, onSelect: toggle }
          : { label: l.value.add, icon: "lucide:plus", disabled: props.busy || !!props.unavailable, disabledReason: props.unavailable, onSelect: toggle },
      )
    }
    own.push({ label: l.value.open, icon: "lucide:arrow-right", onSelect: open })
    if (props.href) own.push({ label: l.value.openPage, icon: "lucide:external-link", onSelect: openPage })
    own.push(b.copyItem(props.title, l.value.copyName))
    return {
      title: props.title,
      subtitle: props.byline,
      image: props.image,
      icon: props.image ? undefined : "lucide:package",
      items: joinMenus(own, props.menuItems),
    }
  },
  { enabled: () => props.menu },
)

const ui = useUi<CatalogItemPart>(
  "catalogItem",
  () => ({
    root: [
      "group/item relative flex min-w-0 cursor-pointer gap-3 rounded-control border border-transparent p-2.5 text-left outline-none",
      "transition-[background-color,border-color,box-shadow] duration-fast ease-(--ease-emphasized) motion-reduce:transition-none",
      "hover:bg-surface-soft focus-visible:ring-2 focus-visible:ring-ring",
      props.variant === "card" ? "h-full flex-col border-line bg-surface-raised p-3" : "flex-wrap items-start",
      props.selected ? "border-brand/40 bg-brand-soft/40 hover:bg-brand-soft/60" : "",
    ].join(" "),
    image: props.variant === "card" ? "size-12" : "size-11",
    /*
     * The title keeps its whole width and the byline gives way first: both used
     * to shrink together, so at 390px "ViaVersion" read "ViaVersi…" beside a
     * still-visible "by …". Capped at the line, the title ellipsizes only when
     * it alone is wider than that.
     */
    title: `min-w-0 max-w-full shrink-0 text-sm font-semibold text-ink ${props.lines === 2 ? "line-clamp-2 break-words" : "truncate"}`,
    summary: "mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted-strong",
    meta: "mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted",
    tags: "flex flex-wrap items-center gap-1",
    actions: props.variant === "card" ? "mt-auto flex items-center gap-1.5 pt-1" : "ml-auto flex shrink-0 items-center gap-1.5 self-center",
  }),
  () => props.ui,
)
</script>

<template>
  <article
    :class="ui.root"
    tabindex="0"
    :aria-label="title"
    data-lp-catalog-item
    :data-selected="selected ? '' : undefined"
    :data-unavailable="unavailable ? '' : undefined"
    :data-variant="variant"
    data-lp-menu-host
    @click="open"
    @keydown="onKeydown"
    @contextmenu="menu.onContextMenu"
  >
    <LpAvatar :class="ui.image" shape="soft" :src="image" :alt="title" data-part="image" />

    <!-- Room for a line of words: in a narrower row the button goes under the text instead of squeezing it. -->
    <div :class="['flex-1', variant === 'row' ? 'min-w-[min(100%,10rem)]' : 'min-w-0']">
      <div :class="['flex min-w-0 items-baseline gap-x-1.5', lines === 2 ? 'flex-wrap' : '']">
        <h3 :class="ui.title" data-part="title">{{ title }}</h3>
        <span v-if="byline" :class="['min-w-0 truncate text-xs text-muted', lines === 2 ? 'shrink' : 'flex-1 basis-0']">{{ fillLabel(l.by, { author: byline }) }}</span>
      </div>
      <p v-if="summary" :class="ui.summary" data-part="summary">{{ summary }}</p>
      <div :class="ui.meta" data-part="meta">
        <span v-for="(s, i) in stats" :key="i" class="inline-flex items-center gap-1" :title="statTitle(s)">
          <LpIcon :name="s.icon" :size="12" />{{ statText(s) }}
          <span class="sr-only">{{ fillLabel(s.label, { count: "" }).trim() }}</span>
        </span>
        <span v-if="updatedAt !== undefined" class="inline-flex items-center gap-1">
          <LpIcon name="lucide:history" :size="12" /><span class="sr-only">{{ l.updated }}</span>
          <LpRelativeTime :date="updatedAt" format="narrow" :menu="false" />
        </span>
        <span v-if="$slots.badges || tags.length" :class="ui.tags" data-part="tags">
          <slot name="badges" />
          <LpBadge v-for="tag in shownTags" :key="tag" size="sm" tone="neutral" :menu="false">{{ tagText(tag) }}</LpBadge>
          <LpBadge v-if="moreTags > 0" size="sm" tone="neutral" :menu="false" :title="tags.slice(maxTags).map(tagText).join(', ')">+{{ moreTags }}</LpBadge>
        </span>
      </div>
    </div>

    <div :class="ui.actions" data-part="actions" @click.stop @keydown.stop>
      <slot name="actions" :selected="selected" :unavailable="!!unavailable">
        <template v-if="selectable">
          <!-- Unavailable: aria-disabled rather than disabled, so the button stays a
               Tab stop and its tooltip (the reason) shows on focus as well. -->
          <LpTooltip v-if="unavailable && !selected" :content="unavailable">
            <LpButton size="sm" variant="soft" icon="lucide:circle-slash" aria-disabled="true" data-lp-catalog-toggle>{{ l.add }}</LpButton>
          </LpTooltip>
          <LpButton
            v-else
            size="sm"
            :variant="selected ? 'soft' : 'action'"
            :icon="selected ? 'lucide:check' : 'lucide:plus'"
            :loading="busy"
            :aria-pressed="selected ? 'true' : 'false'"
            data-lp-catalog-toggle
            @click="toggle"
          >
            {{ selected ? l.added : l.add }}
          </LpButton>
        </template>
      </slot>
    </div>
    <LazyMenu v-if="menu.wanted.value" v-bind="menu.props" />
  </article>
</template>

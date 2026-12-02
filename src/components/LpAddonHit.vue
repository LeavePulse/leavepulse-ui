<script lang="ts">
/** The hit's parts, for its `ui` prop, `lpConfig({ ui: { addonHit } })` and `[data-part]` CSS. */
export type AddonHitPart = "root" | "icon" | "title" | "summary" | "meta" | "categories" | "actions"
</script>

<script setup lang="ts">
/*
 * One add-on in a catalogue's results: its logo (or two letters of its name),
 * title and author, a summary clamped to two lines, downloads and when it was
 * last updated, the side it runs on and a few categories; and the toggle that
 * puts it in the install plan or takes it out ("Add" / "In plan").
 *
 *   <LpAddonHit :hit="hit" :in-plan="planned.has(key)" @toggle="toggle" @open="openProfile" />
 *
 * A project whose author blocks third-party downloads (`distribution:
 * "blocked"`) is still shown, so it can be found and read about, but its Add
 * is off and says why: a tooltip on hover and on focus, the button staying a
 * Tab stop so the keyboard reaches the reason too.
 *
 * Keyboard: the hit is a Tab stop; Enter opens it, Space toggles it in the
 * plan. Right-click, Shift+F10 or the menu key: Add / Remove, Details, Open
 * source page, Copy name, then the app's `menuItems`. Nothing is fetched here:
 * the app owns the hit and the plan.
 */
import { computed, getCurrentInstance } from "vue"
import { LazyMenu, useMenuHost } from "../composables/menuHost"
import { useLabels } from "../composables/useLpConfig"
import { useLocale } from "../composables/useLocale"
import { useUi, type UiOverrides } from "../composables/useUi"
import {
  ADDON_LABELS,
  addonBlocked,
  addonInitials,
  addonSide,
  formatAddonCount,
  type AddonHit,
  type AddonLabels,
  type AddonRef,
} from "./addons"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import LpAvatar from "./LpAvatar.vue"
import LpBadge from "./LpBadge.vue"
import LpButton from "./LpButton.vue"
import LpIcon from "./LpIcon.vue"
import LpRelativeTime from "./LpRelativeTime.vue"
import LpTooltip from "./LpTooltip.vue"
import { fillLabel, joinMenus } from "./menuText"

const props = withDefaults(
  defineProps<{
    hit: AddonHit
    /** `row` (a line in a list) or `card` (a tile in a grid). */
    variant?: "row" | "card"
    /** The hit is in the install plan: the toggle reads "In plan" and is pressed. */
    inPlan?: boolean
    /** A change of the plan for this hit is under way: the toggle spins and waits. */
    busy?: boolean
    /** Draw the plan toggle (default true). Off, the `#actions` slot is all there is. */
    toggleable?: boolean
    /** How many categories to show before "+n". Default 3. */
    maxCategories?: number
    /** Show the categories as written by the catalogue ("kitchen-sink") through this. */
    categoryLabel?: (value: string) => string
    /** The right-click menu (default true). */
    menu?: boolean
    /** The app's own entries, after the built-in ones. */
    menuItems?: ContextMenuItemDef[]
    labels?: Partial<AddonLabels>
    /** Classes for the parts: root, icon, title, summary, meta, categories, actions. */
    ui?: UiOverrides<AddonHitPart>
  }>(),
  { variant: "row", inPlan: false, busy: false, toggleable: true, maxCategories: 3, menu: true },
)

const emit = defineEmits<{
  /** The hit was opened (a click on it, Enter, Details): show its profile. */
  (e: "open", ref: AddonRef): void
  /** Put it in the plan (`next` true) or take it out. */
  (e: "toggle", ref: AddonRef, next: boolean): void
  /** Open source page was picked. Unbound, the page opens in a new tab. */
  (e: "openSource", url: string, ref: AddonRef): void
}>()

defineSlots<{
  /** Replaces the plan toggle: the app's own buttons for this hit. A click in it does not open the hit. */
  actions?(props: { hit: AddonHit; inPlan: boolean; blocked: boolean }): unknown
}>()

const l = useLabels("addons", ADDON_LABELS as AddonLabels, () => props.labels)
const locale = useLocale()

/* Which optional events the app handles: a declared emit's listener stays on the vnode props, not in $attrs. */
const instance = getCurrentInstance()
const handles = (name: string) => Boolean(instance?.vnode.props?.[name])

const blocked = computed(() => addonBlocked(props.hit))
const side = computed(() => addonSide(props.hit))
const sideText = computed(() =>
  side.value === "both" ? l.value.sideBoth : side.value === "client" ? l.value.sideClient : side.value === "server" ? l.value.sideServer : "",
)
const categories = computed(() => props.hit.categories ?? [])
const shownCategories = computed(() => categories.value.slice(0, props.maxCategories))
const moreCategories = computed(() => categories.value.length - shownCategories.value.length)
const label = (value: string) => props.categoryLabel?.(value) ?? value

const toggleText = computed(() => (props.inPlan ? l.value.inPlan : l.value.add))

function open() {
  emit("open", props.hit.ref)
}

function toggle() {
  if (props.busy) return
  // A blocked hit can still be taken out of a plan it got into some other way.
  if (blocked.value && !props.inPlan) return
  emit("toggle", props.hit.ref, !props.inPlan)
}

function openSource() {
  const url = props.hit.sourceUrl
  if (!url) return
  if (handles("onOpenSource")) emit("openSource", url, props.hit.ref)
  else window.open(url, "_blank", "noopener,noreferrer")
}

function onKeydown(event: KeyboardEvent) {
  // Only on the hit itself: a key on one of its buttons is that button's.
  if (event.target !== event.currentTarget) return
  if (event.key === "Enter") {
    event.preventDefault()
    open()
  } else if (event.key === " ") {
    event.preventDefault()
    if (props.toggleable) toggle()
  }
}

const menu = useMenuHost(
  () => true,
  (b) => {
    const own: ContextMenuItemDef[] = []
    if (props.toggleable) {
      own.push(
        props.inPlan
          ? { label: l.value.remove, icon: "lucide:minus", disabled: props.busy, onSelect: toggle }
          : {
              label: l.value.add,
              icon: "lucide:plus",
              disabled: props.busy || blocked.value,
              disabledReason: blocked.value ? l.value.blocked : undefined,
              onSelect: toggle,
            },
      )
    }
    own.push({ label: l.value.openDetails, icon: "lucide:arrow-right", onSelect: open })
    if (props.hit.sourceUrl) own.push({ label: l.value.openSource, icon: "lucide:external-link", onSelect: openSource })
    own.push(b.copyItem(props.hit.title, l.value.copyName))
    return {
      title: props.hit.title,
      subtitle: props.hit.author,
      image: props.hit.icon,
      icon: props.hit.icon ? undefined : "lucide:package",
      items: joinMenus(own, props.menuItems),
    }
  },
  { enabled: () => props.menu },
)

const ui = useUi<AddonHitPart>(
  "addonHit",
  () => ({
    root: [
      "group/hit relative flex min-w-0 cursor-pointer gap-3 rounded-control border border-transparent p-2.5 text-left outline-none",
      "transition-[background-color,border-color,box-shadow] duration-fast ease-(--ease-emphasized) motion-reduce:transition-none",
      "hover:bg-surface-soft focus-visible:ring-2 focus-visible:ring-ring",
      props.variant === "card" ? "flex-col border-line bg-surface-raised p-3" : "items-start",
      props.inPlan ? "border-brand/40 bg-brand-soft/40 hover:bg-brand-soft/60" : "",
    ].join(" "),
    icon: props.variant === "card" ? "size-12" : "size-11",
    title: "truncate text-sm font-semibold text-ink",
    summary: "mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted-strong",
    meta: "mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted",
    categories: "flex flex-wrap items-center gap-1",
    actions: props.variant === "card" ? "flex items-center gap-1.5 pt-1" : "flex shrink-0 items-center gap-1.5 self-center",
  }),
  () => props.ui,
)
</script>

<template>
  <article
    :class="ui.root"
    tabindex="0"
    :aria-label="hit.title"
    data-lp-addon-hit
    :data-key="`${hit.ref.provider}:${hit.ref.id}`"
    :data-in-plan="inPlan ? '' : undefined"
    :data-blocked="blocked ? '' : undefined"
    :data-variant="variant"
    data-lp-menu-host
    @click="open"
    @keydown="onKeydown"
    @contextmenu="menu.onContextMenu"
  >
    <LpAvatar
      :class="ui.icon"
      shape="soft"
      :src="hit.icon"
      :alt="hit.title"
      :fallback="addonInitials(hit.title)"
      data-part="icon"
    />

    <div class="min-w-0 flex-1">
      <div class="flex min-w-0 items-baseline gap-1.5">
        <h3 :class="ui.title" data-part="title">{{ hit.title }}</h3>
        <span v-if="hit.author" class="min-w-0 shrink truncate text-xs text-muted">{{ fillLabel(l.by, { author: hit.author }) }}</span>
      </div>
      <p v-if="hit.summary" :class="ui.summary" data-part="summary">{{ hit.summary }}</p>
      <div :class="ui.meta" data-part="meta">
        <span v-if="hit.downloads !== undefined" class="inline-flex items-center gap-1" :title="fillLabel(l.downloads, { count: hit.downloads })">
          <LpIcon name="lucide:download" :size="12" />{{ formatAddonCount(hit.downloads, locale) }}
          <span class="sr-only">{{ fillLabel(l.downloads, { count: '' }).trim() }}</span>
        </span>
        <span v-if="hit.follows !== undefined" class="inline-flex items-center gap-1" :title="fillLabel(l.follows, { count: hit.follows })">
          <LpIcon name="lucide:heart" :size="12" />{{ formatAddonCount(hit.follows, locale) }}
          <span class="sr-only">{{ fillLabel(l.follows, { count: '' }).trim() }}</span>
        </span>
        <span v-if="hit.updatedAt" class="inline-flex items-center gap-1">
          <LpIcon name="lucide:history" :size="12" /><span class="sr-only">{{ l.updated }}</span>
          <LpRelativeTime :date="hit.updatedAt" format="narrow" :menu="false" />
        </span>
        <span :class="ui.categories" data-part="categories">
          <LpBadge v-if="sideText" size="sm" tone="outline" :menu="false">
            <LpIcon :name="side === 'server' ? 'lucide:server' : 'lucide:monitor'" :size="10" class="mr-1" />{{ sideText }}
          </LpBadge>
          <LpBadge v-if="blocked" size="sm" tone="warning" :menu="false">{{ l.blocked }}</LpBadge>
          <LpBadge v-for="category in shownCategories" :key="category" size="sm" tone="neutral" :menu="false">{{ label(category) }}</LpBadge>
          <LpBadge v-if="moreCategories > 0" size="sm" tone="neutral" :menu="false" :title="categories.slice(maxCategories).map(label).join(', ')">+{{ moreCategories }}</LpBadge>
        </span>
      </div>
    </div>

    <div :class="ui.actions" data-part="actions" @click.stop @keydown.stop>
      <slot name="actions" :hit="hit" :in-plan="inPlan" :blocked="blocked">
        <template v-if="toggleable">
          <!-- Blocked: aria-disabled rather than disabled, so the button stays a
               Tab stop and its tooltip (the reason) shows on focus as well. -->
          <LpTooltip v-if="blocked && !inPlan" :content="l.blockedReason">
            <LpButton size="sm" variant="soft" icon="lucide:circle-slash" aria-disabled="true" data-lp-addon-toggle>
              {{ l.add }}
            </LpButton>
          </LpTooltip>
          <LpButton
            v-else
            size="sm"
            :variant="inPlan ? 'soft' : 'action'"
            :icon="inPlan ? 'lucide:check' : 'lucide:plus'"
            :loading="busy"
            :aria-pressed="inPlan ? 'true' : 'false'"
            data-lp-addon-toggle
            @click="toggle"
          >
            {{ toggleText }}
          </LpButton>
        </template>
      </slot>
    </div>
    <LazyMenu v-if="menu.wanted.value" v-bind="menu.props" />
  </article>
</template>

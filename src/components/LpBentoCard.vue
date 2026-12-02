<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** The bento card's parts, for its `ui` prop, `lpConfig({ ui: { bentoCard } })` and `[data-part]` CSS. */
export type BentoCardPart = "root" | "visual" | "body" | "icon" | "title" | "arrow" | "description"
</script>

<script setup lang="ts">
/*
 * One cell of LpBentoGrid: a visual on top (the default slot), then an icon,
 * a title and a line under it. `cols` / `rows` span the grid; `href` makes the
 * whole card a link whose arrow nudges on hover.
 */
import { computed } from "vue"
import { useLinkComponent } from "../composables/useLpConfig"
import { resolveLink } from "./link"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpIcon from "./LpIcon.vue"
import { LazyMenu, useMenuHost } from "../composables/menuHost"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { joinMenus } from "./menuItems"

const props = withDefaults(
  defineProps<{
    title: string
    description?: string
    icon?: string
    cols?: number
    rows?: number
    href?: string
    /**
     * Classes for the parts: root (the card), visual (the slot's area on top),
     * body (the text block under it), icon, title, arrow (the link's arrow),
     * description.
     */
    ui?: UiOverrides<BentoCardPart>
    /**
     * The right-click menu of a card with `href` (also Shift+F10 / the menu
     * key), headed by the title: Open, Open in new tab, Copy link. False
     * leaves the browser's own menu. Words: scope "menu".
     */
    menu?: boolean
    /** The app's own items, below the card's (a card without `href` shows only these). */
    menuItems?: ContextMenuItemDef[]
  }>(),
  { cols: 1, rows: 1, menu: true },
)

/* Loaded on the first right-click. */
const cardMenu = useMenuHost(
  (event) => (props.href || props.menuItems?.length ? (event.currentTarget as Element) : null),
  (items, el) => ({ title: props.title, icon: props.icon, items: joinMenus(items.anchorItems(el), props.menuItems) }),
  { enabled: () => props.menu },
)
// Through the app's router when it has one (lpConfig linkComponent), as LpLink does: an internal href does not reload the page.
const linkComponent = useLinkComponent()
const link = computed(() => (props.href ? resolveLink(linkComponent.value, { href: props.href }) : null))
const ui = useUi<BentoCardPart>(
  "bentoCard",
  () => ({
    root: "group/bento relative flex flex-col overflow-hidden rounded-card border border-line bg-surface-raised outline-none transition-[border-color,translate] duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] hover:border-line-strong focus-visible:ring-2 focus-visible:ring-ring max-sm:!col-span-1",
    visual: "relative min-h-0 flex-1 overflow-hidden",
    body: "flex flex-col gap-1 p-4",
    icon: "mb-1 text-brand",
    title: "m-0 flex items-center gap-1 text-sm font-semibold text-ink",
    arrow: "text-muted transition-transform duration-[var(--duration-fast)] group-hover/bento:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover/bento:-translate-x-0.5",
    description: "m-0 text-sm text-muted",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <component
    :is="link ? link.is : 'article'"
    data-part="root"
    v-bind="{ ...rest, ...link?.props }"
    :class="rootClass"
    :style="{ gridColumn: `span ${props.cols} / span ${props.cols}`, gridRow: `span ${props.rows} / span ${props.rows}` }"
    data-lp-bento-card
    @contextmenu="cardMenu.onContextMenu"
  >
    <div :class="ui.visual" data-part="visual"><slot /></div>
    <div :class="ui.body" data-part="body">
      <LpIcon v-if="icon" :name="icon" :size="18" :class="ui.icon" data-part="icon" />
      <h3 :class="ui.title" data-part="title">
        {{ title }}
        <LpIcon v-if="href" name="lucide:arrow-right" :size="14" :class="ui.arrow" data-part="arrow" />
      </h3>
      <p v-if="description" :class="ui.description" data-part="description">{{ description }}</p>
    </div>
    <LazyMenu v-if="cardMenu.wanted.value" v-bind="cardMenu.props" />
  </component>
</template>

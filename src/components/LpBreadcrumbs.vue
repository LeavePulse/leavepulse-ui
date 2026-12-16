<script lang="ts">
// The consumer's `class` is merged into the root's own (below) rather than
// appended to it, so opt out of the automatic pass-through that would add it
// a second time, unmerged.
export default { inheritAttrs: false }

/** The trail's parts, for its `ui` prop, `lpConfig({ ui: { breadcrumbs } })` and `[data-part]` CSS. */
export type BreadcrumbsPart = "list" | "item" | "link" | "current" | "separator"
</script>

<script setup lang="ts">
import { isHTMLElement } from "../composables/useView"
import { computed, ref, watch, type Component } from "vue"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpIcon from "./LpIcon.vue"
import LpRollingText from "./LpRollingText.vue"
import LpShift from "./LpShift.vue"
import { useLabels, useLinkComponent } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { LazyMenu, useMenuHost } from "../composables/menuHost"
import { resolveLink } from "./link"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { extrasFor, joinMenus, type MenuExtras } from "./menuItems"

export interface Crumb {
  label: string
  href?: string
  /** Destination for router links; rendered through the link component. */
  to?: string | Record<string, unknown>
  /** Leading icon, for crumbs that carry a glyph (a home root, a section). */
  icon?: string
  /**
   * What clicking the crumb does, for a path that is no URL (a folder in a
   * file browser, a step back in a dialog): the crumb becomes a button. A
   * crumb with neither this nor a link stays plain text.
   */
  onSelect?: () => void
}

/** Wording of the breadcrumb landmark. */
export type BreadcrumbsLabels = {
  nav: string
}

const props = withDefaults(
  defineProps<{
    items: Crumb[]
    /**
     * Component for linked crumbs. By default `to` and internal `href` use the
     * link component from provideLpConfig and other hrefs a plain <a>.
     */
    as?: string | Component
    labels?: Partial<BreadcrumbsLabels>
    /** The mark between crumbs, an icon name (a slash: "lucide:slash"). The #separator slot takes anything. */
    separator?: string
    /** Classes for the parts: list, item, link, current, separator. */
    ui?: UiOverrides<BreadcrumbsPart>
    /**
     * The right-click menu (also Shift+F10 / the menu key on a crumb), headed
     * by the crumb: Open, Open in new tab and Copy link for a linked one, and
     * Copy path (the labels joined by " / "). False leaves the browser's own
     * menu. Words: scope "menu".
     */
    menu?: boolean
    /** The app's own items, below the trail's: a list, or a function of the crumb (null off a crumb). */
    menuItems?: MenuExtras<{ item: Crumb; index: number } | null>
  }>(),
  { menu: true },
)

/* Loaded on the first right-click; the crumb is the `<li>` the click landed in. */
const crumbMenu = useMenuHost(
  (event) => {
    const li = (event.target as Element).closest?.("[data-lp-crumb]")
    const index = li ? Number(li.getAttribute("data-lp-crumb")) : -1
    return { index, el: li }
  },
  (items, { index, el }) => {
    const item = props.items[index]
    const own: ContextMenuItemDef[] = []
    if (item && index < props.items.length - 1) {
      const button = item.onSelect && item.to == null && item.href == null
      if (button) own.push({ label: items.labels.value.open, icon: "lucide:arrow-right", onSelect: item.onSelect })
      else own.push(...items.anchorItems(el?.querySelector("a[href]")))
    }
    const path = props.items.map((crumb) => crumb.label).join(" / ")
    return {
      title: item?.label,
      icon: item?.icon,
      items: joinMenus(own, [items.copyItem(path, items.labels.value.copyPath)], extrasFor(props.menuItems, item ? { item, index } : null)),
    }
  },
  { enabled: () => props.menu && props.items.length > 0 },
)

const ui = useUi<BreadcrumbsPart>(
  "breadcrumbs",
  () => ({
    list: "",
    item: "inline-flex min-w-0 items-center gap-1.5",
    link: "inline-flex min-w-0 items-center gap-1.5 rounded-xs text-muted outline-none transition-colors duration-[var(--duration-fast)] hover:text-ink focus-visible:ring-2 focus-visible:ring-ring",
    current: "inline-flex min-w-0 items-center gap-1.5",
    separator: "shrink-0 text-muted",
  }),
  () => props.ui,
)
defineEmits<{ (e: "navigate", item: Crumb, index: number): void }>()

const text = useLabels<BreadcrumbsLabels>("breadcrumbs", { nav: "Breadcrumb" }, () => props.labels)
const linkComponent = useLinkComponent()

function linkOf(item: Crumb) {
  if (item.onSelect && item.to == null && item.href == null) {
    return { is: "button", props: { type: "button", onClick: item.onSelect } }
  }
  if (props.as && props.as !== "a") {
    if (item.to != null) return { is: props.as, props: { to: item.to } }
    return item.href != null ? { is: "a", props: { href: item.href } } : null
  }
  return resolveLink(props.as === "a" ? "a" : linkComponent.value, { to: item.to, href: item.href })
}

const crumbs = computed(() =>
  props.items.map((item, i) => ({
    item,
    last: i === props.items.length - 1,
    link: i === props.items.length - 1 ? null : linkOf(item),
  })),
)

/*
 * A crumb on its way out is lifted out of the row where it stands. Left in
 * the flow it would hold the row at its old width until it had faded, and the
 * trail would shrink only afterwards, in a second step; out of the flow the
 * row starts easing to its new width (LpShift) at once and clips the leaver
 * as it fades. Pinned at its own offset because an absolute flex item
 * otherwise jumps to the start of the row.
 *
 * The offsets are read before the update rather than as each crumb leaves: a
 * trail cut short by two crumbs lifts them one after the other, and the
 * second, measured after the first had left the flow, slid into its slot.
 * Lifting synchronously, during the patch, also keeps LpShift's first
 * measurement on the row as it was.
 */
const list = ref<{ $el: HTMLElement } | null>(null)
const spots = new WeakMap<Element, [number, number]>()

// `crumbs` rather than `items`: a trail pushed to in place is the same array.
watch(
  crumbs,
  () => {
    for (const crumb of Array.from(list.value?.$el.children ?? [])) {
      if (isHTMLElement(crumb)) spots.set(crumb, [crumb.offsetLeft, crumb.offsetTop])
    }
  },
  { flush: "pre" },
)

function liftLeaving(el: Element) {
  const crumb = el as HTMLElement
  const [left, top] = spots.get(crumb) ?? [crumb.offsetLeft, crumb.offsetTop]
  crumb.style.left = `${left}px`
  crumb.style.top = `${top}px`
  crumb.style.position = "absolute"
  crumb.style.pointerEvents = "none"
}

// The trail sets its own gap, which a dense header bar needs to reduce.
const { class: rootClass, attrs: rest } = useMergedAttrs(
  "flex min-w-0 items-center gap-1.5 text-sm",
)
// Template notes (here, not as HTML comments at the template's root: in dev
// those make the root a fragment, so a parent's ref $el is a text node):
// One line however long the labels. Short of room the parent crumbs
// give way first, down to an ellipsis each (they shrink a thousand times
// faster than the current one; a fraction of a pixel taken from the
// current one would already draw its ellipsis), and only then does the current crumb cut
// its own label: on a phone the page you are on stays readable rather
// than "Forms > S". Wrapping, a long name pushed the trail onto three
// lines over whatever bar held it.
//
// A trail that changes depth reads as motion rather than a redraw: crumbs
// fade and slide in or out with their separator, the row eases to its new
// width (LpShift) so whatever sits beside or centres it glides, and a
// crumb whose label changes in place rolls to the new one.
//
// The nav is a flex row so the LpShift box is sized to the trail rather
// than to the bar, and is held to the bar by shrinking (`min-w-0`), not
// by a `max-width`: LpShift measures with any max-* lifted, so a clamped
// trail never matched its settled size and re-tweened on every render.
//
// Keyed by depth: the crumb at depth 2 renamed is the same crumb with a
// new name, not a new crumb. Crumbs therefore only ever join or leave at
// the end, and there is no move class: a FLIP offset measured against
// the row's new width fought LpShift holding it at the old one, and the
// trail lurched sideways for a frame before gliding back.
</script>

<template>
  <nav :aria-label="text.nav" class="flex min-w-0" v-bind="rest" @contextmenu="crumbMenu.onContextMenu">
    <LpShift axis="width" class="min-w-0">
      <TransitionGroup
        ref="list"
        tag="ol"
        :class="[rootClass, 'relative', ui.list]"
        data-part="list"
        enter-active-class="transition-[opacity,translate] duration-fast ease-[var(--ease-emphasized)] motion-reduce:transition-none"
        enter-from-class="-translate-x-1 opacity-0"
        leave-active-class="transition-[opacity,translate] duration-fast ease-[var(--ease-emphasized)] motion-reduce:transition-none"
        leave-to-class="-translate-x-1 opacity-0"
        @before-leave="liftLeaving"
      >
        <li
          v-for="({ item, last, link }, i) in crumbs"
          :key="i"
          :class="[ui.item, last ? 'shrink-[0.001]' : i === 0 ? 'min-w-[1.25em] shrink-[1000] overflow-hidden' : 'min-w-[calc(1.25em+14px+0.375rem)] shrink-[1000] overflow-hidden']"
          :title="last ? undefined : item.label"
          data-part="item"
          :data-lp-crumb="i"
        >
          <span v-if="i > 0" :class="ui.separator" data-part="separator" aria-hidden="true">
            <slot name="separator"><LpIcon :name="separator ?? 'lucide:chevron-right'" :size="14" /></slot>
          </span>
          <component
            :is="link.is"
            v-if="link"
            v-bind="link.props"
            :class="ui.link"
            data-part="link"
            @click="$emit('navigate', item, i)"
          >
            <slot name="item" :item="item" :index="i" :last="last">
              <LpIcon v-if="item.icon" :name="item.icon" :size="14" />
              <LpRollingText :value="item.label" align="start" class="min-w-0" />
            </slot>
          </component>
          <span
            v-else
            :class="[ui.current, last ? 'text-ink' : 'text-muted']"
            data-part="current"
            :aria-current="last ? 'page' : undefined"
          >
            <slot name="item" :item="item" :index="i" :last="last">
              <LpIcon v-if="item.icon" :name="item.icon" :size="14" />
              <LpRollingText :value="item.label" align="start" class="min-w-0" />
            </slot>
          </span>
        </li>
      </TransitionGroup>
    </LpShift>
    <LazyMenu v-if="crumbMenu.wanted.value" v-bind="crumbMenu.props" />
  </nav>
</template>

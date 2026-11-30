<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
export default { inheritAttrs: false }

/** Wording of LpAvatarGroup. */
export type AvatarGroupLabels = {
  /** The group's name for a screen reader when the app gives none. */
  group: string
  /** The overflow chip's name: "{n} more". */
  more: string
}

/** One person (or thing) in an LpAvatarGroup. */
export interface AvatarGroupItem {
  /** Shown in the tooltip and read as the avatar's name. */
  name: string
  src?: string
  /** Keeps the item's identity across reorders; falls back to `name`. */
  id?: string | number
  /** As on LpAvatar: an identicon while there is no picture (`true` seeds it from `name`). */
  identicon?: boolean | string
  /** This face's right-click menu (message, view profile…), headed by its name and picture, as on LpAvatar. */
  menu?: ContextMenuItemDef[]
}
</script>

<script setup lang="ts">
/*
 * A few faces standing for a crowd: who is in a team, on a call, watching a
 * server. The first `max` overlap one another, the rest fold into "+N".
 *
 *   <LpAvatarGroup :items="members" :max="4" />
 *
 * - Each face names itself in a tooltip; the "+N" chip's tooltip lists who it
 *   hides (the first dozen, then a count).
 * - Hovering the group fans the faces apart so each one can be pointed at,
 *   and the face under the pointer rises above its neighbours. `spread=false`
 *   keeps them stacked. Under reduced motion the fan is instant.
 * - The faces carry a ring in the page's colour, so overlapping edges stay
 *   readable on any surface.
 */
import { computed } from "vue"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import LpAvatar from "./LpAvatar.vue"
import LpTooltip from "./LpTooltip.vue"

type Size = "xs" | "sm" | "md" | "lg" | "xl"

const props = withDefaults(
  defineProps<{
    items: AvatarGroupItem[]
    /** Faces shown before the rest fold into "+N". */
    max?: number
    size?: Size
    shape?: "circle" | "soft" | "square"
    /** Fan the faces apart on hover. */
    spread?: boolean
    labels?: Partial<AvatarGroupLabels>
  }>(),
  { max: 4, size: "md", shape: "circle", spread: true },
)

const labels = useLabels<AvatarGroupLabels>("avatarGroup", { group: "People", more: "{n} more" }, () => props.labels)

/* How far each face slides under the one before it, by size; and the chip's box. */
const OVERLAP: Record<Size, string> = {
  xs: "[--lp-overlap:0.25rem]",
  sm: "[--lp-overlap:0.375rem]",
  md: "[--lp-overlap:0.5rem]",
  lg: "[--lp-overlap:0.75rem]",
  xl: "[--lp-overlap:1rem]",
}
const CHIP: Record<Size, string> = {
  xs: "size-5 text-[9px]",
  sm: "size-7 text-[10px]",
  md: "size-9 text-xs",
  lg: "size-12 text-sm",
  xl: "size-16 text-base",
}
const SHAPE = { circle: "rounded-pill", soft: "rounded-card", square: "rounded-control" } as const

/* "+1" says nothing a face would not: with one too many, the last face shows instead. */
const shown = computed(() => (props.items.length <= props.max + 1 ? props.items : props.items.slice(0, props.max)))
const hidden = computed(() => props.items.slice(shown.value.length))
const HIDDEN_NAMES = 12
const hiddenTip = computed(() => {
  const names = hidden.value.slice(0, HIDDEN_NAMES).map((item) => item.name)
  const rest = hidden.value.length - names.length
  return rest > 0 ? `${names.join(", ")}, ${labels.value.more.replace("{n}", String(rest))}` : names.join(", ")
})

const { class: rootClass, attrs: rest } = useMergedAttrs(() =>
  [
    "group/avatars inline-flex items-center",
    OVERLAP[props.size],
    props.spread ? "hover:[--lp-overlap:-0.125rem] focus-within:[--lp-overlap:-0.125rem]" : "",
  ].join(" "),
)

/* Every face after the first tucks under its neighbour by --lp-overlap, easing when the fan opens. */
const slot =
  "relative transition-[margin-inline-start,translate] duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] motion-reduce:transition-none [&:not(:first-child)]:ms-[calc(var(--lp-overlap)*-1)] hover:z-10 hover:-translate-y-0.5 focus-within:z-10"
</script>

<template>
  <ul v-bind="rest" :class="rootClass" :aria-label="(rest['aria-label'] as string | undefined) ?? labels.group" data-lp-avatar-group>
    <li v-for="item in shown" :key="item.id ?? item.name" :class="slot">
      <LpTooltip :content="item.name">
        <LpAvatar
          :src="item.src"
          :alt="item.name"
          :identicon="item.identicon === true ? item.name : item.identicon"
          :size="size"
          :shape="shape"
          class="ring-2 ring-surface outline-none focus-visible:ring-ring"
          tabindex="0"
          role="img"
          :aria-label="item.name"
          :menu-items="item.menu"
        />
      </LpTooltip>
    </li>
    <li v-if="hidden.length" :class="slot">
      <LpTooltip :content="hiddenTip">
        <span
          class="inline-flex select-none items-center justify-center bg-surface-soft font-semibold text-muted-strong ring-2 ring-surface outline-none focus-visible:ring-ring"
          :class="[CHIP[size], SHAPE[shape]]"
          tabindex="0"
          role="img"
          :aria-label="labels.more.replace('{n}', String(hidden.length))"
          data-lp-avatar-more
        >
          +{{ hidden.length }}
        </span>
      </LpTooltip>
    </li>
  </ul>
</template>

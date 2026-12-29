<script lang="ts">
// Opt out of auto attr inheritance: the root is LpContextMenu, so fallthrough
// class/attrs/events are bound explicitly onto AvatarRoot instead.
export default { inheritAttrs: false }

/** The avatar's parts, for its `ui` prop, `lpConfig({ ui: { avatar } })` and `[data-part]` CSS. */
export type AvatarPart = "root" | "image" | "fallback"
</script>

<script setup lang="ts">
import { AvatarFallback, AvatarImage, AvatarRoot } from "reka-ui"
import { tv, type VariantProps } from "tailwind-variants"
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { MenuWhen } from "./menuWhen"
import LpIcon from "./LpIcon.vue"
import LpIdenticon from "./LpIdenticon.vue"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"

const avatar = tv({
  base: "relative inline-flex shrink-0 select-none items-center justify-center overflow-hidden bg-surface-soft font-medium text-muted-strong",
  variants: {
    size: {
      xs: "size-5 text-[10px]",
      sm: "size-7 text-xs",
      md: "size-9 text-sm",
      lg: "size-12 text-base",
      xl: "size-16 text-lg",
    },
    // People read as circles; things (servers, projects, orgs) read as
    // rounded squares — the same distinction platform icons make.
    shape: {
      circle: "rounded-pill",
      soft: "rounded-card",
      square: "rounded-control",
    },
    ring: { true: "ring-2 ring-line", false: "" },
  },
  defaultVariants: { size: "md", shape: "circle", ring: false },
})

type AvatarVariants = VariantProps<typeof avatar>

const props = withDefaults(
  defineProps<{
    src?: string
    /** What the picture is of, for a screen reader. An empty string where the name stands right beside it. */
    alt?: string
    /**
     * Whose avatar it is: the initials and the identicon come from it. It is
     * also the `alt`, unless that is given (`alt=""` beside the written name).
     */
    name?: string
    /** Letters of the app's own in place of the initials. */
    fallback?: string
    /**
     * An icon shown while there is no picture, instead of initials. For things
     * that have no name worth abbreviating (a world, a mod, a file), where two
     * letters read as noise. `fallback` text still wins when both are given.
     */
    icon?: string
    /**
     * Draw an identicon while there is no picture, instead of initials: a
     * pattern and colour derived from a string, so accounts that never set an
     * avatar still look different from each other. `true` derives it from
     * `alt`; a string is the seed itself (an id outlives a rename). `fallback`
     * text and `icon` still win when given.
     */
    identicon?: boolean | string
    size?: AvatarVariants["size"]
    /** Explicit pixel size, wins over `size` — for avatars keyed to a layout. */
    pixelSize?: number
    /** Silhouette: circle for people, soft/square for servers and projects. */
    shape?: AvatarVariants["shape"]
    /** Draws a hairline ring, for avatars laid over imagery or other avatars. */
    ring?: boolean
    /** Right-click menu (e.g. account quick actions). Consumer-supplied. */
    menuItems?: ContextMenuItemDef[]
    /**
     * Heading of that menu. Defaults to `alt` with the picture beside it, so
     * the menu says whose avatar it acts on; an empty string drops it.
     */
    menuTitle?: string
    /** A muted line under the menu heading, e.g. a handle or a role. */
    menuSubtitle?: string
    /** Classes for the parts: root (the frame), image (the picture), fallback (the initials, icon or identicon shown without one). */
    ui?: UiOverrides<AvatarPart>
  }>(),
  { size: "md", shape: "circle", ring: false },
)

// The icon follows the box the way the initials do: about half of it.
const ICON_SIZE = { xs: 11, sm: 14, md: 18, lg: 24, xl: 30 } as const
const iconSize = computed(() =>
  props.pixelSize ? Math.max(10, Math.round(props.pixelSize * 0.55)) : ICON_SIZE[props.size ?? "md"],
)

// A pixel size drives both box and glyph, so the initials keep their
// proportion instead of staying at the preset's step.
const sizeStyle = computed(() =>
  props.pixelSize
    ? {
        width: `${props.pixelSize}px`,
        height: `${props.pixelSize}px`,
        fontSize: `${Math.max(10, Math.round(props.pixelSize * 0.4))}px`,
      }
    : undefined,
)

/* "John Doe" → "JD", "Ada" → "AD"; a name written as one word reads its
   parts too: "WorldEdit" → "WE", "server-utils" → "SU", "[EMI]" → "EM". Split by code point,
   so a name starting with an emoji or an astral letter is not cut in half. */
const initials = computed(() => {
  if (props.fallback) return props.fallback
  const words = (props.name ?? props.alt ?? "")
    .trim()
    .replace(/([\p{Ll}\d])(\p{Lu})/gu, "$1 $2")
    .split(/[\s\-_.:/]+/)
    .map((word) => word.replace(/\p{P}/gu, ""))
    .filter(Boolean)
  if (!words.length) return "?"
  const first = Array.from(words[0])
  const letters =
    words.length > 1 ? [first[0], Array.from(words[words.length - 1])[0]] : first.slice(0, 2)
  return letters.join("").toUpperCase()
})

/*
 * An avatar with a menu is a Tab stop, so Shift+F10 / the menu key reach the
 * menu, and is named as a picture of whoever it is. Without one it stays out
 * of the tab order. An app's own `tabindex`, `role` or `aria-label` wins.
 */
const hasMenu = computed(() => !!props.menuItems?.length)

// A consumer's `size-20` must beat the preset's `size-9`, not race it.
const ui = useUi<AvatarPart>(
  "avatar",
  () => ({
    root: [
      avatar({ size: props.pixelSize ? undefined : props.size, shape: props.shape, ring: props.ring }),
      hasMenu.value ? "outline-none focus-visible:ring-2 focus-visible:ring-ring" : "",
    ].join(" "),
    image: "relative size-full object-cover animate-[fade-in_var(--duration-medium)_ease] motion-reduce:animate-none",
    fallback: "",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)

// reka's AvatarImage resolves the image load on the client, so SSR renders the
// fallback while the client swaps in <img> — a hydration mismatch for every
// consumer. Gate the image on mount: server and first client render both show
// the fallback (identical markup), then the image fades in post-hydration. This
// keeps the fix in one place instead of each call site wrapping us in
// <ClientOnly>.
const mounted = ref(false)

const identiconSeed = computed(() => {
  if (!props.identicon || props.fallback || props.icon) return ""
  return props.identicon === true ? (props.name ?? props.alt ?? "").trim() : props.identicon
})

const spoken = computed(() => props.alt ?? props.name)
const menuHeading = computed(() => props.menuTitle ?? (props.alt || props.name))

/*
 * A new picture fades in over the one before it: `under` is the old one, kept
 * until the new has loaded and arrived, so a changed avatar never flashes its
 * initials. A picture that fails gives way to them.
 */
const ARRIVED_MS = 400
let drawn: string | undefined
let arrival: ReturnType<typeof setTimeout> | undefined
const under = ref<string>()
watch(
  () => props.src,
  (src) => {
    clearTimeout(arrival)
    // One changed again before it loaded keeps the last picture that was drawn.
    under.value = src ? (drawn ?? under.value) : undefined
    drawn = undefined
  },
  { flush: "sync" },
)
function onStatus(status: string) {
  clearTimeout(arrival)
  if (status === "loaded") {
    drawn = props.src
    if (under.value) arrival = setTimeout(() => (under.value = undefined), ARRIVED_MS)
  } else if (status === "error") under.value = undefined
}
onBeforeUnmount(() => clearTimeout(arrival))
onMounted(() => {
  mounted.value = true
})
// Template notes (here, not as HTML comments at the template's root: in dev
// those make the root a fragment, so a parent's ref $el is a text node):
// The menu wraps the avatar only when it has items, so a directive the
// app puts on the avatar reaches its element: see menuWhen.ts.
</script>

<template>
  <MenuWhen
    :items="menuItems"
    :title="menuHeading || undefined"
    :subtitle="menuSubtitle"
    :title-image="menuHeading && mounted ? src : undefined"
    :title-icon="menuHeading && !src ? icon : undefined"
  >
    <AvatarRoot
      data-part="root"
      :class="rootClass"
      :style="sizeStyle"
      :tabindex="hasMenu ? 0 : undefined"
      :role="hasMenu ? 'img' : undefined"
      :aria-label="hasMenu ? spoken || menuHeading || initials : undefined"
      v-bind="rest"
      data-lp-avatar
    >
      <img v-if="under" :src="under" alt="" aria-hidden="true" class="absolute inset-0 size-full object-cover" />
      <AvatarImage v-if="src && mounted" :src="src" :alt="spoken" :class="ui.image" data-part="image" @loading-status-change="onStatus" />
      <AvatarFallback v-if="!under" :class="[ui.fallback, identiconSeed ? 'size-full' : undefined]" data-part="fallback">
        <LpIdenticon v-if="identiconSeed" :seed="identiconSeed" :padding="shape === 'circle' ? 0.24 : 0.14" />
        <LpIcon v-else-if="icon && !fallback" :name="icon" :size="iconSize" />
        <template v-else>{{ initials }}</template>
      </AvatarFallback>
    </AvatarRoot>
  </MenuWhen>
</template>

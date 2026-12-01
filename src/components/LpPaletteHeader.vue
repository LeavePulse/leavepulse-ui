<script lang="ts">
/** The preview header's parts, for its `ui` prop, `lpConfig({ ui: { paletteHeader } })` and `[data-part]` CSS. */
export type PaletteHeaderPart = "root" | "row" | "media" | "tile" | "text" | "eyebrow" | "title" | "subtitle" | "extra" | "lead"
</script>

<script setup lang="ts">
/*
 * The head of a palette preview: what kind of thing this is (eyebrow), its
 * name, a line under the name, and a lead paragraph. A picture or an icon
 * sits beside the name; badges and other extras go in the default slot,
 * between the name and the lead.
 *
 *   <LpPaletteHeader
 *     eyebrow="Modrinth"
 *     :title="hit.title"
 *     :subtitle="hit.author"
 *     :image="{ src: hit.iconUrl, fallback: initials }"
 *     :lead="hit.description"
 *   >
 *     <LpBadge>{{ hit.version }}</LpBadge>
 *   </LpPaletteHeader>
 *
 * Title, subtitle and lead take the preview slot's `highlight(text)` as well
 * as a string, to mark what was typed:
 *
 *   <LpPaletteHeader :title="highlight(command.label)" />
 *
 * The picture goes through LpAvatar: it fades in once loaded and falls back
 * to the initials or the icon when the link is dead.
 */
import { computed } from "vue"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpAvatar from "./LpAvatar.vue"
import LpIcon from "./LpIcon.vue"
import HighlightText from "./HighlightText.vue"
import type { HighlightPart } from "./commandSearch"
import type { CommandImage } from "./LpCommandPalette.vue"

const props = defineProps<{
  eyebrow?: string
  /** Text, or the preview slot's `highlight(text)` to mark the query. */
  title?: string | HighlightPart[]
  subtitle?: string | HighlightPart[]
  lead?: string | HighlightPart[]
  /** Icon beside the title, on a soft tile. */
  icon?: string
  /** Picture beside the title; wins over `icon`, which becomes its fallback. */
  image?: string | CommandImage | null
  /**
   * Classes for the header's parts: root, row (picture and name side by side),
   * media (the picture), tile (the icon's soft square), text (the name column),
   * eyebrow, title, subtitle, extra (the default slot's badges), lead.
   */
  ui?: UiOverrides<PaletteHeaderPart>
}>()

const ui = useUi<PaletteHeaderPart>(
  "paletteHeader",
  () => ({
    root: "lp-palette-header",
    row: "lp-palette-header__row",
    media: "lp-palette-header__media",
    tile: "lp-palette-header__tile",
    text: "lp-palette-header__text",
    eyebrow: "lp-palette-header__eyebrow",
    title: "lp-palette-header__title",
    subtitle: "lp-palette-header__subtitle",
    extra: "lp-palette-header__extra",
    lead: "lp-palette-header__lead",
  }),
  () => props.ui,
)

const picture = computed<CommandImage | null>(() => {
  if (!props.image) return null
  const image = typeof props.image === "string" ? { src: props.image } : props.image
  return { ...image, icon: image.icon ?? props.icon }
})
</script>

<template>
  <header :class="ui.root" data-part="root" data-lp-palette-header>
    <div :class="ui.row" data-part="row">
      <slot name="media">
        <LpAvatar
          v-if="picture"
          :src="picture.src ?? undefined"
          :alt="picture.alt ?? ''"
          :fallback="picture.fallback"
          :icon="picture.icon"
          :shape="picture.shape ?? 'soft'"
          :pixel-size="44"
          :class="ui.media"
          data-part="media"
        />
        <span v-else-if="icon" :class="ui.tile" data-part="tile">
          <LpIcon :name="icon" :size="18" />
        </span>
      </slot>
      <div :class="ui.text" data-part="text">
        <p v-if="eyebrow" :class="ui.eyebrow" data-part="eyebrow">{{ eyebrow }}</p>
        <h3 v-if="title?.length || $slots.title" :class="ui.title" data-part="title">
          <slot name="title"><HighlightText v-if="title" :text="title" /></slot>
        </h3>
        <p v-if="subtitle?.length" :class="ui.subtitle" data-part="subtitle"><HighlightText :text="subtitle" /></p>
      </div>
    </div>
    <div v-if="$slots.default" :class="ui.extra" data-part="extra"><slot /></div>
    <p v-if="lead?.length || $slots.lead" :class="ui.lead" data-part="lead">
      <slot name="lead"><HighlightText v-if="lead" :text="lead" /></slot>
    </p>
  </header>
</template>

<style scoped>
.lp-palette-header {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 0.6rem;
}
.lp-palette-header__row {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 0.75rem;
}
.lp-palette-header__media {
  flex-shrink: 0;
}
.lp-palette-header__tile {
  display: grid;
  width: 2.25rem;
  height: 2.25rem;
  flex-shrink: 0;
  place-items: center;
  border-radius: var(--radius-control);
  background: var(--color-brand-soft);
  color: var(--color-brand);
}
.lp-palette-header__text {
  min-width: 0;
  flex: 1;
}
.lp-palette-header__eyebrow {
  margin: 0 0 2px;
  color: var(--color-muted);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.lp-palette-header__title {
  display: -webkit-box;
  margin: 0;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  color: var(--color-ink);
  font-size: 1rem;
  font-weight: 600;
  line-height: 1.3;
  overflow-wrap: anywhere;
}
.lp-palette-header__subtitle {
  margin: 2px 0 0;
  overflow: hidden;
  color: var(--color-muted);
  font-size: 0.75rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.lp-palette-header__extra {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
}
.lp-palette-header__lead {
  margin: 0;
  color: var(--color-muted-strong);
  font-size: 0.8125rem;
  line-height: 1.55;
  white-space: pre-line;
}
</style>

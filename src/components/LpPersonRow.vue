<script lang="ts">
/** Wording of the person row. */
export interface PersonRowLabels extends Record<string, string> {
  /** The mark on the reader's own row. */
  you: string
}

export const PERSON_ROW_LABELS: PersonRowLabels = { you: "You" }
</script>

<script setup lang="ts">
/*
 * A person in a list: avatar, name, their handle or a line of chips, and a
 * value on the right (voice time this week, a norm, a rank). LpObjectRow with
 * an avatar in front and a "You" mark for the reader's own row.
 *
 *   <LpPersonRow name="Mira" handle="@mira" :avatar="url" value="14 h 20 min" value-hint="this week" />
 *   <LpPersonRow name="Lex" handle="@lex" you pinned value="9 h" />
 *
 * `you` marks the row with the selection fill and a "You" chip after the name;
 * with `pinned` it stays in view while the list scrolls (stuck to the top or
 * the bottom edge, whichever it would leave by), so a person finds themselves
 * in a ranking of two hundred without scrolling for it. Every other prop and
 * slot is LpObjectRow's: `to` for the person's page, `#actions`, `#meta` for
 * role chips beside the name, `#trailing` for a progress ring.
 */
import { computed, getCurrentInstance, useAttrs } from "vue"
import { useLabels } from "../composables/useLpConfig"
import type { UiOverrides } from "../composables/useUi"
import LpAvatar from "./LpAvatar.vue"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import LpObjectRow, { type ObjectRowPart } from "./LpObjectRow.vue"
import type { LinkTarget } from "./link"
import type { ToneName } from "./tone"

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    /** Display name. */
    name: string
    /** The line under the name: a @login, a role. The `sub` slot takes chips. */
    handle?: string
    /** Avatar image URL; without one the avatar shows initials (or an identicon with `identicon`). */
    avatar?: string
    /** Seed for an identicon when there is no picture (an id outlives a rename). */
    identicon?: string | boolean
    /** The reader's own row: the selection fill and a "You" chip. */
    you?: boolean
    /** Stays in view while the list scrolls. */
    pinned?: boolean
    value?: string | number
    valueHint?: string
    valueTone?: ToneName
    to?: LinkTarget
    href?: string
    interactive?: boolean
    /** An arrow at the row's end that says it leads further, while the row opens something. */
    chevron?: boolean
    selected?: boolean
    /** How `selected` looks: the selection fill, or `quiet` (a bar at the left edge and the name in the brand colour). */
    selectedLook?: "fill" | "quiet"
    disabled?: boolean
    size?: "xs" | "sm" | "md" | "lg"
    /** Lines the name and the handle may take before their ellipsis: 1 (default) or 2 for a long name in a narrow column. */
    lines?: 1 | 2
    /** Long names wrap instead of ending in an ellipsis (LpObjectRow's `wrap`). */
    wrap?: boolean
    /** The actions move under the name when it is short of room beside them (LpObjectRow's `actionsWrap`). */
    actionsWrap?: boolean
    loading?: boolean
    labels?: Partial<PersonRowLabels>
    /** The row's own right-click menu (long-press on touch), opened anywhere on the row. */
    menu?: ContextMenuItemDef[]
    /** Heading of that menu; the name by default. */
    menuTitle?: string
    /** LpObjectRow's parts, handed to it as they are. */
    /* lp-ui: none — the row is LpObjectRow, whose parts this `ui` reaches */
    ui?: UiOverrides<ObjectRowPart>
  }>(),
  { you: false, pinned: false, interactive: false, chevron: false, selected: false, disabled: false, size: "md", lines: 1, wrap: undefined, actionsWrap: false, loading: false },
)

const emit = defineEmits<{
  (e: "select"): void
}>()

defineSlots<{
  /** Beside the name: role chips, a status. */
  meta?: () => unknown
  /** In place of the handle line: chips, a status, laid out as they are (not clipped to one line). */
  sub?: () => unknown
  trailing?: () => unknown
  actions?: () => unknown
}>()

const text = useLabels<PersonRowLabels>("personRow", PERSON_ROW_LABELS, () => props.labels)
const attrs = useAttrs()
const avatarSize = computed(() => (props.size === "sm" ? "sm" : "md"))
const instance = getCurrentInstance()
const hasSelect = computed(() => !!instance?.vnode.props?.onSelect)
</script>

<template>
  <LpObjectRow
    v-bind="attrs"
    :title="name"
    :sub="handle"
    :value="value"
    :value-hint="valueHint"
    :value-tone="valueTone"
    :to="to"
    :href="href"
    :interactive="interactive || hasSelect"
    :chevron="chevron"
    :selected="selected || you"
    :selected-look="selectedLook"
    :pinned="pinned"
    :disabled="disabled"
    :size="size"
    :lines="lines"
    :wrap="wrap"
    :actions-wrap="actionsWrap"
    :loading="loading"
    :ui="ui"
    :menu="menu"
    :menu-title="menuTitle"
    :data-you="you || undefined"
    data-lp-person-row
    @select="emit('select')"
  >
    <template #leading>
      <LpAvatar :src="avatar" :alt="name" :identicon="identicon" :size="avatarSize" />
    </template>
    <template #meta>
      <span v-if="you" class="shrink-0 rounded-pill bg-ink/[0.08] px-2 py-px text-xs font-medium text-ink" data-part="you">{{ text.you }}</span>
      <slot name="meta" />
    </template>
    <template v-if="$slots.sub" #sub><slot name="sub" /></template>
    <template v-if="$slots.trailing" #trailing><slot name="trailing" /></template>
    <template v-if="$slots.actions" #actions><slot name="actions" /></template>
  </LpObjectRow>
</template>

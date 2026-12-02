<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** Wording of LpSplitButton. */
export type SplitButtonLabels = { more: string }

/** The split button's parts, for its `ui` prop, `lpConfig({ ui: { splitButton } })` and `[data-part]` CSS. */
export type SplitButtonPart = "root" | "main" | "more" | "caret"
</script>

<script setup lang="ts">
/*
 * The usual action, with its variants a click away: "Start ▾" (start, safe
 * mode, with the console open), "Backup ▾", "Deploy ▾".
 *
 *   <LpSplitButton label="Start" :action="start" :items="startOptions" />
 *
 * - The main part is an LpButton (`action`, `loading`, `confirm` all work as
 *   there); the caret opens an LpDropdownMenu of `items`.
 * - Two buttons in one LpButtonGroup to the keyboard and a screen reader; the
 *   caret is named "More options" (`labels.more`) and says it opens a menu.
 * - A right-click anywhere on it opens the same menu.
 */
import { useLabels } from "../composables/useLpConfig"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpButton from "./LpButton.vue"
import LpButtonGroup from "./LpButtonGroup.vue"
import LpDropdownMenu, { type MenuItem } from "./LpDropdownMenu.vue"
import LpContextMenu from "./LpContextMenu.vue"
import LpIcon from "./LpIcon.vue"

const props = withDefaults(
  defineProps<{
    label: string
    items: MenuItem[]
    icon?: string
    variant?: InstanceType<typeof LpButton>["$props"]["variant"]
    size?: InstanceType<typeof LpButton>["$props"]["size"]
    action?: () => unknown
    disabled?: boolean
    /** The main part is busy (the caret waits with it); as LpButton's `loading`. */
    loading?: boolean
    /** The main part's button type: `submit` sends the form it sits in. */
    type?: "button" | "submit" | "reset"
    labels?: Partial<SplitButtonLabels>
    /** Classes for the parts: root (the joined group), main (the action's button), more (the caret's button), caret (its chevron). */
    ui?: UiOverrides<SplitButtonPart>
  }>(),
  { variant: "solid", size: "md" },
)
const emit = defineEmits<{ (e: "click", event: MouseEvent): void }>()
const labels = useLabels<SplitButtonLabels>("splitButton", { more: "More options" }, () => props.labels)
const ui = useUi<SplitButtonPart>("splitButton", () => ({ root: "", main: "", more: "", caret: "" }), () => props.ui)
// Template:
// The group merges the consumer's class over `ui.root`, so it still wins.
// (Here, not as an HTML comment at the template's root: in dev that makes the root a fragment, so $el,
// a parent's v-hint and attribute fallthrough miss the element.)
</script>

<template>
  <LpButtonGroup v-bind="$attrs" :ui="{ root: ui.root }" data-lp-split-button>
    <!-- The menu on each half, not round the group: the group stays one element, its children its own. -->
    <LpContextMenu :items="disabled ? [] : items" :title="label">
    <LpButton :variant="variant" :size="size" :icon="icon" :action="action" :disabled="disabled" :loading="loading" :type="type" :class="ui.main" data-part="main" @click="emit('click', $event)">
      {{ label }}
    </LpButton>
    </LpContextMenu>
    <LpDropdownMenu :items="items" align="end" right-click-too>
      <template #trigger>
        <LpButton :variant="variant" :size="size" square :disabled="disabled || loading" :aria-label="labels.more" :class="[variant === 'outline' || variant === 'ghost' || variant === 'soft' ? '' : 'border-s border-s-ink-inverse/20', ui.more]" data-part="more">
          <LpIcon name="lucide:chevron-down" :size="14" :class="ui.caret" data-part="caret" />
        </LpButton>
      </template>
    </LpDropdownMenu>
  </LpButtonGroup>
</template>

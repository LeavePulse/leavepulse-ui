<script lang="ts">
// The consumer's class merges with the root's own.
export default { inheritAttrs: false }

/** The insight's parts, for its `ui` prop, `lpConfig({ ui: { insight } })` and `[data-part]` CSS. */
export type InsightPart = "root" | "icon" | "body" | "title" | "detail" | "actions"
</script>

<script setup lang="ts">
/*
 * A conclusion with the action it calls for, where a figure alone would leave
 * the reader to work it out: "2 h 10 min short of this week's norm" over
 * "Best window: today from 20:00", with "Remind in DM" on the right.
 *
 *   <LpInsight
 *     icon="lucide:clock-alert" tone="warning"
 *     title="2 h 10 min short of this week's norm"
 *     detail="Best window: today from 20:00, his usual time"
 *     action="Remind in DM" @action="remind"
 *   />
 *
 * The kit gives the shape; the app gives the finding and its wording. One
 * action at most (a second one is a menu or a link in `detail`): an insight
 * that asks for three things asks for none. `busy` runs the button's spinner
 * while the action is under way; a changed `title` rolls over rather than
 * cutting, so a live insight that recomputes reads as updated.
 *
 * In a narrow column (a side panel, a phone) the action drops under the text;
 * the icon stays on the title's line at any width.
 */
import { computed } from "vue"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpButton from "./LpButton.vue"
import LpIcon from "./LpIcon.vue"
import LpRollingText from "./LpRollingText.vue"
import LpSkeleton from "./LpSkeleton.vue"
import { TONES, toneOf, type ToneName } from "./tone"

const props = withDefaults(
  defineProps<{
    /** The conclusion, in one line. */
    title?: string
    /** The second line: why, or when is best. */
    detail?: string
    /** Iconify name in the tinted chip on the left. */
    icon?: string
    /** What the insight means: `neutral` (default), `brand`, `success`, `warning`, `danger`. Colours the icon chip only. */
    tone?: ToneName
    /** The button's label; with it the button shows and emits `action`. */
    action?: string
    /** The button's icon. */
    actionIcon?: string
    /** The action is under way: the button spins and does not repeat it. */
    busy?: boolean
    /** The finding is still being computed: lines pulse in place. */
    loading?: boolean
    /** `card` (default): on the raised surface. `inset`: on the inset fill, inside a card. `plain`: no surface. */
    surface?: "card" | "inset" | "plain"
    /** Classes for the parts: root, icon (the chip), body, title, detail, actions. */
    ui?: UiOverrides<InsightPart>
  }>(),
  { tone: "neutral", surface: "card", busy: false, loading: false },
)

const emit = defineEmits<{
  /** The button was pressed. */
  (e: "action"): void
}>()

defineSlots<{
  /** The finding as markup (a figure in bold, a link). */
  title?: () => unknown
  detail?: () => unknown
  /** Your own action(s) in place of the button. */
  actions?: () => unknown
}>()

const look = computed(() => TONES[toneOf(props.tone)])

const SURFACE = {
  card: "rounded-card bg-surface-raised p-4",
  inset: "rounded-tile bg-surface-inset p-4",
  plain: "",
} as const

const ui = useUi<InsightPart>(
  "insight",
  () => ({
    root: `flex flex-wrap items-center gap-x-4 gap-y-3 ${SURFACE[props.surface]}`,
    icon: `grid size-10 shrink-0 place-items-center rounded-tile ${look.value.softBg} ${look.value.text}`,
    body: "min-w-[min(14rem,calc(100%_-_3.5rem))] flex-1 basis-0",
    title: "text-base font-medium text-ink [overflow-wrap:anywhere]",
    detail: "mt-0.5 text-sm text-muted [overflow-wrap:anywhere]",
    actions: "flex shrink-0 items-center gap-2",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div v-bind="rest" :class="rootClass" :data-tone="toneOf(tone)" :aria-busy="loading || undefined" data-lp-insight data-part="root">
    <span v-if="icon" :class="ui.icon" data-part="icon" aria-hidden="true">
      <LpIcon :name="icon" :size="18" />
    </span>
    <div :class="ui.body" data-part="body">
      <template v-if="loading">
        <LpSkeleton class="h-5 w-3/5" />
        <LpSkeleton class="mt-1.5 h-4 w-2/5" />
      </template>
      <template v-else>
        <p :class="ui.title" data-part="title">
          <slot name="title"><LpRollingText v-if="title" :value="title" wrap /></slot>
        </p>
        <p v-if="detail || $slots.detail" :class="ui.detail" data-part="detail">
          <slot name="detail">{{ detail }}</slot>
        </p>
      </template>
    </div>
    <div v-if="$slots.actions || action" :class="ui.actions" data-part="actions">
      <slot name="actions">
        <LpButton variant="soft" size="sm" :icon="actionIcon" :loading="busy" :disabled="loading" @click="emit('action')">{{ action }}</LpButton>
      </slot>
    </div>
  </div>
</template>

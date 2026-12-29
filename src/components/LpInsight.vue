<script lang="ts">
// The consumer's class merges with the root's own.
export default { inheritAttrs: false }

/** The insight's parts, for its `ui` prop, `lpConfig({ ui: { insight } })` and `[data-part]` CSS. */
export type InsightPart = "root" | "icon" | "content" | "body" | "title" | "detail" | "actions" | "secondary" | "more"

export interface InsightLabels extends Record<string, string> {
  more: string
}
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
 * In a narrow column (a side panel, a phone) the action drops under the text and
 * keeps the text's left edge; the icon stays at the title's height at any width.
 */
import { computed, useId, useSlots } from "vue"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpButton from "./LpButton.vue"
import LpCollapse from "./LpCollapse.vue"
import LpCopyButton from "./LpCopyButton.vue"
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
    /** A second, quiet button before the action ("Not now"); it emits `dismiss`. */
    dismiss?: string
    /** The action is under way: the button spins and does not repeat it. */
    busy?: boolean
    /** The finding is still being computed: lines pulse in place. */
    loading?: boolean
    /** `card` (default): on the raised surface. `inset`: on the inset fill, inside a card. `plain`: no surface. */
    surface?: "card" | "inset" | "plain"
    /**
     * Details for whoever has to dig further (an error id, a trace, the
     * request): folded under a quiet "Details" beside the action, shown in
     * monospace with a copy button. It does not spend the one action.
     */
    more?: string
    labels?: Partial<InsightLabels>
    /** Classes for the parts: root, icon (the chip), content (the text and the actions beside the icon), body, title, detail, actions, secondary (the quiet toggle), more (the folded details). */
    ui?: UiOverrides<InsightPart>
  }>(),
  { tone: "neutral", surface: "card", busy: false, loading: false },
)

const emit = defineEmits<{
  /** The button was pressed. */
  (e: "action"): void
  /** The quiet second button was pressed. */
  (e: "dismiss"): void
}>()

/** The details are unfolded (v-model:moreOpen). */
const moreOpen = defineModel<boolean>("moreOpen", { default: false })
const text = useLabels<InsightLabels>("insight", { more: "Details" }, () => props.labels)

defineSlots<{
  /** The finding as markup (a figure in bold, a link). */
  title?: () => unknown
  detail?: () => unknown
  /** Your own action(s) in place of the buttons. */
  actions?: () => unknown
  /** A quiet control of your own beside the action, in place of the "Details" toggle: a copy button, a link. */
  secondary?: () => unknown
  /** The folded details as markup, in place of `more`'s text. */
  more?: () => unknown
}>()

const look = computed(() => TONES[toneOf(props.tone)])
const slots = useSlots()
const hasMore = computed(() => !!props.more || !!slots.more)
const moreId = useId()

const SURFACE = {
  card: "rounded-card bg-surface-raised p-4",
  inset: "rounded-tile bg-surface-inset p-4",
  plain: "",
} as const

const ui = useUi<InsightPart>(
  "insight",
  () => ({
    root: `flex items-start gap-4 ${SURFACE[props.surface]}`,
    icon: `grid size-10 shrink-0 place-items-center rounded-tile ${look.value.softBg} ${look.value.text}`,
    content: "flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-3",
    // Two lines (46px) stand centred on the 40px chip; more lines hang down from it.
    body: "-my-[3px] grid min-h-[2.875rem] min-w-[min(14rem,100%)] flex-1 basis-0 content-center",
    title: "text-base font-medium text-ink [overflow-wrap:anywhere]",
    detail: "mt-0.5 text-sm text-muted [overflow-wrap:anywhere]",
    actions: "flex shrink-0 items-center gap-2",
    secondary: "text-muted",
    more: "flex items-start gap-2 rounded-tile bg-surface-inset p-3 font-mono text-xs text-muted-strong",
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
    <div :class="ui.content" data-part="content">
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
      <div v-if="$slots.actions || action || dismiss || hasMore || $slots.secondary" :class="ui.actions" data-part="actions">
        <slot name="secondary">
          <LpButton
            v-if="hasMore"
            variant="ghost"
            size="sm"
            icon-end="lucide:chevron-down"
            :class="[ui.secondary, '[&_[data-part=icon]]:transition-transform [&_[data-part=icon]]:duration-(--duration-fast) motion-reduce:[&_[data-part=icon]]:transition-none', moreOpen ? '[&_[data-part=icon]]:rotate-180' : '']"
            :aria-expanded="moreOpen"
            :aria-controls="moreId"
            :disabled="loading"
            data-part="secondary"
            @click="moreOpen = !moreOpen"
          >
            {{ text.more }}
          </LpButton>
        </slot>
        <slot name="actions">
          <LpButton v-if="dismiss" variant="ghost" size="sm" :disabled="loading || busy" @click="emit('dismiss')">{{ dismiss }}</LpButton>
          <LpButton v-if="action" variant="soft" size="sm" :icon="actionIcon" :loading="busy" :disabled="loading" @click="emit('action')">{{ action }}</LpButton>
        </slot>
      </div>
      <LpCollapse v-if="hasMore" v-model:open="moreOpen" class="basis-full">
        <div :id="moreId" :class="ui.more" data-part="more">
          <div class="min-w-0 flex-1 whitespace-pre-wrap [overflow-wrap:anywhere]">
            <slot name="more">{{ more }}</slot>
          </div>
          <LpCopyButton v-if="more" :value="more" size="xs" class="-my-1 shrink-0" />
        </div>
      </LpCollapse>
    </div>
  </div>
</template>

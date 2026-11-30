<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** Wording of LpBanner. */
export type BannerLabels = { dismiss: string }
</script>

<script setup lang="ts">
/*
 * A strip across the top of the app for something everyone on it should
 * know: maintenance tonight, a new version ready, a payment that failed.
 * LpAlert is for a message inside a page; a toast goes away by itself.
 *
 *   <LpBanner id="maint-2026-12-01" tone="warning" title="Maintenance tonight 02:00–03:00" dismissible>
 *     <template #actions><LpButton size="xs" variant="soft">Details</LpButton></template>
 *   </LpBanner>
 *
 * - `dismissible` with an `id` remembers the dismissal (the kit's storage), so
 *   the same banner stays gone; a new id shows again. Without an id it only
 *   hides until reload. `v-model:open` drives it from the app instead.
 * - A status region, so a banner that appears while the page is open is read.
 * - Tones as everywhere: brand (default), success, warning, danger, neutral.
 * - It folds open when it appears and folds shut when dismissed, so the page
 *   under it slides instead of jumping; a dismissible one also dismisses from
 *   its right-click menu.
 */
import { computed } from "vue"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { usePersisted } from "../composables/usePersisted"
import LpCollapse from "./LpCollapse.vue"
import LpContextMenu from "./LpContextMenu.vue"
import LpIcon from "./LpIcon.vue"
import { toneLook } from "./tone"

const props = withDefaults(
  defineProps<{
    /** Remembers a dismissal under this id. */
    id?: string
    title?: string
    description?: string
    tone?: string
    icon?: string
    dismissible?: boolean
    labels?: Partial<BannerLabels>
  }>(),
  { tone: "brand", dismissible: false },
)
const open = defineModel<boolean>("open", { default: true })
const emit = defineEmits<{ (e: "dismiss"): void }>()
const labels = useLabels<BannerLabels>("banner", { dismiss: "Dismiss" }, () => props.labels)

const dismissed = usePersisted<boolean>(() => (props.id ? `lp-banner:${props.id}` : false), false)
const shown = computed(() => open.value && !dismissed.value)
const look = computed(() => toneLook(props.tone, "brand"))
const icon = computed(
  () => props.icon ?? ({ success: "lucide:circle-check", warning: "lucide:triangle-alert", danger: "lucide:octagon-alert" } as Record<string, string>)[props.tone] ?? "lucide:info",
)

function dismiss() {
  if (props.id) dismissed.value = true
  open.value = false
  emit("dismiss")
}

const { class: rootClass, attrs: rest } = useMergedAttrs(() => `flex w-full items-center gap-3 border-b px-4 py-2 text-sm ${look.value.panel}`)
</script>

<template>
  <div role="status" class="contents">
    <LpCollapse :open="shown" fade>
      <LpContextMenu :items="dismissible ? [{ label: labels.dismiss, icon: 'lucide:x', onSelect: dismiss }] : []" :title="title">
        <div v-bind="rest" :class="rootClass" data-lp-banner :data-tone="tone">
          <LpIcon :name="icon" :size="16" class="shrink-0" :class="look.text" />
          <div class="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">
            <span v-if="title" class="font-medium text-ink">{{ title }}</span>
            <span v-if="description || $slots.default" class="text-muted-strong"><slot>{{ description }}</slot></span>
          </div>
          <div v-if="$slots.actions" class="flex shrink-0 items-center gap-2"><slot name="actions" /></div>
          <button
            v-if="dismissible"
            type="button"
            class="grid size-7 shrink-0 place-items-center rounded-control text-muted outline-none transition-colors hover:bg-ink/[0.06] hover:text-ink focus-visible:ring-2 focus-visible:ring-ring"
            :aria-label="labels.dismiss"
            @click="dismiss"
          >
            <LpIcon name="lucide:x" :size="15" />
          </button>
        </div>
      </LpContextMenu>
    </LpCollapse>
  </div>
</template>

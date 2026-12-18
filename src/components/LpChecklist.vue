<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** One step of an LpChecklist. */
export interface ChecklistItem {
  id: string
  label: string
  description?: string
  /** Where doing it happens: the row links there while it is not done. */
  href?: string
  /** The app marks it done itself (the step happened elsewhere); the row is not a checkbox. */
  auto?: boolean
}

/** Wording of LpChecklist. `{done}` and `{total}` are numbers. */
export type ChecklistLabels = {
  progress: string
  complete: string
  /** The link on a step that has somewhere to go. */
  go: string
  /** A step's right-click menu. */
  markDone: string
  markUndone: string
}

/** The checklist's parts, for its `ui` prop, `lpConfig({ ui: { checklist } })` and `[data-part]` CSS. */
export type ChecklistPart = "root" | "header" | "title" | "count" | "progress" | "list" | "item" | "check" | "text" | "label" | "description" | "go"
</script>

<script setup lang="ts">
/*
 * A short list of things to do, ticked off as they are done: getting started
 * with a new server, a release's steps, an account's setup.
 *
 *   <LpChecklist v-model="done" :items="steps" title="Get started" />
 *
 * - `v-model` is the ids done. A row is a checkbox the person ticks, or
 *   `auto` for a step the app marks when it happens elsewhere (the first
 *   deploy). `href` sends the person to do it.
 * - The bar and the count fill as steps are done; a tick draws itself and
 *   the label fades back. When the last one is done the list says so,
 *   `celebrate` bursts confetti from it, and it plays the success sound when
 *   sound is on.
 * - A list of checkboxes to the keyboard and a screen reader (arrow keys, Home
 *   and End move between steps); the progress is a labelled progress bar.
 */
import { useLinkComponent } from "../composables/useLpConfig"
import { resolveLink } from "./link"
import LpProgress from "./LpProgress.vue"
import { computed, nextTick, onMounted, ref, watch } from "vue"
import { confetti } from "../composables/confetti"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useVirtualRows } from "../composables/useVirtualRows"
import { useSound } from "../sound/useSound"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import LpIcon from "./LpIcon.vue"

const linkComponent = useLinkComponent()
const linkOf = (href: string) => resolveLink(linkComponent.value, { href }) ?? { is: "a", props: { href } }
const props = withDefaults(
  defineProps<{
    items: ChecklistItem[]
    title?: string
    /** Confetti from the list when the last step is done. */
    celebrate?: boolean
    labels?: Partial<ChecklistLabels>
    /**
     * Classes for the parts: root (the card), header, title, count (the "2 of
     * 5 done" line), progress (the bar), list, item (one step's row), check
     * (its round tick box), text (the column of label and description), label,
     * description, go (the step's link).
     */
    ui?: UiOverrides<ChecklistPart>
    /**
     * Draw only the steps in view, for a long list, each exactly this tall in
     * px. The list scrolls in its nearest scrolling ancestor (an
     * LpScrollArea, any `overflow: auto` box, the card given a `max-height`
     * and `overflow-y-auto`) or the page. The list is then one Tab stop:
     * arrow keys, Home and End move between steps and bring the next one into
     * view.
     */
    virtualRowHeight?: number
    /** As `virtualRowHeight`, for steps of different heights (a description, a long label): about this tall in px, each drawn step measured. */
    virtualEstimate?: number
    /** Steps drawn beyond each edge of the view. */
    virtualOverscan?: number
  }>(),
  { celebrate: false },
)

const done = defineModel<string[]>({ default: () => [] })
const emit = defineEmits<{ (e: "complete"): void }>()
const labels = useLabels<ChecklistLabels>(
  "checklist",
  { progress: "{done} of {total} done", complete: "All done", go: "Go", markDone: "Mark as done", markUndone: "Mark as not done" },
  () => props.labels,
)
const sound = useSound()

const isDone = (item: ChecklistItem) => done.value.includes(item.id)
const count = computed(() => props.items.filter(isDone).length)
const total = computed(() => props.items.length)
const allDone = computed(() => total.value > 0 && count.value === total.value)

/* Whether the person changed anything here: a list that loads already complete is not a moment. */
let touched = false
function toggle(item: ChecklistItem) {
  if (item.auto) return
  // Read before writing: with a bound v-model the prop catches up only after the parent renders.
  const on = !isDone(item)
  done.value = on ? [...done.value, item.id] : done.value.filter((id) => id !== item.id)
  touched = true
  // The step that completes the list is heard as the list's success (below), not a toggle under it.
  const completes = on && props.items.every((i) => i.id === item.id || isDone(i))
  if (!completes) sound.play(on ? "toggle-on" : "toggle-off")
}

const rowMenu = (item: ChecklistItem): ContextMenuItemDef[] => [
  ...(item.auto ? [] : [{ label: isDone(item) ? labels.value.markUndone : labels.value.markDone, icon: isDone(item) ? "lucide:circle" : "lucide:circle-check", onSelect: () => toggle(item) }]),
  ...(item.href && !isDone(item) ? [{ label: labels.value.go, icon: "lucide:arrow-right", onSelect: () => root.value?.querySelector<HTMLElement>(`[data-go="${CSS.escape(item.id)}"]`)?.click() }] : []),
]

const root = ref<HTMLElement | null>(null)
/* Set a moment after mount: a list whose items and done ids arrive together with the page counts as loaded, not completed. */
let mountedAt = 0
onMounted(() => setTimeout(() => (mountedAt = Date.now()), 600))
watch([allDone, () => props.items.length], ([now, count], [before, countBefore]) => {
  // Completion is celebrated when it happens on screen: a toggle here, or an
  // auto step landing while the list is in use, not when data arrives
  // complete (the items changing with it is a load, unless the person ticked).
  if (!now || before || (!touched && !mountedAt)) return
  if (!touched && count !== countBefore) return
  emit("complete")
  sound.play("success")
  if (props.celebrate && root.value) confetti({ from: root.value, count: 80, spread: 100 })
})

const listEl = ref<HTMLElement | null>(null)
const activeId = ref<string | null>(null)
const virtual = useVirtualRows({
  count: () => props.items.length,
  key: (index) => props.items[index]?.id ?? String(index),
  rowHeight: () => props.virtualRowHeight,
  estimate: () => props.virtualEstimate,
  overscan: () => props.virtualOverscan,
  list: listEl,
  keep: () => (activeId.value === null ? undefined : props.items.findIndex((item) => item.id === activeId.value)),
})
const shown = computed(() => virtual.rows.value.map((i) => ({ item: props.items[i]!, i })))

const tabStop = computed(() => {
  if (!virtual.on.value) return null
  if (activeId.value && props.items.some((item) => item.id === activeId.value)) return activeId.value
  return shown.value[0]?.item.id ?? null
})
const STEP_KEYS: Record<string, (i: number, last: number) => number> = {
  ArrowDown: (i, last) => Math.min(last, i + 1),
  ArrowUp: (i) => Math.max(0, i - 1),
  Home: () => 0,
  End: (_, last) => last,
}
async function onStepKey(event: KeyboardEvent, index: number) {
  const move = STEP_KEYS[event.key]
  if (!move || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  event.preventDefault()
  const target = props.items[move(index, props.items.length - 1)]
  if (!target) return
  activeId.value = target.id
  await virtual.scrollToIndex(props.items.indexOf(target))
  await nextTick()
  root.value?.querySelector<HTMLElement>(`[data-step="${CSS.escape(target.id)}"] [data-part=check]`)?.focus()
}

const ui = useUi<ChecklistPart>(
  "checklist",
  () => ({
    root: "flex w-full flex-col gap-3 rounded-card border border-line bg-surface-raised p-4",
    header: "flex flex-col gap-2",
    title: "text-sm font-semibold text-ink",
    count: "text-xs tabular-nums text-muted",
    progress: "",
    list: "flex flex-col gap-1",
    item: "group/step flex items-start gap-3 rounded-control px-1 py-1.5",
    check:
      "mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2 outline-none transition-[background-color,border-color,scale] duration-[var(--duration-medium)] ease-[var(--ease-settle)] focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none",
    text: "min-w-0 flex-1",
    label: "text-sm transition-[color,opacity] duration-[var(--duration-medium)]",
    description: "mt-0.5 text-xs text-muted",
    go: "inline-flex shrink-0 items-center gap-1 rounded-control px-2 py-1 text-xs font-medium text-brand outline-none transition-colors hover:bg-brand-soft focus-visible:ring-2 focus-visible:ring-ring",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <section ref="root" data-part="root" v-bind="rest" :class="rootClass" :aria-label="title" data-lp-checklist :data-complete="allDone ? '' : undefined">
    <header :class="ui.header" data-part="header">
      <div class="flex items-baseline justify-between gap-3">
        <h3 v-if="title" :class="ui.title" data-part="title">{{ title }}</h3>
        <span :class="ui.count" data-part="count">
          <Transition
            mode="out-in"
            enter-active-class="transition-[opacity,translate] duration-[var(--duration-fast)] ease-[var(--ease-emphasized)] motion-reduce:transition-none"
            enter-from-class="opacity-0 translate-y-1"
            leave-active-class="transition-opacity duration-[var(--duration-fast)]"
            leave-to-class="opacity-0"
          >
            <span v-if="allDone" key="all" class="font-medium text-action">{{ labels.complete }}</span>
            <span v-else :key="count">{{ labels.progress.replace("{done}", String(count)).replace("{total}", String(total)) }}</span>
          </Transition>
        </span>
      </div>
      <LpProgress
        :class="ui.progress"
        data-part="progress"
        :value="count"
        :max="Math.max(total, 1)"
        :tone="allDone ? 'success' : 'brand'"
        :aria-label="labels.progress.replace('{done}', String(count)).replace('{total}', String(total))"
      />
    </header>
    <ul ref="listEl" :class="ui.list" data-part="list">
      <li v-if="virtual.range.value.before" role="presentation" aria-hidden="true" :style="{ height: `${virtual.range.value.before}px` }" />
      <LpContextMenu v-for="{ item, i } in shown" :key="item.id" :items="rowMenu(item)" :title="item.label">
      <li
        :class="ui.item"
        data-part="item"
        :data-step="item.id"
        :data-done="isDone(item) ? '' : undefined"
        v-bind="virtual.on.value ? virtual.rowAttrs(i) : undefined"
        :aria-setsize="virtual.on.value ? items.length : undefined"
        :aria-posinset="virtual.on.value ? i + 1 : undefined"
      >
        <button
          type="button"
          role="checkbox"
          :tabindex="tabStop === null ? undefined : tabStop === item.id ? 0 : -1"
          :aria-checked="isDone(item) ? 'true' : 'false'"
          :aria-label="item.label"
          :aria-disabled="item.auto ? 'true' : undefined"
          data-part="check"
          :class="[ui.check, isDone(item) ? 'scale-100 border-action bg-action text-ink-inverse' : 'border-line-strong hover:border-brand', item.auto ? 'cursor-default' : 'active:scale-90']"
          @click="toggle(item)"
          @focus="activeId = item.id"
          @keydown="onStepKey($event, i)"
        >
          <!-- The tick draws itself: a stroke that runs along its own length. -->
          <svg viewBox="0 0 16 16" class="size-3" aria-hidden="true">
            <path
              d="M3.5 8.5l3 3 6-7"
              fill="none"
              stroke="currentColor"
              stroke-width="2.2"
              stroke-linecap="round"
              stroke-linejoin="round"
              pathLength="1"
              class="transition-[stroke-dashoffset] duration-[var(--duration-slow)] ease-[var(--ease-emphasized)] [stroke-dasharray:1] motion-reduce:transition-none"
              :style="{ strokeDashoffset: isDone(item) ? 0 : 1 }"
            />
          </svg>
        </button>
        <div :class="ui.text" data-part="text">
          <p
            :class="[ui.label, isDone(item) ? 'text-muted line-through decoration-muted/50' : 'text-ink']"
            data-part="label"
          >
            <slot name="label" :item="item" :done="isDone(item)">{{ item.label }}</slot>
          </p>
          <p v-if="item.description && !isDone(item)" :class="ui.description" data-part="description">{{ item.description }}</p>
        </div>
        <!-- Through the app's router when it has one, as LpLink does; the menu's "Go" presses this. -->
        <component
          :is="linkOf(item.href).is"
          v-if="item.href && !isDone(item)"
          v-bind="linkOf(item.href).props"
          :data-go="item.id"
          :class="ui.go"
          data-part="go"
        >
          {{ labels.go }} <LpIcon name="lucide:arrow-right" :size="12" class="rtl:-scale-x-100" />
        </component>
      </li>
      </LpContextMenu>
      <li v-if="virtual.range.value.after" role="presentation" aria-hidden="true" :style="{ height: `${virtual.range.value.after}px` }" />
    </ul>
  </section>
</template>

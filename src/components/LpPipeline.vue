<script lang="ts">
// The consumer's `class` is merged into the root's own (below) rather than
// appended to it, so opt out of the automatic pass-through that would add it
// a second time, unmerged.
export default { inheritAttrs: false }

/** The pipeline's parts, for its `ui` prop, `lpConfig({ ui: { pipeline } })` and `[data-part]` CSS. */
export type PipelinePart =
  | "root" | "step" | "rail" | "mark" | "connector" | "trigger" | "body" | "row" | "text"
  | "label" | "description" | "meta" | "progress" | "chevron" | "detail" | "nested"
</script>

<script setup lang="ts">
/*
 * A run of jobs and the state each one is in: a deploy, a CI workflow, a
 * server being provisioned.
 *
 * Not a wizard. LpStepper answers "where am I in a form", with one current
 * step and everything before it done; here every step has its own state —
 * three can pass, one fail and the rest never run — and the viewer is
 * watching rather than driving. So the pieces are the ones a process monitor
 * needs: a glyph per state (LpStepMark), how long each job took (ticking
 * while it runs, from `startedAt`, without the app re-sending it), the line
 * between steps filled up to where the run got and broken where it stopped,
 * and a step's inside (its sub-jobs, its log) folded under it.
 *
 *   <LpPipeline :steps="run.jobs" follow />
 *   <LpPipeline :steps="stages" orientation="horizontal" compact />
 *
 * Each change of state is announced politely ("Deploy: failed"), so a screen
 * reader user learns about the run the way a sighted one glances at it.
 */
import LpLiveRegion from "./LpLiveRegion.vue"
import { useAnnounce } from "../composables/useAnnounce"
import { computed, nextTick, ref, useId, useSlots, watch } from "vue"
import { LazyMenu, MENU_FOCUS_RING, useMenuHost } from "../composables/menuHost"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { joinMenus } from "./menuText"
import { resolveRowMenu, type TableRowMenuResult } from "./tableRowMenu"
import { prefersReducedMotion } from "../composables/easing"
import { isElement } from "../composables/useView"
import { devWarn } from "../composables/devWarn"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useScrollStrip } from "../composables/useScrollStrip"
import { useNow } from "../composables/useNow"
import LpCollapse from "./LpCollapse.vue"
import LpIcon from "./LpIcon.vue"
import LpRollingText from "./LpRollingText.vue"
import LpShift from "./LpShift.vue"
import LpStepMark from "./LpStepMark.vue"
import LpTooltip from "./LpTooltip.vue"
import StepConnector from "./StepConnector.vue"
import {
  childProgress,
  connectorFilled,
  currentStepIndex,
  stepElapsed,
  duplicateStepKeys,
  stepKey,
  type PipelineStep,
  type StepStatus,
} from "./pipeline"
import { DEFAULT_UNIT_LABELS, formatElapsed, toEpoch, type TimeUnitLabels } from "./timeSpan"
import { TONES } from "./tone"

export type PipelineLabels = Record<StepStatus, string> & {
  showDetails: string
  hideDetails: string
}

const props = withDefaults(
  defineProps<{
    steps: PipelineStep[]
    /**
     * `vertical` (default) is the job list: room for descriptions, durations
     * and folded sub-steps. `horizontal` is the strip across a card or a
     * header, where the run is read at a glance: a step's description goes
     * under its state, wrapped in a narrow column.
     */
    orientation?: "horizontal" | "vertical"
    /**
     * Smaller marks, no descriptions. Horizontal and compact is marks and
     * lines only, each step named in a tooltip — a run in a table cell.
     */
    compact?: boolean
    /** Number the pending marks, for a run whose order is part of its meaning. */
    numbered?: boolean
    /**
     * Keep the current step (see `currentStepIndex`) scrolled into view as the
     * run advances: a long job list, or a horizontal strip wider than its box.
     * It moves only when the current step changes, so a status update inside a
     * step leaves the reader's scroll alone.
     */
    follow?: boolean
    /**
     * Open a step on its own when it starts running or fails, if it has
     * something inside, and fold it again when it passes. That is the step the
     * viewer would open next anyway; a step the viewer opened stays open.
     */
    autoExpand?: boolean
    /** Announce status changes to screen readers. A nested pipeline turns it off so its parent speaks once. */
    announce?: boolean
    labels?: Partial<PipelineLabels>
    /**
     * Classes per part: root (the list), step (each job), rail (the vertical
     * column of mark and line), mark (the status glyph), connector (the line
     * to the next job), trigger (a compact mark's focusable box), body (a
     * vertical job's column), row (its clickable line), text (the words'
     * column), label, description, meta (elapsed time and progress), progress,
     * chevron (the fold arrow), detail (the folded-open box), nested (a
     * sub-pipeline inside it).
     */
    ui?: UiOverrides<PipelinePart>
    /**
     * Right-click menu on a job (or Shift+F10 on it, focused): Retry and Open
     * logs when listened to, Copy name, Copy ID (its `key`), then the job's
     * `jobMenu` and the pipeline's `menuItems`, headed by the job's name and
     * state. Default on; false leaves the browser's own.
     */
    menu?: boolean
    /** The app's actions for every job, at the end. */
    menuItems?: ContextMenuItemDef[]
    /** A job's own actions (and heading), asked when its menu opens: items, or `{ title, subtitle, items }`. */
    jobMenu?: (step: PipelineStep, index: number) => TableRowMenuResult
    /** Listening offers Retry on a job that failed, was cancelled or skipped (a prop, so the pipeline can tell someone listens). */
    onRetry?: (step: PipelineStep, index: number) => void
    /** Listening offers Open logs on a job that has started. */
    onOpenLogs?: (step: PipelineStep, index: number) => void
  }>(),
  { orientation: "vertical", autoExpand: true, announce: true, menu: true },
)

/** Keys of the open steps. Works uncontrolled; bind it to keep it in the app. */
const expanded = defineModel<string[]>("expanded", { default: () => [] })

defineSlots<{
  /** Inside an expanded step, under its sub-steps: a log tail, a link to the run, an error. */
  detail?: (props: { step: PipelineStep; index: number }) => unknown
}>()

const text = useLabels<PipelineLabels>(
  "pipeline",
  {
    pending: "Pending",
    running: "Running",
    success: "Passed",
    failed: "Failed",
    skipped: "Skipped",
    cancelled: "Cancelled",
    showDetails: "Show details",
    hideDetails: "Hide details",
  },
  () => props.labels,
)
const units = useLabels<TimeUnitLabels>("time", DEFAULT_UNIT_LABELS)

const slots = useSlots()
const vertical = computed(() => props.orientation === "vertical")
const markSize = computed(() => (props.compact ? "sm" : "md"))

/* The clock only runs while a step is running on its own timestamps. */
const ticking = computed(() =>
  props.steps.some((s) => s.status === "running" && s.duration === undefined && !Number.isNaN(toEpoch(s.startedAt))),
)
const now = useNow(ticking)

const elapsed = (step: PipelineStep) => {
  const ms = stepElapsed(step, now.value)
  return ms === null ? "" : formatElapsed(ms, units.value)
}

const progressText = (step: PipelineStep) => {
  const p = childProgress(step)
  return p ? `${p.done}/${p.total}` : ""
}

/* A job that has not started has no log yet; its sub-steps are still worth a look. */
const expandable = (step: PipelineStep) =>
  vertical.value && (!!step.steps?.length || (!!slots.detail && step.status !== "pending"))
const isOpen = (step: PipelineStep, i: number) => expanded.value.includes(stepKey(step, i))

function toggle(step: PipelineStep, i: number) {
  const key = stepKey(step, i)
  // Touched by the viewer: theirs now, not the pipeline's to fold away.
  autoOpened.delete(key)
  expanded.value = isOpen(step, i) ? expanded.value.filter((k) => k !== key) : [...expanded.value, key]
}

/*
 * The fill of the line leaving a step: travelled in the colour of what
 * happened (passed, skipped), flowing while the step runs, empty where the
 * run stopped or has not reached.
 */
const FILL: Partial<Record<StepStatus, string>> = {
  success: TONES.success.bg,
  skipped: "bg-line-strong",
}

const statusText = (step: PipelineStep) => {
  const time = elapsed(step)
  return time ? `${text.value[step.status]}, ${time}` : text.value[step.status]
}

/* ── Announcements and auto-expansion: both react to a step CHANGING state. */
const announcement = useAnnounce()
let seen = new Map<string, StepStatus>()
/* Steps the pipeline opened itself — the only ones it may close again. */
const autoOpened = new Set<string>()
const warnedKeys = new Set<string>()

watch(
  () => props.steps.map((s, i) => [stepKey(s, i), s.status] as const),
  (pairs, old) => {
    const next = new Map(pairs)
    const repeated = duplicateStepKeys(props.steps).filter((key) => !warnedKeys.has(key))
    if (repeated.length) {
      repeated.forEach((key) => warnedKeys.add(key))
      devWarn(`LpPipeline: step keys must be unique, repeated: ${repeated.join(", ")}`)
    }
    if (old) {
      const opened: string[] = []
      const closed: string[] = []
      const said: string[] = []
      props.steps.forEach((step, i) => {
        const key = stepKey(step, i)
        const before = seen.get(key)
        if (before === undefined || before === step.status) return
        said.push(`${step.label}: ${text.value[step.status]}`)
        if (!props.autoExpand) return
        if ((step.status === "running" || step.status === "failed") && expandable(step)) opened.push(key)
        else if (connectorFilled(step.status) && autoOpened.has(key)) closed.push(key)
      })
      if (said.length && props.announce) announcement.say(said.join(". "))
      const fresh = opened.filter((k) => !expanded.value.includes(k))
      fresh.forEach((k) => autoOpened.add(k))
      closed.forEach((k) => autoOpened.delete(k))
      if (fresh.length || closed.length) {
        expanded.value = [...expanded.value.filter((k) => !closed.includes(k)), ...fresh]
      }
    }
    seen = next
    // A step that left the run will never pass to be folded again.
    for (const key of autoOpened) if (!next.has(key)) autoOpened.delete(key)
  },
  { immediate: true },
)

/* ── Following the current step. */
const uid = useId()
const items: Array<Element | null> = []
const bindItem = (i: number) => (el: unknown) => { items[i] = isElement(el) ? el : null }
const current = computed(() => currentStepIndex(props.steps))

watch(current, async (i) => {
  if (!props.follow || i < 0) return
  await nextTick()
  items[i]?.scrollIntoView({
    block: "nearest",
    inline: "center",
    behavior: prefersReducedMotion() ? "auto" : "smooth",
  })
})

const ui = useUi<PipelinePart>(
  "pipeline",
  () => ({
    root: vertical.value
      ? "flex w-full min-w-0 flex-col"
      : `flex w-full min-w-0 items-start overflow-x-auto ${props.compact ? "gap-1.5 py-1" : "gap-3 pb-1"}`,
    step: vertical.value
      ? "grid grid-cols-[auto_minmax(0,1fr)] gap-x-3"
      : "flex min-w-0 flex-1 items-start last:flex-none " + (props.compact ? "min-w-6 gap-1.5" : props.steps.some((s) => s.description) ? "min-w-40 gap-3" : "min-w-28 gap-3"),
    rail: "flex flex-col items-center",
    mark: vertical.value ? (props.compact ? "mt-0.5" : "mt-px") : "",
    connector: vertical.value ? "my-1 min-h-3" : `min-w-4 self-start ${props.compact ? "mt-[7px]" : "mt-[11px]"}`,
    trigger: "inline-flex rounded-pill focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
    body: "min-w-0",
    row: "group/row flex w-full min-w-0 items-start gap-2 rounded-control text-left",
    text: vertical.value ? "flex min-w-0 flex-1 flex-col" : "flex min-w-0 shrink flex-col",
    label: vertical.value
      ? `[overflow-wrap:anywhere] transition-colors duration-(--duration-medium) ${props.compact ? "text-xs" : "text-sm"}`
      : "text-sm [overflow-wrap:anywhere] transition-colors duration-(--duration-medium)",
    description: `text-xs text-muted [overflow-wrap:anywhere] ${vertical.value ? "" : "mt-0.5 max-w-56"}`,
    meta: vertical.value
      ? "flex shrink-0 items-center gap-2 font-mono text-xs tabular-nums"
      : "flex h-4 items-center gap-1.5 font-mono text-[11px] tabular-nums",
    progress: vertical.value ? "text-muted" : "",
    chevron: "text-muted transition-transform duration-(--duration-medium) ease-(--ease-emphasized) motion-reduce:transition-none",
    detail: "flex flex-col gap-2 pt-2",
    nested: "rounded-card border border-line bg-surface-soft/40 px-3 py-2",
  }),
  () => props.ui,
)
/*
 * A strip wider than its box: the edge with more steps past it fades, and a
 * focused step comes into view clear of that fade. The wheel stays the page's.
 */
const list = ref<HTMLElement | null>(null)
const strip = useScrollStrip(() => (vertical.value ? null : list.value), { wheel: false, drag: false })

const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)

/* ── A job's right-click menu, built when it opens for the job it landed on. */
const host = useMenuHost<number>(
  (event) => {
    const li = (event.target as Element | null)?.closest?.("[data-lp-step]")
    // Over the list's gaps, nothing: the browser's own menu.
    return li ? Number(li.getAttribute("data-lp-step")) : false
  },
  (b, i) => {
    const step = props.steps[i]
    if (!step) return null
    const t = b.labels.value
    const app = resolveRowMenu(props.jobMenu?.(step, i))
    const actions: ContextMenuItemDef[] = []
    if (props.onRetry && (step.status === "failed" || step.status === "cancelled" || step.status === "skipped")) {
      actions.push({ label: t.retry, icon: "lucide:rotate-ccw", onSelect: () => props.onRetry?.(step, i) })
    }
    if (props.onOpenLogs && step.status !== "pending") {
      actions.push({ label: t.openLogs, icon: "lucide:scroll-text", onSelect: () => props.onOpenLogs?.(step, i) })
    }
    return {
      title: app.title ?? step.label,
      subtitle: app.subtitle ?? statusText(step),
      icon: app.icon,
      image: app.image,
      items: joinMenus(
        actions,
        [b.copyItem(step.label, t.copyName), ...(step.key ? [b.copyItem(step.key, t.copyId)] : [])],
        app.items,
        props.menuItems,
      ),
    }
  },
  { enabled: () => props.menu },
)
</script>

<template>
  <div class="contents">
    <ol
      ref="list"
      :class="[rootClass, !vertical && 'lp-strip-fade']"
      v-bind="rest"
      :data-lp-more-start="strip.overflowing.value && !strip.atStart.value ? '' : undefined"
      :data-lp-more-end="strip.overflowing.value && !strip.atEnd.value ? '' : undefined"
      :data-lp-menu-host="menu ? '' : undefined"
      data-lp-pipeline
      data-part="root"
      @contextmenu="host.onContextMenu"
    >
      <li
        v-for="(step, i) in steps"
        :key="stepKey(step, i)"
        :ref="bindItem(i)"
        :data-lp-step="i"
        :aria-current="i === current ? 'step' : undefined"
        :class="ui.step"
        data-part="step"
      >
        <!-- ── Vertical: mark and line in a rail, the job beside it. -->
        <template v-if="vertical">
          <div :class="ui.rail" data-part="rail">
            <LpStepMark
              :status="step.status"
              :size="markSize"
              :number="numbered ? i + 1 : undefined"
              :icon="step.icon"
              :class="ui.mark"
              data-part="mark"
            />
            <StepConnector
              v-if="i < steps.length - 1"
              orientation="vertical"
              :filled="connectorFilled(step.status)"
              :fill="FILL[step.status] ?? TONES.success.bg"
              :flowing="step.status === 'running'"
              :class="ui.connector"
              data-part="connector"
            />
          </div>

          <div :class="[ui.body, i < steps.length - 1 ? (compact ? 'pb-2' : 'pb-4') : '']" data-part="body">
            <component
              :is="expandable(step) ? 'button' : 'div'"
              :type="expandable(step) ? 'button' : undefined"
              :aria-expanded="expandable(step) ? isOpen(step, i) : undefined"
              :aria-controls="expandable(step) ? `${uid}-${i}` : undefined"
              :tabindex="!expandable(step) && menu ? 0 : undefined"
              data-part="row"
              :class="[ui.row, expandable(step) && '-mx-1.5 -my-0.5 w-[calc(100%+0.75rem)] px-1.5 py-0.5 transition-colors duration-(--duration-fast) hover:bg-surface-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none', !expandable(step) && menu && MENU_FOCUS_RING]"
              @click="expandable(step) && toggle(step, i)"
            >
              <span :class="ui.text" data-part="text">
                <span
                  data-part="label"
                  :class="[ui.label, step.status === 'pending' || step.status === 'skipped' ? 'text-muted' : 'text-ink', step.status === 'running' && 'font-medium']"
                >
                  {{ step.label }}
                  <span class="sr-only">({{ statusText(step) }})</span>
                </span>
                <span v-if="step.description && !compact" :class="ui.description" data-part="description">{{ step.description }}</span>
              </span>
              <span
                :class="[ui.meta, step.status === 'failed' ? TONES.danger.text : 'text-muted']"
                aria-hidden="true"
                data-part="meta"
              >
                <span v-if="progressText(step)" :class="ui.progress" data-part="progress">{{ progressText(step) }}</span>
                <LpShift axis="width">
                  <LpRollingText v-if="elapsed(step)" :value="elapsed(step)" align="end" :duration="200" />
                </LpShift>
                <LpIcon
                  v-if="expandable(step)"
                  name="lucide:chevron-down"
                  :size="14"
                  :class="[ui.chevron, isOpen(step, i) && 'rotate-180']"
                  data-part="chevron"
                />
              </span>
            </component>

            <LpCollapse :open="expandable(step) && isOpen(step, i)">
              <div :id="`${uid}-${i}`" :class="ui.detail" data-part="detail">
                <LpPipeline
                  v-if="step.steps?.length"
                  :steps="step.steps"
                  compact
                  :announce="false"
                  :auto-expand="false"
                  :menu="menu"
                  :labels="labels"
                  :ui="$props.ui"
                  :class="ui.nested"
                  data-part="nested"
                />
                <slot name="detail" :step="step" :index="i" />
              </div>
            </LpCollapse>
          </div>
        </template>

        <!-- ── Horizontal: mark, words, then the line to the next step. -->
        <template v-else>
          <LpTooltip v-if="compact" :content="`${step.label}: ${statusText(step)}`">
            <span
              tabindex="0"
              :class="ui.trigger"
              data-part="trigger"
            >
              <LpStepMark
                :status="step.status"
                size="sm"
                :number="numbered ? i + 1 : undefined"
                :icon="step.icon"
                data-part="mark"
              />
              <span class="sr-only">{{ step.label }} ({{ statusText(step) }})</span>
            </span>
          </LpTooltip>
          <template v-else>
            <LpStepMark
              :status="step.status"
              :size="markSize"
              :number="numbered ? i + 1 : undefined"
              :icon="step.icon"
              data-part="mark"
            />
            <span :class="[ui.text, menu && MENU_FOCUS_RING]" :tabindex="menu ? 0 : undefined" data-part="text">
              <span
                data-part="label"
                :class="[ui.label, step.status === 'pending' || step.status === 'skipped' ? 'text-muted' : 'text-ink', step.status === 'running' && 'font-medium']"
              >
                {{ step.label }}
                <span class="sr-only">({{ statusText(step) }})</span>
              </span>
              <span
                :class="[ui.meta, step.status === 'failed' ? TONES.danger.text : 'text-muted']"
                aria-hidden="true"
                data-part="meta"
              >
                <LpShift axis="width">
                  <LpRollingText :value="elapsed(step) || text[step.status]" align="start" :duration="200" />
                </LpShift>
                <span v-if="progressText(step)" :class="ui.progress || undefined" data-part="progress">· {{ progressText(step) }}</span>
              </span>
              <span v-if="step.description" :class="ui.description" data-part="description">{{ step.description }}</span>
            </span>
          </template>
          <StepConnector
            v-if="i < steps.length - 1"
            :filled="connectorFilled(step.status)"
            :fill="FILL[step.status] ?? TONES.success.bg"
            :flowing="step.status === 'running'"
            :class="ui.connector"
            data-part="connector"
          />
        </template>
      </li>
    </ol>
    <LpLiveRegion v-if="announce" :text="announcement.text" />
    <LazyMenu v-if="host.wanted.value" v-bind="host.props" />
  </div>
</template>


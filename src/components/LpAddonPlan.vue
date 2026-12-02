<script lang="ts">
/** The plan's parts, for its `ui` prop, `lpConfig({ ui: { addonPlan } })` and `[data-part]` CSS. */
export type AddonPlanPart = "root" | "group" | "item" | "alerts" | "summary"
</script>

<script setup lang="ts">
/*
 * The install plan, a basket: what was picked, what comes with it as
 * dependencies, how big it all is, and what stands in the way (a conflict, a
 * dependency no catalogue has, a file its author blocks) as alerts naming the
 * add-ons and the reason the backend gave.
 *
 *   <LpAddonPlan :plan="plan" @remove="unpick">
 *     <template #actions><LpButton variant="action" :disabled="!!problems">Install</LpButton></template>
 *   </LpAddonPlan>
 *
 * A picked add-on can be removed (its ✕, Delete on the focused row, or the
 * right-click menu): that is a `remove` event, and the app asks the backend
 * for the new plan. A dependency cannot be removed by itself; it goes when
 * what needs it goes. Rows grow in and shrink out as the plan changes (not
 * under reduced motion). `compact` tightens it for a sidebar.
 */
import { computed } from "vue"
import { LazyMenu, useMenuHost } from "../composables/menuHost"
import { useLabels } from "../composables/useLpConfig"
import { useLocale } from "../composables/useLocale"
import { useUi, type UiOverrides } from "../composables/useUi"
import { isHTMLElement } from "../composables/useView"
import {
  ADDON_LABELS,
  addonPlanName,
  addonVersionKey,
  groupAddonPlan,
  type AddonLabels,
  type AddonPlan,
  type AddonPlanItem,
  type AddonRef,
  type AddonVersionRef,
} from "./addons"
import { formatBytes } from "./format"
import LpAlert from "./LpAlert.vue"
import LpBadge from "./LpBadge.vue"
import LpEmptyState from "./LpEmptyState.vue"
import LpIcon from "./LpIcon.vue"
import LpSkeleton from "./LpSkeleton.vue"
import LpTooltip from "./LpTooltip.vue"
import { fillLabel } from "./menuText"

const props = withDefaults(
  defineProps<{
    plan?: AddonPlan | null
    /** The plan is being worked out again: the rows dim. */
    loading?: boolean
    /** Tighter, for a sidebar. */
    compact?: boolean
    /** Names for refs the plan's items do not cover (a blocked project): usually the hits shown. */
    nameOf?: (ref: AddonRef) => string | undefined
    labels?: Partial<AddonLabels>
    /** Classes for the parts: root, group, item, alerts, summary. */
    ui?: UiOverrides<AddonPlanPart>
  }>(),
  { plan: null },
)

const emit = defineEmits<{
  /** Take a picked add-on out of the plan. */
  (e: "remove", ref: AddonVersionRef): void
}>()

defineSlots<{
  /** Under the summary: the app's Install button and the like. */
  actions?(props: { problems: number; empty: boolean }): unknown
  /** Replaces the empty state. */
  empty?(): unknown
}>()

const l = useLabels("addons", ADDON_LABELS as AddonLabels, () => props.labels)
const locale = useLocale()
const groups = computed(() => groupAddonPlan(props.plan))
const empty = computed(() => !props.plan?.items.length)
const name = (ref: AddonRef | AddonVersionRef) => addonPlanName(props.plan, ref, props.nameOf)
const size = (bytes: number | undefined) => (bytes === undefined ? "" : formatBytes(bytes, locale.value))
const totalText = computed(() => {
  const total = groups.value.totalSize
  if (total === undefined) return ""
  return fillLabel(groups.value.partialSize ? l.value.totalAtLeast : l.value.total, { size: size(total) })
})
const summary = computed(() =>
  fillLabel(l.value.summary, { selected: groups.value.selected.length, dependencies: groups.value.dependencies.length }),
)

function remove(item: AddonPlanItem) {
  if (item.reason === "selected") emit("remove", item.ref)
}

/* Delete or Backspace on a focused picked row removes it; ↑ ↓ move between rows. */
function onKeydown(event: KeyboardEvent) {
  const target = event.target
  if (!isHTMLElement(target) || !target.matches("[data-lp-plan-item]")) return
  const rows = [...(target.closest("[data-lp-addon-plan]")?.querySelectorAll<HTMLElement>("[data-lp-plan-item]") ?? [])]
  const at = rows.indexOf(target)
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault()
    rows[Math.max(0, Math.min(rows.length - 1, at + (event.key === "ArrowDown" ? 1 : -1)))]?.focus()
    return
  }
  if (event.key !== "Delete" && event.key !== "Backspace") return
  const item = itemOf(target)
  if (!item || item.reason !== "selected") return
  event.preventDefault()
  ;(rows[at + 1] ?? rows[at - 1])?.focus()
  remove(item)
}

const itemOf = (el: Element) => props.plan?.items.find((i) => addonVersionKey(i.ref) === (el as HTMLElement).dataset.lpPlanItem)

const menu = useMenuHost(
  (event) => {
    const row = isHTMLElement(event.target) ? event.target.closest("[data-lp-plan-item]") : null
    return row ? itemOf(row) : null
  },
  (b, item) => ({
    title: item.name,
    subtitle: item.reason === "selected" ? l.value.selected : l.value.dependency,
    items: [
      {
        label: l.value.remove,
        icon: "lucide:minus",
        danger: true,
        disabled: item.reason !== "selected",
        disabledReason: item.reason === "selected" ? undefined : l.value.dependencyHint,
        shortcut: "Delete",
        onSelect: () => remove(item),
      },
      b.copyItem(item.name, l.value.copyName),
    ],
  }),
)

const ui = useUi<AddonPlanPart>(
  "addonPlan",
  () => ({
    root: ["flex min-w-0 flex-col", props.compact ? "gap-2 text-xs" : "gap-3 text-sm"].join(" "),
    group: "flex flex-col gap-0.5",
    item: [
      "lp-plan-item group/item flex min-w-0 items-center gap-2 rounded-control outline-none",
      "transition-colors duration-fast motion-reduce:transition-none hover:bg-surface-soft focus-visible:ring-2 focus-visible:ring-ring",
      props.compact ? "px-1.5 py-1" : "px-2 py-1.5",
    ].join(" "),
    alerts: "flex flex-col gap-2",
    summary: "flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2 text-xs text-muted",
  }),
  () => props.ui,
)
</script>

<template>
  <section
    :class="ui.root"
    data-lp-addon-plan
    :data-compact="compact ? '' : undefined"
    :aria-label="l.plan"
    :aria-busy="loading ? 'true' : undefined"
    @keydown="onKeydown"
    @contextmenu="menu.onContextMenu"
  >
    <template v-if="empty && loading">
      <div class="space-y-2" aria-hidden="true"><LpSkeleton v-for="n in 3" :key="n" class="h-7 w-full" /></div>
    </template>
    <div v-else-if="empty" data-part="empty">
      <slot name="empty">
        <LpEmptyState :compact="compact" icon="lucide:package" :title="l.planEmpty" :description="compact ? undefined : l.planEmptyHint" />
      </slot>
    </div>

    <template v-else>
      <div v-if="groups.problems" :class="ui.alerts" data-part="alerts">
        <LpAlert v-if="plan!.conflicts.length" variant="danger" :title="l.conflicts" :live="false">
          <ul class="list-none space-y-0.5 p-0">
            <li v-for="(c, i) in plan!.conflicts" :key="i">
              <b class="font-medium">{{ fillLabel(l.conflict, { a: name(c.a), b: name(c.b) }) }}</b>: {{ c.reason }}
            </li>
          </ul>
        </LpAlert>
        <LpAlert v-if="plan!.unsatisfied.length" variant="warning" :title="l.unsatisfied" :live="false">
          <ul class="list-none space-y-0.5 p-0">
            <li v-for="(u, i) in plan!.unsatisfied" :key="i"><b class="font-medium">{{ name(u.ref) }}</b>: {{ u.reason }}</li>
          </ul>
        </LpAlert>
        <LpAlert v-if="plan!.blocked.length" variant="danger" :title="l.blockedGroup" :live="false">
          <ul class="list-none space-y-0.5 p-0">
            <li v-for="(x, i) in plan!.blocked" :key="i"><b class="font-medium">{{ name(x.ref) }}</b>: {{ x.reason }}</li>
          </ul>
        </LpAlert>
      </div>

      <div
        v-for="group in (['selected', 'dependencies'] as const)"
        v-show="groups[group].length"
        :key="group"
        :class="[ui.group, loading ? 'opacity-60' : '', 'transition-opacity duration-fast motion-reduce:transition-none']"
        data-part="group"
      >
        <h3 class="px-1 text-[11px] font-medium uppercase tracking-wide text-muted">
          {{ group === "selected" ? l.selected : l.dependenciesGroup }} · {{ groups[group].length }}
        </h3>
        <TransitionGroup tag="ul" name="lp-plan" class="relative m-0 flex list-none flex-col p-0">
          <li
            v-for="item in groups[group]"
            :key="addonVersionKey(item.ref)"
            :class="ui.item"
            data-part="item"
            :data-lp-plan-item="addonVersionKey(item.ref)"
            :data-reason="item.reason"
            tabindex="0"
          >
            <LpIcon :name="item.reason === 'selected' ? 'lucide:package' : 'lucide:git-branch'" :size="14" class="shrink-0 text-muted" />
            <span class="min-w-0 flex-1 truncate text-ink">{{ item.name }}</span>
            <LpBadge v-if="!compact" size="sm" tone="neutral" :menu="false">{{ item.kind }}</LpBadge>
            <span v-if="item.size !== undefined" class="shrink-0 text-xs text-muted tabular-nums">{{ size(item.size) }}</span>
            <LpTooltip v-if="item.reason === 'selected'" :content="l.remove" label>
              <button
                type="button"
                tabindex="-1"
                class="grid size-6 shrink-0 place-items-center rounded-inner text-muted outline-none transition-colors duration-fast hover:bg-danger/10 hover:text-danger focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
                data-lp-plan-remove
                @click="remove(item)"
              >
                <LpIcon name="lucide:x" :size="13" />
              </button>
            </LpTooltip>
            <LpTooltip v-else :content="l.dependencyHint">
              <span class="grid size-6 shrink-0 place-items-center text-muted"><LpIcon name="lucide:info" :size="13" /></span>
            </LpTooltip>
          </li>
        </TransitionGroup>
      </div>
    </template>

    <div v-if="!empty || $slots.actions" :class="ui.summary" data-part="summary">
      <span v-if="!empty" aria-live="polite">{{ summary }}<template v-if="totalText"> · {{ totalText }}</template></span>
      <slot name="actions" :problems="groups.problems" :empty="empty" />
    </div>
    <LazyMenu v-if="menu.wanted.value" v-bind="menu.props" />
  </section>
</template>

<style>
/* Rows grow in and shrink out on the motion tokens; nothing moves under reduced motion. */
.lp-plan-enter-active,
.lp-plan-leave-active {
  transition:
    opacity var(--duration-medium) var(--ease-emphasized),
    grid-template-rows var(--duration-medium) var(--ease-emphasized),
    max-height var(--duration-medium) var(--ease-emphasized),
    padding var(--duration-medium) var(--ease-emphasized),
    transform var(--duration-medium) var(--ease-emphasized);
  overflow: hidden;
}
.lp-plan-enter-from,
.lp-plan-leave-to {
  opacity: 0;
  max-height: 0;
  padding-block: 0;
  transform: translateX(-6px);
}
.lp-plan-enter-to,
.lp-plan-leave-from {
  max-height: 3rem;
}
.lp-plan-move {
  transition: transform var(--duration-medium) var(--ease-emphasized);
}
@media (prefers-reduced-motion: reduce) {
  .lp-plan-enter-active,
  .lp-plan-leave-active,
  .lp-plan-move {
    transition: none;
  }
}
</style>

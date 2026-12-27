<script lang="ts">
// The consumer's class merges with the root's own.
export default { inheritAttrs: false }
</script>

<script setup lang="ts">
/*
 * A list of LpObjectRow (or LpPersonRow) rows to pick one from: a server for
 * a job, a person to hand a case to, a plan. The group is a radio group and
 * each row with an `option` one of its radios, so a screen reader hears "radio,
 * 2 of 5, checked", the list is one Tab stop, and Up and Down (Left and Right
 * too, Home and End) move the choice from row to row, as a native radio group
 * does (`activation-mode="manual"` leaves the picking to Space and Enter).
 * The picked row wears `selected`, in the rows' own `selectedLook`.
 *
 *   <LpObjectRowGroup v-model="server" label="Server">
 *     <LpObjectRow v-for="s in servers" :key="s.id" :option="s.id" :title="s.name" :sub="s.region" selected-look="quiet" />
 *   </LpObjectRowGroup>
 *
 * A row in the group is a radio, not a link: `to` and `href` are left out, and
 * its `#actions` stay buttons of their own above it.
 */
/* lp-ui: none — a bare list box around the consumer's rows: no chrome of its own, and its one box already takes the consumer's class */
import { computed, provide, shallowRef } from "vue"
import { useMergedAttrs } from "../composables/useMergedClass"
import { OBJECT_ROW_GROUP, nextOption } from "./objectRowGroup"

const props = withDefaults(
  defineProps<{
    /** The picked row's `option` (v-model). */
    modelValue?: string
    /** What the choice is, for assistive tech ("Server"). A heading's id in `aria-labelledby` does as well. */
    label?: string
    /** Nothing can be picked. */
    disabled?: boolean
    /** A choice must be made: announced to assistive tech. */
    required?: boolean
    /**
     * What the arrow keys do. `automatic` picks the row they reach. `manual`
     * only moves the focus, and Space or Enter picks: for a choice that costs
     * something at once.
     */
    activationMode?: "automatic" | "manual"
  }>(),
  { disabled: false, required: false, activationMode: "automatic" },
)

const emit = defineEmits<{ (e: "update:modelValue", value: string): void }>()

interface Entry { option: string; el: () => HTMLElement | null; disabled: () => boolean }
const entries = shallowRef<Entry[]>([])

/* The rows in the order they stand on the page, whatever order they mounted in. */
function ordered() {
  return [...entries.value]
    .filter((e) => e.el())
    .sort((a, b) => (a.el()!.compareDocumentPosition(b.el()!) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
    .map((e) => ({ option: e.option, disabled: props.disabled || e.disabled() }))
}

const value = computed(() => props.modelValue)
/* The row the arrows stand on before it is picked: the group's one Tab stop until the focus leaves. */
const reached = shallowRef<string>()
const tabStop = computed(() => {
  const rows = ordered()
  const at = rows.find((r) => r.option === reached.value && !r.disabled)
  if (at) return at.option
  const picked = rows.find((r) => r.option === props.modelValue && !r.disabled)
  return picked?.option ?? rows.find((r) => !r.disabled)?.option
})

function pick(option: string) {
  if (props.disabled) return
  reached.value = undefined
  if (option !== props.modelValue) emit("update:modelValue", option)
}

provide(OBJECT_ROW_GROUP, {
  value,
  disabled: computed(() => props.disabled),
  tabStop,
  register(option, el, disabled) {
    const entry = { option, el, disabled }
    entries.value = [...entries.value, entry]
    return () => {
      entries.value = entries.value.filter((e) => e !== entry)
    }
  },
  pick,
})

const STEPS: Record<string, 1 | -1> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }

function onKey(event: KeyboardEvent) {
  const target = event.target as HTMLElement | null
  if (!target?.matches('[role="radio"]')) return
  const rows = ordered()
  const open = rows.filter((r) => !r.disabled)
  const from = entries.value.find((e) => e.el()?.contains(target))?.option
  let to: string | undefined
  if (event.key in STEPS) to = nextOption(rows, from, STEPS[event.key]!)
  else if (event.key === "Home") to = open[0]?.option
  else if (event.key === "End") to = open[open.length - 1]?.option
  else return
  event.preventDefault()
  if (!to) return
  if (props.activationMode === "manual") reached.value = to
  else pick(to)
  entries.value.find((e) => e.option === to)?.el()?.querySelector<HTMLElement>('[role="radio"]')?.focus()
}

function onFocusout(event: FocusEvent) {
  const next = event.relatedTarget as Node | null
  if (!next || !(event.currentTarget as HTMLElement).contains(next)) reached.value = undefined
}

const { class: rootClass, attrs } = useMergedAttrs(() => "flex min-w-0 flex-col gap-1")
</script>

<template>
  <div
    v-bind="attrs"
    :class="rootClass"
    role="radiogroup"
    :aria-label="label"
    :aria-disabled="disabled || undefined"
    :aria-required="required || undefined"
    data-lp-object-row-group
    @keydown="onKey"
    @focusout="onFocusout"
  >
    <slot />
  </div>
</template>

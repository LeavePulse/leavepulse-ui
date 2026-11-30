<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** Wording of LpSortableList. `{item}` is the item's label, `{position}` and `{total}` its place. */
export type SortableListLabels = {
  /** The handle's name. */
  handle: string
  /** How to move with the keyboard, read with the handle. */
  instructions: string
  grabbed: string
  moved: string
  dropped: string
  cancelled: string
  /** The row's right-click menu. */
  moveTop: string
  moveUp: string
  moveDown: string
  moveBottom: string
}
</script>

<script setup lang="ts" generic="T">
/*
 * A list put in order by dragging: steps of a pipeline, rules by priority,
 * favourites, the columns of a view.
 *
 *   <LpSortableList v-model="steps" :item-key="(s) => s.id" :item-label="(s) => s.name">
 *     <template #default="{ item }">{{ item.name }}</template>
 *   </LpSortableList>
 *
 * - `v-model` is the array; a drop writes the new order back, and the rows
 *   that made room slide to their places.
 * - Rows are picked up by a grip at the start (`handle`, on by default), so
 *   text, buttons and fields inside a row keep working; `handle=false` makes
 *   the whole row the grip. A finger holds still first, so the list still
 *   scrolls under a swipe.
 * - The keyboard: Space or Enter on a grip picks the row up, ↑ ↓ move it
 *   (Home/End to the ends), Space or Enter puts it down, Escape puts it back.
 *   Alt+↑/↓ moves the focused row without picking it up. Each step is read out
 *   to a screen reader ("Deploy moved to 3 of 5").
 * - Rows and their drag are useDragDrop's: the line in the gap, the copy that
 *   follows the pointer, the scrolling near an edge.
 */
import { computed, nextTick, ref, useId } from "vue"
import { durationToken, easingToken, prefersReducedMotion } from "../composables/easing"
import { useDragDrop } from "../composables/useDragDrop"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import LpIcon from "./LpIcon.vue"

const props = withDefaults(
  defineProps<{
    /** A stable key per item. Defaults to the item itself (for strings and numbers). */
    itemKey?: (item: T) => string | number
    /** What a screen reader calls the item. Defaults to its key. */
    itemLabel?: (item: T) => string
    /** The app's own items for a row's right-click menu, after the kit's moves. */
    itemMenu?: (item: T) => ContextMenuItemDef[]
    /** Pick rows up by a grip at the start; false makes the whole row the grip. */
    handle?: boolean
    disabled?: boolean
    labels?: Partial<SortableListLabels>
  }>(),
  { handle: true },
)

const model = defineModel<T[]>({ required: true })
const emit = defineEmits<{
  /** An item moved from one place to another (after `update:modelValue`). */
  (e: "move", item: T, from: number, to: number): void
}>()

const labels = useLabels<SortableListLabels>(
  "sortableList",
  {
    handle: "Reorder {item}",
    instructions: "Press Space to pick up, arrow keys to move, Space to drop, Escape to cancel.",
    grabbed: "{item} picked up, position {position} of {total}.",
    moved: "{item} moved to {position} of {total}.",
    dropped: "{item} dropped at {position} of {total}.",
    cancelled: "Move cancelled. {item} is back at {position} of {total}.",
    moveTop: "Move to top",
    moveUp: "Move up",
    moveDown: "Move down",
    moveBottom: "Move to bottom",
  },
  () => props.labels,
)

const keyOf = (item: T) => String(props.itemKey ? props.itemKey(item) : (item as unknown as string | number))
const labelOf = (item: T) => (props.itemLabel ? props.itemLabel(item) : keyOf(item))
const byKey = computed(() => new Map(model.value.map((item) => [keyOf(item), item])))

const root = ref<HTMLElement | null>(null)
const message = ref("")
function say(template: string, item: T, index: number) {
  message.value = template
    .replace("{item}", labelOf(item))
    .replace("{position}", String(index + 1))
    .replace("{total}", String(model.value.length))
}

function moveTo(from: number, to: number, animate: boolean) {
  const list = [...model.value]
  if (from === to || from < 0 || to < 0 || to >= list.length) return
  const before = animate ? boxes() : null
  const [item] = list.splice(from, 1)
  list.splice(to, 0, item!)
  model.value = list
  emit("move", item!, from, to)
  if (before) void nextTick(() => glide(before))
}

/* Pointer: useDragDrop with one sorted zone. */
const { dragging } = useDragDrop<T, string>({
  root,
  enabled: () => !props.disabled,
  item: (raw) => byKey.value.get(raw),
  onDrop(item, _zone, _from, { before }) {
    const from = model.value.indexOf(item)
    const rest = model.value.filter((x) => x !== item)
    const at = before === null ? rest.length : rest.indexOf(before)
    const to = at < 0 ? rest.length : at
    moveTo(from, to, false)
    say(labels.value.dropped, item, to)
  },
})

/* Keyboard: a row picked up moves with the arrows until it is put down. */
const grabbed = ref<{ key: string; from: number } | null>(null)

function focusGrip(key: string) {
  void nextTick(() => root.value?.querySelector<HTMLElement>(`[data-sortable-grip="${CSS.escape(key)}"]`)?.focus())
}

function onGripKeydown(event: KeyboardEvent, item: T) {
  if (props.disabled) return
  const key = keyOf(item)
  const index = model.value.indexOf(item)
  const last = model.value.length - 1
  const held = grabbed.value?.key === key
  const step: Record<string, number> = { ArrowUp: index - 1, ArrowDown: index + 1, Home: 0, End: last }

  if (event.key === " " || event.key === "Enter") {
    event.preventDefault()
    if (held) {
      grabbed.value = null
      say(labels.value.dropped, item, index)
    } else {
      grabbed.value = { key, from: index }
      say(labels.value.grabbed, item, index)
    }
  } else if (event.key === "Escape" && held) {
    event.preventDefault()
    const from = grabbed.value!.from
    grabbed.value = null
    moveTo(index, from, true)
    say(labels.value.cancelled, item, from)
    focusGrip(key)
  } else if (event.key in step && (held || (event.altKey && event.key.startsWith("Arrow")))) {
    event.preventDefault()
    const to = Math.max(0, Math.min(last, step[event.key]!))
    if (to === index) return
    moveTo(index, to, true)
    say(labels.value.moved, item, to)
    focusGrip(key)
  }
}

function onGripBlur(item: T) {
  // Focus went elsewhere: the row is put down where it is.
  if (grabbed.value?.key === keyOf(item)) grabbed.value = null
}

/* FLIP for keyboard moves: the rows slide instead of jumping. */
function rows(): HTMLElement[] {
  return [...(root.value?.querySelectorAll<HTMLElement>("[data-drag-key]") ?? [])]
}
function boxes() {
  return new Map(rows().map((el) => [el.dataset.dragKey!, el.getBoundingClientRect()]))
}
function glide(before: Map<string, DOMRect>) {
  const doc = root.value?.ownerDocument
  if (!doc || prefersReducedMotion(doc.defaultView ?? window)) return
  const ms = durationToken("duration-medium", undefined, doc)
  for (const el of rows()) {
    const from = before.get(el.dataset.dragKey!)
    if (!from) continue
    const dy = from.top - el.getBoundingClientRect().top
    if (Math.abs(dy) < 1) continue
    el.animate([{ transform: `translateY(${dy}px)` }, { transform: "translateY(0)" }], {
      duration: ms,
      easing: easingToken("ease-emphasized", undefined, doc),
    })
  }
}

/*
 * A row's right-click menu: the moves a drag makes, for a mouse that would
 * rather not drag and for a list too long to drag across, then the app's own.
 */
function rowMenu(item: T): ContextMenuItemDef[] {
  const index = model.value.indexOf(item)
  const last = model.value.length - 1
  const go = (to: number) => () => {
    moveTo(index, to, true)
    say(labels.value.moved, item, to)
  }
  const moves: ContextMenuItemDef[] = [
    { label: labels.value.moveTop, icon: "lucide:arrow-up-to-line", disabled: index === 0, onSelect: go(0) },
    { label: labels.value.moveUp, icon: "lucide:arrow-up", disabled: index === 0, onSelect: go(index - 1) },
    { label: labels.value.moveDown, icon: "lucide:arrow-down", disabled: index === last, onSelect: go(index + 1) },
    { label: labels.value.moveBottom, icon: "lucide:arrow-down-to-line", disabled: index === last, onSelect: go(last) },
  ]
  const own = props.itemMenu?.(item) ?? []
  return own.length ? [...moves, { ...own[0]!, separatorBefore: true }, ...own.slice(1)] : moves
}

const describedBy = `lp-sortable-help-${useId()}`
const { class: rootClass, attrs: rest } = useMergedAttrs(() => "relative flex flex-col gap-1.5")
</script>

<template>
  <div ref="root" v-bind="rest" data-lp-sortable-list>
    <ul :class="rootClass" data-drop-zone="list" data-drop-sort role="list">
      <LpContextMenu v-for="(item, index) in model" :key="keyOf(item)" :items="disabled ? [] : rowMenu(item)">
      <li
        :data-drag-key="keyOf(item)"
        class="group/row flex items-center gap-2 rounded-control border border-line bg-surface-raised px-2 py-2 text-sm transition-[border-color,box-shadow,background-color] duration-[var(--duration-fast)] data-[drag-source]:opacity-40"
        :class="[
          grabbed?.key === keyOf(item) ? 'border-brand bg-brand/10 shadow-[0_6px_18px_rgb(0_0_0/0.25)]' : '',
          !handle && !disabled ? 'cursor-grab active:cursor-grabbing' : '',
        ]"
        :data-sortable-grabbed="grabbed?.key === keyOf(item) ? '' : undefined"
      >
        <span
          :data-sortable-grip="keyOf(item)"
          role="button"
          :tabindex="disabled ? -1 : 0"
          :aria-label="labels.handle.replace('{item}', labelOf(item))"
          :aria-describedby="describedBy"
          :aria-pressed="grabbed?.key === keyOf(item) ? 'true' : 'false'"
          :aria-disabled="disabled ? 'true' : undefined"
          class="grid size-6 shrink-0 touch-none place-items-center rounded-inner text-muted outline-none transition-colors duration-[var(--duration-fast)] focus-visible:ring-2 focus-visible:ring-ring"
          :class="[disabled ? 'opacity-40' : 'cursor-grab hover:bg-ink/[0.06] hover:text-ink active:cursor-grabbing', handle ? '' : 'pointer-events-none']"
          @keydown="onGripKeydown($event, item)"
          @blur="onGripBlur(item)"
        >
          <LpIcon name="lucide:grip-vertical" :size="14" />
        </span>
        <div class="min-w-0 flex-1" :data-no-drag="handle ? '' : undefined">
          <slot :item="item" :index="index" :dragging="dragging === item" />
        </div>
      </li>
      </LpContextMenu>
    </ul>
    <p :id="describedBy" class="sr-only">{{ labels.instructions }}</p>
    <p class="sr-only" role="status" aria-live="assertive">{{ message }}</p>
  </div>
</template>

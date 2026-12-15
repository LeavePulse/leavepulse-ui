<script lang="ts">
/** Wording of the suggestions under the caret (LpTextarea and LpInput `mentions`). */
export type MentionLabels = {
  /** The list's name for assistive tech. */
  list: string
  /** Nothing matches what was typed after the trigger. */
  empty: string
  /** The source is still answering. */
  loading: string
  /** Read out when suggestions show: `{n}` of them. */
  count: string
}

/** One suggestion. */
export interface MentionSuggestion {
  id: string
  label: string
  /** A quiet line beside the label: a handle, a role, a channel's topic. */
  description?: string
  /** Iconify name before the label. */
  icon?: string
  /** A picture before the label (an avatar). */
  image?: string
}

/** What a trigger character offers (`mentions` on LpTextarea and LpInput). */
export interface MentionSource {
  /** The character that opens the list: "@", "#", ":". */
  char: string
  /**
   * The suggestions for what was typed after `char` (without it). May be a
   * promise; an answer that arrives after the query moved on is dropped.
   */
  search: (query: string) => MentionSuggestion[] | Promise<MentionSuggestion[]>
  /**
   * What goes into the text in place of the trigger and the query. Default
   * `char + label + " "`; a Discord composer writes `<@${id}> `.
   */
  insert?: (item: MentionSuggestion) => string
  /** The query may hold spaces (a person's full name). Default false: a space closes the list. */
  spaces?: boolean
  /** Letters typed after `char` before the list opens. Default 0: `char` alone opens it. */
  minLength?: number
}

/** What `mention` carries: the suggestion taken, where it went in the value, and the text put there. */
export interface MentionPick {
  item: MentionSuggestion
  source: MentionSource
  from: number
  to: number
  text: string
}
</script>

<script setup lang="ts">
/*
 * Suggestions under the caret of a text field: type a trigger ("@", "#",
 * ":") and a list of matches opens at it, narrowed as the query grows.
 * ↑ ↓ walk it, Enter or Tab take one, Escape closes it (until the caret
 * leaves that trigger). A pick replaces the trigger and query as typing
 * would (on the field's undo stack, with an `input` event), so the field's
 * v-model hears it. Placed at the caret from a mirror of the field
 * (fieldSelection.ts), as LpSelectionActions places its pill.
 *
 * The keys are taken in the capture phase on the field's parent, before a
 * host's own Enter (a chat composer's send) can act on them, and only while
 * the list is open.
 */
import { autoUpdate, computePosition, flip, offset, shift, size } from "@floating-ui/dom"
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from "vue"
import { useAnnounce } from "../composables/useAnnounce"
import { useLabels } from "../composables/useLpConfig"
import { usePortalTarget } from "../composables/useView"
import { fieldSelectionRect, replaceInField, type TextField } from "./fieldSelection"
import LpIcon from "./LpIcon.vue"
import LpLiveRegion from "./LpLiveRegion.vue"
import LpLoader from "./LpLoader.vue"
import PanelScrollbar from "./PanelScrollbar.vue"

const props = defineProps<{
  field: TextField | null
  sources: MentionSource[]
  labels?: Partial<MentionLabels>
}>()

const emit = defineEmits<{ (e: "mention", pick: MentionPick): void }>()

defineSlots<{
  /** One suggestion's row. */
  mention?: (props: { item: MentionSuggestion; source: MentionSource; active: boolean }) => unknown
}>()

const labels = useLabels<MentionLabels>(
  "mentions",
  { list: "Suggestions", empty: "No matches", loading: "Looking…", count: "{n} suggestions" },
  () => props.labels,
)

const MAX_QUERY = 40
const listId = useId()
const portalTo = usePortalTarget()
const announce = useAnnounce()

/* The trigger being typed: where its character is, and the query after it. */
interface Open {
  source: MentionSource
  at: number
  query: string
}
const open = ref<Open | null>(null)
const items = ref<MentionSuggestion[]>([])
const loading = ref(false)
const active = ref(0)
/* A trigger closed with Escape stays closed while the caret is still in it. */
let dismissedAt = -1
let asked = 0

function triggerAt(field: TextField): Open | null {
  const caret = field.selectionStart
  if (caret === null || caret !== field.selectionEnd) return null
  const before = field.value.slice(Math.max(0, caret - MAX_QUERY - 1), caret)
  for (let i = before.length - 1; i >= 0; i--) {
    const ch = before[i]!
    const source = props.sources.find((s) => s.char === ch)
    if (source) {
      const at = caret - (before.length - i)
      const prev = at > 0 ? field.value[at - 1]! : ""
      if (prev && !/\s|[([{"'«]/.test(prev)) return null
      const query = before.slice(i + 1)
      if (query.length < (source.minLength ?? 0)) return null
      return { source, at, query }
    }
    if (ch === "\n" || (/\s/.test(ch) && !props.sources.some((s) => s.spaces))) return null
  }
  return null
}

function read() {
  const field = props.field
  if (!field || field.ownerDocument.activeElement !== field || !props.sources.length) return close()
  const next = triggerAt(field)
  if (next && /\s/.test(next.query) && !next.source.spaces) return close()
  if (!next || next.at === dismissedAt) return close(next ? false : true)
  const was = open.value
  open.value = next
  if (!was || was.at !== next.at || was.query !== next.query || was.source !== next.source) void ask(next)
}

async function ask(at: Open) {
  const mine = ++asked
  loading.value = true
  let found: MentionSuggestion[] = []
  try {
    found = await at.source.search(at.query)
  } catch {
    found = []
  }
  if (mine !== asked) return
  loading.value = false
  items.value = found
  active.value = 0
  if (found.length) announce.say(labels.value.count.replace("{n}", String(found.length)))
}

function close(forget = true) {
  if (forget) dismissedAt = -1
  if (!open.value) return
  open.value = null
  items.value = []
  loading.value = false
  asked++
}

function take(index: number) {
  const field = props.field
  const at = open.value
  const item = items.value[index]
  if (!field || !at || !item) return
  const text = at.source.insert ? at.source.insert(item) : `${at.source.char}${item.label} `
  const to = at.at + 1 + at.query.length
  replaceInField(field, at.at, to, text)
  const end = at.at + text.length
  field.setSelectionRange(end, end)
  close()
  emit("mention", { item, source: at.source, from: at.at, to: end, text })
}

function onKeydown(event: KeyboardEvent) {
  if (!open.value || event.target !== props.field || event.isComposing) return
  const count = items.value.length
  const stop = () => {
    event.preventDefault()
    event.stopImmediatePropagation()
  }
  if (event.key === "ArrowDown" && count) {
    stop()
    active.value = (active.value + 1) % count
  } else if (event.key === "ArrowUp" && count) {
    stop()
    active.value = (active.value - 1 + count) % count
  } else if ((event.key === "Enter" || event.key === "Tab") && count && !event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey) {
    stop()
    take(active.value)
  } else if (event.key === "Escape") {
    stop()
    dismissedAt = open.value.at
    close(false)
  }
}

/* Listeners on the field (input, caret moves) and its parent (keys, in capture). */
let detach: (() => void) | undefined
watch(
  () => props.field,
  (field) => {
    detach?.()
    detach = undefined
    if (!field) return
    const el: HTMLElement = field
    const host: HTMLElement = field.parentElement ?? el
    const onBlur = () => close()
    const onCaret = () => void nextTick(read)
    el.addEventListener("input", read)
    el.addEventListener("click", onCaret)
    el.addEventListener("keyup", onKeyup)
    el.addEventListener("blur", onBlur)
    host.addEventListener("keydown", onKeydown, true)
    detach = () => {
      el.removeEventListener("input", read)
      el.removeEventListener("click", onCaret)
      el.removeEventListener("keyup", onKeyup)
      el.removeEventListener("blur", onBlur)
      host.removeEventListener("keydown", onKeydown, true)
    }
  },
  { immediate: true },
)
function onKeyup(event: KeyboardEvent) {
  if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) read()
}

/* The field speaks for the list while it is open (combobox-like attributes, put back after). */
const activeId = computed(() => (open.value && items.value.length ? `${listId}-${active.value}` : undefined))
watch([open, activeId, () => props.field], ([now, id, field], [, , was]) => {
  if (was && was !== field) for (const name of ["aria-controls", "aria-activedescendant", "aria-expanded"]) was.removeAttribute(name)
  if (!field) return
  field.setAttribute("aria-autocomplete", "list")
  if (now) {
    field.setAttribute("aria-controls", listId)
    field.setAttribute("aria-expanded", "true")
  } else {
    field.removeAttribute("aria-controls")
    field.setAttribute("aria-expanded", "false")
  }
  if (id) field.setAttribute("aria-activedescendant", id)
  else field.removeAttribute("aria-activedescendant")
})

/* Placing: at the trigger's character, below it (above when there is no room). */
const list = ref<HTMLElement | null>(null)
const virtual = {
  getBoundingClientRect: () =>
    props.field && open.value ? fieldSelectionRect(props.field, open.value.at, open.value.at + 1) : new DOMRect(),
  get contextElement() {
    return props.field ?? undefined
  },
}
let stopPlacing: (() => void) | undefined
const place = () => {
  const el = list.value
  if (!el) return
  void computePosition(virtual, el, {
    strategy: "fixed",
    placement: "bottom-start",
    middleware: [
      offset(6),
      flip({ padding: 8 }),
      shift({ padding: 8 }),
      size({ padding: 8, apply: ({ availableHeight }) => {
        el.style.maxHeight = `${Math.max(120, Math.min(288, availableHeight))}px`
      } }),
    ],
  }).then(({ x, y }) => Object.assign(el.style, { left: `${x}px`, top: `${y}px` }))
}
watch(list, (el) => {
  stopPlacing?.()
  stopPlacing = el ? autoUpdate(virtual, el, place) : undefined
})
watch(open, () => place())
watch(active, (i) => void nextTick(() => list.value?.querySelector(`[data-index="${i}"]`)?.scrollIntoView({ block: "nearest" })))

onBeforeUnmount(() => {
  detach?.()
  stopPlacing?.()
})
</script>

<template>
  <Teleport :to="portalTo">
    <Transition
      enter-from-class="opacity-0 -translate-y-1"
      enter-active-class="transition-[opacity,translate] duration-(--duration-fast) ease-(--ease-emphasized) motion-reduce:transition-none"
      leave-to-class="opacity-0"
      leave-active-class="transition-opacity duration-[120ms] motion-reduce:transition-none"
    >
      <div
        v-if="open && (loading || items.length || open.query)"
        :id="listId"
        ref="list"
        role="listbox"
        :aria-label="labels.list"
        class="fixed left-0 top-0 z-(--z-popover) w-72 max-w-[calc(100vw-16px)] overflow-y-auto rounded-card border border-line bg-surface-overlay p-1 shadow-panel"
        data-lp-mentions
        @mousedown.prevent
      >
        <PanelScrollbar />
        <div
          v-for="(item, i) in items"
          :id="`${listId}-${i}`"
          :key="item.id"
          role="option"
          :aria-selected="i === active"
          :data-index="i"
          :data-active="i === active || undefined"
          class="flex cursor-pointer items-center gap-2 rounded-control px-2 py-1.5 text-sm text-ink transition-colors duration-(--duration-fast) data-[active]:bg-ink/[0.07]"
          @mousemove="active = i"
          @click="take(i)"
        >
          <slot name="mention" :item="item" :source="open.source" :active="i === active">
            <img v-if="item.image" :src="item.image" alt="" class="size-6 shrink-0 rounded-full object-cover" />
            <LpIcon v-else-if="item.icon" :name="item.icon" :size="16" class="shrink-0 text-muted" />
            <span class="min-w-0 truncate">{{ item.label }}</span>
            <span v-if="item.description" class="ms-auto min-w-0 shrink truncate text-xs text-muted">{{ item.description }}</span>
          </slot>
        </div>
        <div v-if="!items.length" class="flex items-center gap-2 px-2 py-1.5 text-sm text-muted" role="presentation">
          <LpLoader v-if="loading" variant="dots" size="inline" :delay="150" />
          {{ loading ? labels.loading : labels.empty }}
        </div>
      </div>
    </Transition>
  </Teleport>
  <LpLiveRegion :text="announce.text" />
</template>

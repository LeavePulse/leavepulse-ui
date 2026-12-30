<script lang="ts">
import type { LpOptionBase, OptionBadge } from "./options"

// The consumer's class merges with the root's own.
export default { inheritAttrs: false }

/** The question's parts, for its `ui` prop, `lpConfig({ ui: { question } })` and `[data-part]` CSS. */
export type QuestionPart = "root" | "body" | "header" | "title" | "description" | "options" | "option" | "optionText" | "optionLabel" | "optionDescription" | "arrow" | "key" | "own" | "field" | "error" | "footer" | "answered" | "check" | "asked" | "answer" | "status" | "folded" | "chevron"

/** One answer to choose. */
export interface QuestionOption extends LpOptionBase<string> {
  label: string
  /** A small tag beside it ("Recommended"): its words, or `{ text, tone }`. */
  badge?: OptionBadge
  /** The answer whoever asks would take: it stands out. */
  suggested?: boolean
}

/** Wording of LpQuestion. */
export type QuestionLabels = {
  /** The way to an answer that is none of the options. */
  own: string
  placeholder: string
  send: string
  cancel: string
  change: string
}
</script>

<script setup lang="ts">
/*
 * A question that waits for one answer: an assistant that has to know before
 * it goes on, a colleague's approval, a step of a setup.
 *
 *   <LpQuestion v-model="answer" title="How long to keep the copies?" :options="terms" custom @answer="send" />
 *
 * - A press on an option is the answer, with no button after it. `custom`
 *   adds a way to answer in words; with no options it is the only one.
 * - Answered, it folds to one line with the answer and a way to change it.
 *   `beforeChange` can ask first, and refuse: someone may have acted on it.
 * - `busy` keeps the options as they were and spins on the one pressed;
 *   `error` under them says it was not taken.
 * - `v-model:open` folds one that waits its turn to its title, so of a list of
 *   questions one is read at a time.
 * - `number-keys` answers with 1 to 9, the key drawn on each option. Of several
 *   open ones the keys go to the one with the focus, else to the first.
 * - `layout="inline"` lays the options in a row, for a chat.
 */
import { computed, nextTick, ref, useId, watch } from "vue"
import { useHotkeys, type HotkeyBinding } from "../composables/useHotkeys"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpBadge from "./LpBadge.vue"
import LpButton from "./LpButton.vue"
import LpIcon from "./LpIcon.vue"
import LpKeys from "./LpKeys.vue"
import LpLoader from "./LpLoader.vue"
import LpShift from "./LpShift.vue"
import LpTextarea from "./LpTextarea.vue"
import { badgeOf } from "./options"

const props = withDefaults(
  defineProps<{
    /** The question itself. */
    title: string
    /** What there is to know before answering. */
    description?: string
    options?: readonly QuestionOption[]
    /** An answer in words is taken too. */
    custom?: boolean
    /** 1 to 9 choose an option, and each shows its key where there is a keyboard. A string names them in LpShortcutsDialog, under that heading. */
    numberKeys?: boolean | string
    /** `stack` (default): one under another, with room to explain each. `inline`: in a row, for a chat. */
    layout?: "stack" | "inline"
    /** `card` (default): on the raised surface. `inset`: on the inset fill, inside a card. `plain`: no surface. */
    surface?: "card" | "inset" | "plain"
    /** The answer is on its way. */
    busy?: boolean
    /** Why it was not taken. */
    error?: string
    /** It can be seen, not answered. */
    disabled?: boolean
    /** Under the answer once given: "Sent", "Read". */
    status?: string
    /** Whether an answer given can be changed. */
    changeable?: boolean
    /** Asked before it is: false, or a promise of it, keeps the answer. */
    beforeChange?: () => boolean | void | Promise<boolean | void>
    labels?: Partial<QuestionLabels>
    /** Classes for the parts: root, body, header, title, description, options, option, optionText, optionLabel, optionDescription, arrow, key (the number on an option), own (the button to answer in words), field, error, footer, answered (the folded line), check, asked (the question on it), answer, status, folded (an unanswered one closed by `open`), chevron. */
    ui?: UiOverrides<QuestionPart>
  }>(),
  { layout: "stack", surface: "card", changeable: true, options: () => [] },
)
/** The answer: an option's value, or the words. Null while there is none. */
const model = defineModel<string | null>({ default: null })
/** False folds it to its title while it is not answered; a press opens it. */
const open = defineModel<boolean>("open", { default: true })
const emit = defineEmits<{
  /** Answered. `own` when it is in words, not an option. */
  answer: [value: string, own: boolean]
  /** The answer is taken back. */
  change: []
}>()
defineSlots<{
  /** Over the question, and under it when folded: who asks, when. */
  header?(): unknown
  /** Between the question and its answers: a picture, a diff. */
  default?(): unknown
  /** Under the answers. */
  footer?(): unknown
  /** What an option holds in place of its label and description. */
  option?(props: { option: QuestionOption }): unknown
}>()

const text = useLabels<QuestionLabels>("question", { own: "Answer in your own words", placeholder: "Your answer", send: "Answer", cancel: "Cancel", change: "Change" }, () => props.labels)
const uid = useId()
const root = ref<HTMLElement | null>(null)
const writing = ref(false)
const words = ref("")
const pressed = ref<string | null>(null)
const answered = computed(() => model.value !== null && model.value !== "" && !props.busy && !props.error)
const said = computed(() => props.options.find((o) => o.value === model.value)?.label ?? model.value)
const locked = computed(() => props.busy || props.disabled)
const field = computed(() => props.custom && (writing.value || !props.options.length))

/* What was pressed goes away with the press, and the focus with it: it is put where the person reads on. */
const inside = () => !!root.value && root.value.contains(root.value.ownerDocument.activeElement)
async function focusOn(part: string) {
  await nextTick()
  root.value?.querySelector<HTMLElement>(part)?.focus()
}
watch(answered, (now) => inside() && void focusOn(now ? "[data-part=answered]" : "[data-part=option], textarea"), { flush: "pre" })

function give(value: string, own: boolean) {
  if (locked.value || !value) return
  pressed.value = own ? null : value
  model.value = value
  emit("answer", value, own)
  writing.value = false
}
function write() {
  writing.value = true
  void focusOn("textarea")
}
function stopWriting() {
  writing.value = false
  void focusOn("[data-part=own]")
}
function unfold() {
  open.value = true
  void focusOn("[data-part=option]:enabled, textarea")
}
const asking = ref(false)
async function change() {
  asking.value = true
  const kept = await Promise.resolve(props.beforeChange?.()).finally(() => (asking.value = false))
  if (kept === false) return
  open.value = true
  words.value = props.options.some((o) => o.value === model.value) ? "" : (model.value ?? "")
  model.value = null
  emit("change")
}
/* The keys are the first nine places, a closed option keeping its own: a number never moves to another answer. */
const numbered = computed(() => (props.numberKeys ? props.options.slice(0, 9) : []))
const mine = () => {
  const all = [...(root.value?.ownerDocument.querySelectorAll<HTMLElement>("[data-lp-question][data-numbered]") ?? [])]
  const held = all.find((el) => el.contains(el.ownerDocument.activeElement))
  return (held ?? all.find((el) => el.getClientRects().length)) === root.value
}
useHotkeys(() =>
  answered.value || !open.value
    ? []
    : numbered.value.map<HotkeyBinding>((option, i) => ({
        key: `${i + 1}`,
        code: `Digit${i + 1}`,
        repeat: false,
        when: (event) => !event.shiftKey && !event.altKey && !locked.value && !option.disabled && mine(),
        help: typeof props.numberKeys === "string" ? { group: props.numberKeys, label: option.label } : undefined,
        handler: () => give(option.value, false),
      })),
)

function onFieldKey(event: KeyboardEvent) {
  if (event.isComposing) return
  if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) give(words.value.trim(), true)
  else if (event.key === "Escape" && props.options.length) stopWriting()
  else return
  event.preventDefault()
  event.stopPropagation()
}

const SURFACE = { card: "rounded-card bg-surface-raised", inset: "rounded-card bg-surface-soft", plain: "" }
const ui = useUi<QuestionPart>(
  "question",
  () => ({
    root: `min-w-0 text-ink ${SURFACE[props.surface]}`,
    body: props.surface === "plain" ? "" : "p-5 @lg:p-6",
    header: "mb-2 text-xs text-muted",
    title: "m-0 text-balance text-lg font-semibold leading-snug",
    description: "m-0 mt-1.5 max-w-[65ch] text-sm leading-relaxed text-muted-strong",
    options: props.layout === "inline" ? "mt-4 flex flex-wrap gap-2" : "mt-4 flex flex-col gap-2",
    option: [
      "group/option lp-press flex min-w-0 cursor-pointer items-center gap-3 rounded-control text-start outline-none transition-[background-color,opacity] duration-(--duration-fast) focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default data-[off]:opacity-55",
      props.layout === "inline" ? "px-3.5 py-2" : "w-full px-4 py-3",
      "bg-[color-mix(in_oklab,var(--color-ink)_7%,transparent)] enabled:hover:bg-[color-mix(in_oklab,var(--color-ink)_12%,transparent)]",
      "data-[suggested]:bg-brand data-[suggested]:text-ink-inverse enabled:data-[suggested]:hover:bg-brand-hover",
    ].join(" "),
    optionText: "flex min-w-0 flex-1 flex-col",
    optionLabel: props.layout === "inline" ? "flex flex-wrap items-center gap-2 text-sm font-medium" : "flex flex-wrap items-center gap-2 text-[0.95rem] font-semibold leading-snug",
    optionDescription: "mt-0.5 text-sm opacity-80",
    arrow: "size-4 shrink-0 opacity-0 transition-[opacity,translate] duration-(--duration-medium) group-enabled/option:group-hover/option:translate-x-0.5 group-enabled/option:group-hover/option:opacity-100 group-focus-visible/option:opacity-100 rtl:-scale-x-100 motion-reduce:transition-none",
    key: "shrink-0 text-current pointer-coarse:hidden",
    own: "",
    field: "mt-4 flex flex-col items-start gap-3",
    error: "m-0 mt-3 text-sm text-[color-mix(in_oklab,var(--color-danger)_60%,var(--color-ink))]",
    footer: "mt-4 text-xs text-muted",
    answered: `flex items-center gap-3 rounded-[inherit] outline-none focus-visible:ring-2 focus-visible:ring-ring ${props.surface === "plain" ? "py-1" : "px-5 py-4"}`,
    check: "size-[18px] shrink-0 text-action",
    asked: "m-0 text-xs text-muted",
    answer: "m-0 mt-0.5 whitespace-pre-line break-words text-sm font-medium",
    status: "m-0 mt-0.5 text-xs text-muted",
    folded: `group/folded flex w-full cursor-pointer items-center gap-3 rounded-[inherit] text-start outline-none focus-visible:ring-2 focus-visible:ring-ring ${props.surface === "plain" ? "py-1" : "px-5 py-4"}`,
    chevron: "size-4 shrink-0 text-muted transition-colors duration-(--duration-fast) group-hover/folded:text-ink",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div ref="root" :class="[rootClass, '@container']" role="group" :aria-labelledby="`${uid}-q`" :aria-busy="busy || undefined" :data-answered="answered ? '' : undefined" :data-numbered="numbered.length && open && !answered && !disabled ? '' : undefined" data-lp-question data-part="root" v-bind="rest">
    <LpShift>
      <div v-if="answered" :class="ui.answered" tabindex="-1" data-part="answered">
        <LpIcon name="lucide:check" :class="ui.check" data-part="check" />
        <div class="min-w-0 flex-1">
          <p :id="`${uid}-q`" :class="ui.asked" data-part="asked">{{ title }}</p>
          <p :class="ui.answer" data-part="answer">{{ said }}</p>
          <LpShift presence><p v-if="status" :class="ui.status" role="status" data-part="status">{{ status }}</p></LpShift>
        </div>
        <LpButton v-if="changeable && !disabled" variant="ghost" size="sm" :disabled="asking" @click="change">{{ text.change }}</LpButton>
      </div>
      <button v-else-if="!open" type="button" :class="ui.folded" aria-expanded="false" data-part="folded" @click="unfold">
        <span class="min-w-0 flex-1">
          <span :id="`${uid}-q`" class="block text-[0.95rem] font-medium leading-snug">{{ title }}</span>
          <span v-if="$slots.header" class="mt-0.5 block text-xs text-muted"><slot name="header" /></span>
        </span>
        <LpIcon name="lucide:chevron-down" :class="ui.chevron" data-part="chevron" />
      </button>
      <div v-else :class="ui.body" data-part="body">
        <div v-if="$slots.header" :class="ui.header" data-part="header"><slot name="header" /></div>
        <p :id="`${uid}-q`" :class="ui.title" data-part="title">{{ title }}</p>
        <p v-if="description" :class="ui.description" data-part="description">{{ description }}</p>
        <div v-if="$slots.default" class="mt-3"><slot /></div>
        <div v-if="options.length" :class="ui.options" data-part="options">
          <button
            v-for="(option, i) in options"
            :key="option.value"
            type="button"
            :class="ui.option"
            :disabled="locked || option.disabled"
            :data-suggested="option.suggested ? '' : undefined"
            :data-off="disabled || option.disabled || (busy && pressed !== option.value) ? '' : undefined"
            :aria-keyshortcuts="i < numbered.length ? `${i + 1}` : undefined"
            data-part="option"
            @click="give(option.value, false)"
          >
            <slot name="option" :option="option">
              <img v-if="option.image" :src="option.image" alt="" class="size-6 shrink-0 rounded-inner object-cover" />
              <LpIcon v-else-if="option.icon" :name="option.icon" class="size-4 shrink-0" />
              <span :class="ui.optionText" data-part="optionText">
                <span :class="ui.optionLabel" data-part="optionLabel">{{ option.label }}<LpBadge v-if="badgeOf(option.badge)" size="sm" :tone="badgeOf(option.badge)!.tone">{{ badgeOf(option.badge)!.text }}</LpBadge></span>
                <span v-if="option.description" :class="ui.optionDescription" data-part="optionDescription">{{ option.description }}</span>
              </span>
            </slot>
            <LpLoader v-if="busy && pressed === option.value" size="sm" class="shrink-0" />
            <LpKeys v-else-if="i < numbered.length" :combo="`${i + 1}`" :class="ui.key" :ui="{ key: 'border-current/30! bg-transparent! text-current! opacity-75' }" aria-hidden="true" data-part="key" />
            <LpIcon v-else-if="layout === 'stack'" name="lucide:arrow-right" :class="ui.arrow" data-part="arrow" />
          </button>
        </div>
        <LpButton v-if="custom && !field" variant="link" size="sm" class="mt-3" :class="ui.own" :disabled="locked" data-part="own" @click="write">{{ text.own }}</LpButton>
        <form v-if="field" :class="ui.field" data-part="field" @submit.prevent="give(words.trim(), true)">
          <LpTextarea v-model="words" autosize :rows="2" :max-rows="8" class="w-full" :disabled="locked" :aria-label="text.placeholder" :placeholder="text.placeholder" @keydown="onFieldKey" />
          <div class="flex gap-2">
            <LpButton type="submit" size="sm" :loading="busy && pressed === null" :disabled="locked || !words.trim()">{{ text.send }}</LpButton>
            <LpButton v-if="options.length" variant="ghost" size="sm" :disabled="locked" @click="stopWriting">{{ text.cancel }}</LpButton>
          </div>
        </form>
        <LpShift presence><p v-if="error" :class="ui.error" role="alert" data-part="error">{{ error }}</p></LpShift>
        <div v-if="$slots.footer" :class="ui.footer" data-part="footer"><slot name="footer" /></div>
      </div>
    </LpShift>
  </div>
</template>

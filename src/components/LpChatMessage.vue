<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** Whose message it is: the reader's own (`mine`), the assistant's, or another person's. */
export type ChatMessageSide = "mine" | "assistant" | "other"

/** LpChatMessage's parts, for its `ui` prop, `lpConfig({ ui: { chatMessage } })` and `[data-part]` CSS. */
export type ChatMessagePart = "root" | "avatar" | "column" | "meta" | "name" | "time" | "bubble" | "body" | "files" | "actions" | "status"

/** Who wrote a message. */
export interface ChatAuthor {
  name: string
  /** Picture URL; initials (or `icon`) without one. */
  avatar?: string
  /** An icon in place of initials when there is no picture (an assistant's mark). */
  icon?: string
}
</script>

<script setup lang="ts">
/*
 * One turn of a chat: the person's own on one side, the assistant's or
 * someone else's on the other, with who wrote it, when, the files sent with
 * it, and room for its actions, status and the assistant's reasoning.
 *
 *   <LpChatMessage side="mine" :text="draft.text" :files="draft.files" :time="sentAt" />
 *   <LpChatMessage side="assistant" :author="bot" :text="answer" :streaming="!done">
 *     <template #trace><LpThinkingTrace :steps="steps" live :done="done" /></template>
 *     <template #actions><LpCopyButton :value="answer" /></template>
 *   </LpChatMessage>
 *
 * - `mine` sits at the end in a brand-tinted bubble, without an avatar;
 *   `assistant` reads full width as page text, beside its mark; `other` is a
 *   bubble at the start with the person's avatar and name.
 * - The text is Markdown (LpMarkdown, `streaming` passed on) unless `plain`;
 *   the default slot draws the body yourself. Files show as LpFileChips.
 * - `continued` (the same author's next turn) drops the avatar and the name,
 *   keeping their column when `author` or `#avatar` is given, as on the run's
 *   first turn, so a run of turns reads as one.
 * - `#trace` sits above the body (LpThinkingTrace), `#status` under it ("Sent",
 *   "Failed, retry"), `#actions` in a row under the turn, shown on hover and
 *   focus for finished turns and always on touch; `#avatar`, `#name` and
 *   `#time` replace those.
 * - The time is the clock, in the app's zone and hour cycle (`lpConfig({ time })`),
 *   with the full date on hover.
 * - A new turn rises and fades in on mount (none under reduced motion).
 */
import { computed, useSlots } from "vue"
import { useLocale } from "../composables/useLocale"
import { useMergedAttrs } from "../composables/useMergedClass"
import { intlHourCycle, useTimeConfig } from "../composables/useTimeConfig"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpAvatar from "./LpAvatar.vue"
import LpCollapse from "./LpCollapse.vue"
import LpFileChips from "./LpFileChips.vue"
import LpMarkdown from "./LpMarkdown.vue"
import type { ChipFile } from "./chipFile"
import { toEpoch } from "./timeSpan"

const props = withDefaults(
  defineProps<{
    /** Whose turn: the reader's own, the assistant's, or another person's. */
    side?: ChatMessageSide
    /** Who wrote it: name and picture. Not shown on `mine`. */
    author?: ChatAuthor
    /** The message, as Markdown (or plain text with `plain`). */
    text?: string
    /** The text is still arriving (LpMarkdown's `streaming`): caret, partial marks read as meant, actions held back. */
    streaming?: boolean
    /** Draw the text as it is, without Markdown. */
    plain?: boolean
    /** Files sent with it: Files in hand or sent ones (`{ name, size?, type?, url? }`). */
    files?: readonly ChipFile[]
    /** When it was sent: a Date, an ISO string or epoch ms. */
    time?: Date | string | number
    /** The same author's next turn: no avatar and name, the column kept. */
    continued?: boolean
    /** Something went wrong with it (not sent, the answer failed): the bubble takes the danger tone. */
    failed?: boolean
    /** Classes for the parts: root, avatar, column, meta, name, time, bubble, body, files, actions, status. */
    ui?: UiOverrides<ChatMessagePart>
  }>(),
  { side: "other", author: undefined, text: "", streaming: false, plain: false, files: () => [], time: undefined, continued: false, failed: false },
)

const slots = useSlots()
const locale = useLocale()
const timeConfig = useTimeConfig()

const epoch = computed(() => toEpoch(props.time))
const clock = computed(() => {
  if (!Number.isFinite(epoch.value)) return ""
  const zone = timeConfig.value.zoned ? { timeZone: timeConfig.value.timeZone } : {}
  return new Intl.DateTimeFormat(locale.value, { hour: "numeric", minute: "2-digit", ...intlHourCycle(timeConfig.value.hourCycle), ...zone }).format(epoch.value)
})
const fullDate = computed(() => {
  if (!Number.isFinite(epoch.value)) return ""
  const zone = timeConfig.value.zoned ? { timeZone: timeConfig.value.timeZone } : {}
  return new Intl.DateTimeFormat(locale.value, { dateStyle: "long", timeStyle: "short", ...zone }).format(epoch.value)
})
const iso = computed(() => (Number.isFinite(epoch.value) ? new Date(epoch.value).toISOString() : undefined))

const mine = computed(() => props.side === "mine")
const showAvatar = computed(() => !mine.value && (!!props.author || !!slots.avatar))
const showMeta = computed(() => !props.continued && ((!mine.value && (!!props.author || !!slots.name)) || !!clock.value || !!slots.time))
const hasBody = computed(() => !!slots.default || !!props.text)

const ui = useUi<ChatMessagePart>(
  "chatMessage",
  () => ({
    root: "group/msg flex w-full min-w-0 gap-3 animate-[lp-chat-in_var(--duration-medium)_var(--ease-emphasized)] motion-reduce:animate-none data-[side=mine]:flex-row-reverse",
    avatar: "mt-0.5 shrink-0",
    column: "flex min-w-0 flex-col gap-1 group-data-[side=mine]/msg:max-w-[min(36rem,85%)] group-data-[side=mine]/msg:items-end group-data-[side=other]/msg:max-w-[min(36rem,85%)] group-data-[side=assistant]/msg:flex-1",
    meta: "flex items-baseline gap-2 text-xs text-muted",
    name: "font-medium text-ink",
    time: "tabular-nums",
    bubble:
      "min-w-0 transition-colors duration-(--duration-medium) group-data-[side=mine]/msg:rounded-card group-data-[side=mine]/msg:rounded-se-inner group-data-[side=mine]/msg:bg-brand-soft group-data-[side=mine]/msg:px-3.5 group-data-[side=mine]/msg:py-2 group-data-[side=other]/msg:rounded-card group-data-[side=other]/msg:rounded-ss-inner group-data-[side=other]/msg:bg-surface-raised group-data-[side=other]/msg:px-3.5 group-data-[side=other]/msg:py-2 data-[failed]:bg-danger-soft",
    body: "",
    files: "",
    actions:
      "flex min-h-7 items-center gap-0.5 text-muted opacity-0 transition-opacity duration-(--duration-fast) group-hover/msg:opacity-100 group-focus-within/msg:opacity-100 [@media(hover:none)]:opacity-100 data-[shown]:opacity-100",
    status: "text-xs text-muted",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
const label = computed(() => [mine.value ? undefined : props.author?.name, clock.value].filter(Boolean).join(", ") || undefined)
</script>

<template>
  <article
    v-bind="rest"
    :class="rootClass"
    :data-side="side"
    :data-continued="continued ? '' : undefined"
    :data-streaming="streaming ? '' : undefined"
    :aria-label="label"
    :aria-busy="streaming ? 'true' : undefined"
    data-lp-chat-message
    data-part="root"
  >
    <div v-if="showAvatar" :class="[ui.avatar, 'w-7']" data-part="avatar" :aria-hidden="continued ? 'true' : undefined">
      <template v-if="!continued">
        <slot name="avatar" :author="author">
          <LpAvatar v-if="author" :src="author.avatar" :alt="author.name" :icon="author.icon" size="sm" />
        </slot>
      </template>
    </div>
    <div :class="ui.column" data-part="column">
      <div v-if="showMeta" :class="ui.meta" data-part="meta">
        <span v-if="!mine && (author || $slots.name)" :class="ui.name" data-part="name"><slot name="name" :author="author">{{ author?.name }}</slot></span>
        <slot name="time" :time="epoch" :clock="clock">
          <time v-if="clock" :class="ui.time" :datetime="iso" :title="fullDate" data-part="time">{{ clock }}</time>
        </slot>
      </div>
      <slot name="trace" />
      <div v-if="hasBody" :class="ui.bubble" :data-failed="failed ? '' : undefined" data-part="bubble">
        <div :class="ui.body" data-part="body">
          <slot>
            <p v-if="plain" class="whitespace-pre-wrap text-sm leading-6 text-ink [overflow-wrap:anywhere]">{{ text }}</p>
            <LpMarkdown v-else :text="text" :streaming="streaming" />
          </slot>
        </div>
      </div>
      <LpFileChips v-if="files.length" :files="files" :class="[ui.files, mine ? 'justify-end' : '']" data-part="files" />
      <div v-if="$slots.status" :class="ui.status" data-part="status"><slot name="status" /></div>
      <!-- Actions wait for the finished turn, then fold open under it rather than pushing the next turn down at once. -->
      <LpCollapse v-if="$slots.actions" :open="!streaming">
        <div :class="ui.actions" data-part="actions"><slot name="actions" /></div>
      </LpCollapse>
    </div>
  </article>
</template>

<style>
@keyframes lp-chat-in {
  from {
    opacity: 0;
    translate: 0 6px;
  }
}
</style>

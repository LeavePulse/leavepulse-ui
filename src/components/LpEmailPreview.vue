<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** The preview's parts, for its `ui` prop, `lpConfig({ ui: { emailPreview } })` and `[data-part]` CSS. */
export type EmailPreviewPart = "root" | "bar" | "stage" | "sheet" | "frame" | "text" | "notes" | "size"

/** A letter as `renderEmail` returns it. Over JSON, send a picture's `content` as base64. */
export interface EmailPreviewLetter {
  html: string
  text?: string
  images?: { cid: string; contentType: string; content: Uint8Array | string }[]
  size?: number
  warnings?: { message: string }[]
}

/** Wording of LpEmailPreview. */
export type EmailPreviewLabels = {
  /** What the frame with the letter is called. */
  letter: string
  text: string
  view: string
  desktop: string
  phone: string
  width: string
  light: string
  dark: string
  theme: string
  /** The switch that shows the letter as an app with pictures off does. */
  pictures: string
  /** "{size} KB of the 102 KB Gmail shows". */
  size: string
}
</script>

<script setup lang="ts">
/*
 * A letter the way mail apps show it: wide or on a phone, in light or dark,
 * with pictures or without, or its plain text. For a page where a team looks
 * over its emails before they are sent.
 *
 *   <LpEmailPreview :email="letter" />
 *
 * - `email` is what `renderEmail` from `@leavepulse/ui/email` returned, on the
 *   server or in a build script; nothing of that converter comes to the page.
 * - The letter sits in a frame of its own with scripts off, so its styles and
 *   the page's do not meet.
 * - What a mail app will not show, and the size against Gmail's limit, stand
 *   under it.
 */
import { computed, onBeforeUnmount, ref } from "vue"
import { nodeWindow } from "../composables/realm"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpAlert from "./LpAlert.vue"
import LpSegmented from "./LpSegmented.vue"
import LpSwitch from "./LpSwitch.vue"

const props = defineProps<{
  email: EmailPreviewLetter
  labels?: Partial<EmailPreviewLabels>
  /**
   * Classes per part: root, bar (the controls), stage (the space around the
   * letter), sheet (the letter's box, as wide as the screen it plays), frame,
   * text (the plain version), notes (the warnings), size.
   */
  ui?: UiOverrides<EmailPreviewPart>
}>()
/** Plain text instead of the letter. */
const view = defineModel<"letter" | "text">("view", { default: "letter" })
const width = defineModel<"desktop" | "phone">("width", { default: "desktop" })
const theme = defineModel<"light" | "dark">("theme", { default: "light" })
const pictures = defineModel<boolean>("pictures", { default: true })

const labels = useLabels<EmailPreviewLabels>(
  "emailPreview",
  { letter: "Letter", text: "Text", view: "What to show", desktop: "Computer", phone: "Phone", width: "Screen", light: "Light", dark: "Dark", theme: "Theme", pictures: "Pictures", size: "{size} KB of the 102 KB Gmail shows" },
  () => props.labels,
)
const ui = useUi<EmailPreviewPart>(
  "emailPreview",
  () => ({
    root: "flex w-full min-w-0 flex-col gap-4",
    bar: "flex flex-wrap items-center gap-3",
    stage: "min-w-0",
    sheet: "mx-auto overflow-hidden rounded-card border border-line transition-[max-width] duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] motion-reduce:transition-none",
    frame: "block w-full border-0",
    text: "m-0 max-w-full whitespace-pre-wrap break-words rounded-card border border-line bg-surface-raised p-4 font-mono text-sm text-ink",
    notes: "flex flex-col gap-2",
    size: "m-0 text-xs text-muted",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)

function base64(bytes: Uint8Array): string {
  let text = ""
  for (const byte of bytes) text += String.fromCharCode(byte)
  return btoa(text)
}
/* The dark rules are switched here rather than left to the frame: a page cannot tell a frame which scheme to prefer in every browser. */
const page = computed(() => {
  let html = props.email.html.replaceAll("(prefers-color-scheme:dark)", theme.value === "dark" ? "(min-width:0)" : "(max-width:0)").replaceAll("color-scheme:light dark", `color-scheme:${theme.value}`)
  // An app with pictures off never asks for them; a picture without an address shows its alt alone.
  if (!pictures.value) return html.replace(/<source\b[^>]*>/g, "").replace(/(<img\b[^>]*?) src="[^"]*"/g, "$1")
  for (const image of props.email.images ?? []) {
    const content = typeof image.content === "string" ? image.content : base64(image.content)
    html = html.replaceAll(`cid:${image.cid}`, `data:${image.contentType};base64,${content}`)
  }
  return html
})
const height = ref(480)
let watcher: ResizeObserver | undefined
function fit(event: Event) {
  const body = (event.target as HTMLIFrameElement).contentDocument?.body
  const letter = body?.lastElementChild
  if (!letter) return
  watcher?.disconnect()
  watcher = new (nodeWindow(letter).ResizeObserver)(() => {
    const next = Math.ceil(letter.getBoundingClientRect().height)
    if (next) height.value = next
  })
  watcher.observe(letter)
}
onBeforeUnmount(() => watcher?.disconnect())
const kilobytes = computed(() => (props.email.size === undefined ? null : Math.max(1, Math.round(props.email.size / 1024))))
</script>

<template>
  <div v-bind="rest" :class="rootClass" data-lp-email-preview data-part="root">
    <div :class="ui.bar" data-part="bar">
      <LpSegmented v-if="email.text" v-model="view" size="sm" :options="[{ value: 'letter', label: labels.letter }, { value: 'text', label: labels.text }]" :aria-label="labels.view" />
      <template v-if="view === 'letter' || !email.text">
        <LpSegmented v-model="width" size="sm" :options="[{ value: 'desktop', label: labels.desktop }, { value: 'phone', label: labels.phone }]" :aria-label="labels.width" />
        <LpSegmented v-model="theme" size="sm" :options="[{ value: 'light', label: labels.light }, { value: 'dark', label: labels.dark }]" :aria-label="labels.theme" />
        <LpSwitch v-if="email.images?.length" v-model="pictures" :label="labels.pictures" />
      </template>
    </div>
    <div :class="ui.stage" data-part="stage">
      <pre v-if="view === 'text' && email.text" :class="ui.text" data-part="text">{{ email.text }}</pre>
      <div v-else :class="ui.sheet" :style="{ maxWidth: width === 'phone' ? '392px' : '100%' }" data-part="sheet">
        <iframe :srcdoc="page" :title="labels.letter" sandbox="allow-same-origin" :class="ui.frame" :style="{ height: `${height}px` }" data-part="frame" @load="fit" />
      </div>
    </div>
    <div v-if="email.warnings?.length" :class="ui.notes" data-part="notes">
      <LpAlert v-for="note in email.warnings" :key="note.message" variant="warning">{{ note.message }}</LpAlert>
    </div>
    <p v-if="kilobytes !== null" :class="ui.size" data-part="size">{{ labels.size.replace("{size}", String(kilobytes)) }}</p>
  </div>
</template>

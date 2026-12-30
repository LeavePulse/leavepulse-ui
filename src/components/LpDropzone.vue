<script lang="ts">
// The consumer's `class` is merged into the root's own (below) rather than
// appended to it, so opt out of the automatic pass-through that would add it
// a second time, unmerged.
export default { inheritAttrs: false }

/** The dropzone's parts, for its `ui` prop, `lpConfig({ ui: { dropzone } })` and `[data-part]` CSS. */
export type DropzonePart = "root" | "frame" | "content" | "icon" | "title" | "hint" | "link" | "panel" | "refusals" | "refused"
</script>

<script setup lang="ts">
import { isElement, nodeWindow } from "../composables/realm"
/*
 * A place to put files: drop them, click to browse, or paste from the
 * clipboard.
 *
 * All three, because they are the same intent arriving by different routes and
 * a zone that only accepts one of them is the one people call broken. Paste in
 * particular is what a screenshot is: cropped with the OS tool, Ctrl+V, done —
 * there is no file on disk to browse for.
 *
 * Not tied to images. `accept` is passed to the input and used to filter what a
 * drop actually yields, so this is equally the place a YAML import or an
 * attachment lands.
 *
 * `links` adds the fourth thing people expect to put there: an address. It
 * arrives by the same routes. A picture dragged from another tab comes as a
 * URL, not a file (Chrome gives no file for a cross-origin image), a copied
 * address is pasted, and "or a link" in the zone turns it into an address
 * field in place, with no extra row the layout has to find room for. Only
 * http(s) addresses are taken; whether the address really serves the right
 * thing is the app's call, since a page cannot fetch most of them anyway.
 *
 * The press target is a BUTTON stretched under the content. It was a div with
 * a click handler first, which is invisible to a keyboard; then the whole zone
 * was the button, which left no room for the address field, since nothing
 * interactive may sit inside a button. The content sits above it and lets
 * clicks through, except the controls the zone itself puts there.
 *
 * A file the zone turns away (too big for `maxBytes`, or not of an `accept`ed
 * kind) is not dropped in silence: it lands in the zone as a small chip with
 * the reason, shakes its head, and falls out of the zone. The reason is read
 * out too, and the refusal is heard (useFileDrop's error sound). `refusals`
 * off leaves all of that to the app, which still gets the `rejected` event.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from "vue"
import { HINT_SIGNALS, noteDropzone } from "../composables/hintSignals"
import { hints } from "../composables/useHints"
import { useLabels } from "../composables/useLpConfig"
import FileRefusals, { FILE_REFUSALS_UI } from "./FileRefusals.vue"
import { LazyMenu, menuTarget, useMenuHost } from "../composables/menuHost"
import { joinMenus } from "./menuText"
import type { UseMenuItems } from "./menuItems"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { mergeClass, useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useReveal } from "../composables/useReveal"
import { PopoverAnchor, PopoverContent, PopoverPortal, PopoverRoot } from "reka-ui"
import DropzoneLinkField from "./DropzoneLinkField.vue"
import { PANEL_FIT, POPOVER_PANEL } from "./dropdown"
import PanelScrollbar from "./PanelScrollbar.vue"
import LpCollapse from "./LpCollapse.vue"
import LpIcon from "./LpIcon.vue"
import { inTextField } from "../composables/textEntry"
import { pastedFiles, useFileDrop, type FileRejection } from "../composables/useFileDrop"
import { splitDrop, type DroppedFolder } from "../composables/droppedFolders"
import { useOutsideGuard, usePortalTarget, useView, viewWindow } from "../composables/useView"


/** Wording of the dropzone's link entry. */
export type DropzoneLabels = {
  orLink: string
  placeholder: string
  done: string
  keys: string
  invalid: string
  /** A refused file over `maxBytes`. `{name}`, `{size}` and `{limit}`. */
  tooBig: string
  /** A refused file not of an `accept`ed kind. `{name}`. */
  wrongType: string
}

const props = withDefaults(
  defineProps<{
    /** Same syntax as the input's: "image/*", ".yaml,.yml". */
    accept?: string
    /** Take more than one at a time. */
    multiple?: boolean
    disabled?: boolean
    /**
     * A drag the page itself cannot see is over the zone. Desktop shells
     * (Tauri, Electron) often take file drags natively, and the page then gets
     * no dragenter or dragover at all, only the shell's own events; the app
     * hit-tests those and passes the answer here so the zone lights up the same.
     */
    dragOver?: boolean
    /**
     * Also accept a paste anywhere on the page, not only while focused.
     * Off by default: two zones both listening would each take the same
     * screenshot, and a page with one obvious target is the case for it.
     */
    pasteTarget?: boolean
    /** Largest file accepted, in bytes. Bigger ones are rejected, not silently
     *  dropped — a picture that vanishes reads as a broken uploader. */
    maxBytes?: number
    icon?: string
    title?: string
    hint?: string
    /**
     * How the well sits against what holds it. A drop target reads as a hole
     * in the surface, not a tile on top of it, so the default is darker than
     * the card — which is what a dashed border is already suggesting.
     * `flush` for a zone that fills a panel of its own, `soft` when it sits
     * directly on the page background and needs to lift off it instead.
     */
    tone?: "sunken" | "flush" | "soft"
    /** Draw the entrance when the zone first comes into view. */
    animate?: boolean
    /**
     * Also take an address: dropped from another page, pasted, or typed after
     * "or a link". Arrives as the `link` event.
     */
    links?: boolean
    /**
     * Also take whole folders dropped from the desktop. Each arrives in the
     * `folders` event with its files and their paths inside it, read through,
     * not filtered by `accept` or `maxBytes`: a folder is the app's to sort.
     * Loose files dropped with it go to `files` as usual. Off, a folder in a
     * drop is passed on as the browser gives it.
     */
    folders?: boolean
    /**
     * Show what was refused in the zone: each file as a chip with its reason
     * that shakes and drops out, read out as well. On by default; off when
     * the app says it its own way (the `rejected` event fires either way).
     */
    refusals?: boolean
    labels?: Partial<DropzoneLabels>
    /**
     * Classes for the parts: root (the zone, under the drag-over state), frame
     * (the dashed outline's svg), content (the default content's column), icon,
     * title, hint (the small line under it), link (the "or a link" button),
     * panel (the floating link field of a narrow zone), refusals (the row of
     * refused files), refused (each refused file's chip).
     */
    ui?: UiOverrides<DropzonePart>
    /**
     * The right-click menu on the zone (also Shift+F10 / the menu key):
     * Browse files, Paste from clipboard, Clear refused files. False leaves
     * the browser's own menu. Words: scope "menu".
     */
    menu?: boolean
    /** The app's own items, below the zone's. */
    menuItems?: ContextMenuItemDef[]
  }>(),
  {
    menu: true,
    accept: "",
    multiple: false,
    icon: "lucide:upload",
    title: "",
    hint: "",
    tone: "sunken",
    animate: true,
    refusals: true,
  },
)

const TONES = {
  sunken: "bg-surface",
  flush: "bg-surface-raised",
  soft: "bg-surface-soft",
} as const

// Entrance on arrival, not on mount — the kit's rule, and the reason a zone in
// a modal that opens later still draws rather than being found already there.
const { el: revealAnchor, revealed } = useReveal({ immediate: () => !props.animate })

const emit = defineEmits<{
  (e: "files", files: File[]): void
  /** Something was refused, and why — the caller decides how loudly to say so. */
  (e: "rejected", reason: FileRejection[]): void
  /** An http(s) address, when `links` is on. */
  (e: "link", url: string): void
  /**
   * Before the file picker opens (a click, Enter, the menu, `browse()`).
   * `event.preventDefault()` keeps it closed, for an app that opens its own.
   */
  (e: "browse", event: Event): void
  /** Folders dropped from the desktop, when `folders` is on. */
  (e: "folders", folders: DroppedFolder[]): void
}>()

const labels = useLabels<DropzoneLabels>(
  "dropzone",
  {
    orLink: "or a link",
    placeholder: "https://…",
    done: "Add",
    keys: "Enter to add · Esc to go back",
    invalid: "That is not a link: it should start with http:// or https://",
    tooBig: "{name} is too big: {size}, up to {limit}",
    wrongType: "{name} is not a kind of file this takes",
  },
  () => props.labels,
)

const input = ref<HTMLInputElement | null>(null)
// Drag-over, `accept`, `maxBytes` and `multiple` are shared with the chat
// composer's attachments (useFileDrop), so a drop and a browse agree.
const {
  over,
  onDragOver,
  onDragLeave,
  onDrop: endDrop,
  take,
} = useFileDrop({
  accept: () => props.accept,
  maxBytes: () => props.maxBytes,
  multiple: () => props.multiple,
  disabled: () => props.disabled,
  dragOver: () => props.dragOver,
  onFiles: (files) => emit("files", files),
  onRejected: (refused) => {
    if (props.refusals) refusals.value?.show(refused)
    emit("rejected", refused)
  },
})

/* Refused files, shown and said in the zone (FileRefusals, shared with every place files are attached to). */
const refusals = ref<InstanceType<typeof FileRefusals> | null>(null)
const refusalLabels = computed(() => ({ tooBig: labels.value.tooBig, wrongType: labels.value.wrongType }))

/** The address in a string, if the whole of it is one http(s) address. */
function addressIn(text: string | undefined | null): string | null {
  const value = text?.trim()
  if (!value || /\s/.test(value)) return null
  try {
    const url = new URL(value)
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null
  } catch {
    return null
  }
}

/*
 * What a drag without files points at. A picture dragged out of a page brings
 * the page's markup, and its <img src> is the picture itself, while the
 * uri-list may be the page around it (a search result links to the site). So
 * for an image zone the picture wins; otherwise the first listed address.
 */
function droppedAddress(data: DataTransfer): string | null {
  const html = data.getData("text/html")
  const fromImage = html ? new DOMParser().parseFromString(html, "text/html").querySelector("img")?.getAttribute("src") : null
  const list = data.getData("text/uri-list").split(/\r?\n/).find((line) => line && !line.startsWith("#"))
  const wantsImage = !props.accept || /image\//.test(props.accept)
  const ordered = wantsImage ? [fromImage, list, data.getData("text/plain")] : [list, data.getData("text/plain"), fromImage]
  for (const candidate of ordered) {
    const url = addressIn(candidate)
    if (url) return url
  }
  return null
}

// A picture dragged out of some pages is inlined as data: rather than linked;
// that is a file in all but name, so it goes the file route.
async function inlinePicture(data: DataTransfer): Promise<File | null> {
  const html = data.getData("text/html")
  const src = html ? new DOMParser().parseFromString(html, "text/html").querySelector("img")?.getAttribute("src") : null
  if (!src?.startsWith("data:image/")) return null
  const blob = await (await fetch(src)).blob()
  return new File([blob], `image.${blob.type.split("/")[1] ?? "png"}`, { type: blob.type })
}

async function onDrop(event: DragEvent) {
  const data = endDrop(event)
  if (!data) return
  direct()
  if (props.folders) {
    const split = splitDrop(data)
    if (split.hasFolders) {
      if (split.files.length) take(split.files)
      const folders = await split.folders
      if (folders.length) emit("folders", folders)
      return
    }
  }
  if (data.files.length) return take(data.files)
  if (!props.links) return
  const url = droppedAddress(data)
  if (url) return emit("link", url)
  const inlined = await inlinePicture(data)
  if (inlined) take([inlined])
}

function onPaste(event: ClipboardEvent) {
  const files = pastedFiles(event)
  // Only swallow the paste when it actually carried something for the zone: a
  // paste into a field that happens to sit inside it must still reach the
  // field. A copied picture brings its file and its address; the file wins.
  if (files.length) {
    event.preventDefault()
    direct()
    return take(files)
  }
  const url = props.links ? addressIn(event.clipboardData?.getData("text/plain")) : null
  if (!url || props.disabled) return
  event.preventDefault()
  direct()
  emit("link", url)
}

/*
 * Typing an address. The zone's content gives way to the field, so the zone
 * keeps its place and size; Enter adds, Escape or leaving the field puts the
 * zone back. A click on the zone around the field also only closes it: the
 * file dialog opening under a half-typed address would lose it.
 */
// Bindable (v-model:linking) so a page can open the field itself, a tour
// step or a demo showing that an address works too.
const linking = defineModel<boolean>("linking", { default: false })
const draft = ref("")
const invalid = ref(false)
const linkField = ref<InstanceType<typeof DropzoneLinkField> | null>(null)

// Narrower than this, the field and its button would not fit in the zone.
const IN_PLACE_MIN = 280
const floating = ref(false)
const pressTarget = ref<HTMLButtonElement | null>(null)

// The zone keeps its height while the field stands in for its content, so
// nothing below it moves when an address is being typed.
const heldHeight = ref<number | null>(null)

function measure() {
  const zone = revealAnchor.value as HTMLElement | null
  floating.value = (zone?.offsetWidth ?? 0) < IN_PLACE_MIN
  heldHeight.value = floating.value ? null : (zone?.offsetHeight ?? null)
}

// Focus goes to the field only when the person opened it: one opened by the
// page must not pull focus away from wherever they are.
let byUser = false
function startLink() {
  if (!props.links || props.disabled) return
  byUser = true
  measure()
  linking.value = true
  invalid.value = false
}
watch(
  linking,
  (open) => {
    if (open && !byUser) measure()
    if (!open) byUser = false
  },
  { flush: "sync" },
)

// Released only once the zone's own content is back: between the field fading
// out and the content fading in the zone is empty, and without the hold it
// would collapse for that moment and jump back.
function contentBack() {
  if (!linking.value) heldHeight.value = null
}

// The field arrives only after the zone's content has faded out, later than
// the next tick, so it takes focus when it is actually there.
watch(linkField, (field) => {
  if (field && linking.value && byUser) field.focus()
})

function stopLink(refocus = true) {
  linking.value = false
  draft.value = ""
  invalid.value = false
  if (refocus) void nextTick(() => pressTarget.value?.focus())
}

function addLink() {
  const url = addressIn(draft.value)
  if (!url) {
    invalid.value = true
    linkField.value?.focus()
    return
  }
  emit("link", url)
  stopLink()
}

function onLinkKey(event: KeyboardEvent) {
  if (event.key === "Enter") {
    event.preventDefault()
    addLink()
  } else if (event.key === "Escape") {
    event.preventDefault()
    event.stopPropagation()
    stopLink()
  }
}

function onLinkLeave(event: FocusEvent) {
  const to = event.relatedTarget as Node | null
  // Into the zone's own press target: its click closes the field, and closing
  // here first would let that same click open the file dialog.
  if (to && (to === pressTarget.value || (event.currentTarget as HTMLElement).contains(to))) return
  if (!draft.value.trim()) stopLink(false)
}

watch(draft, () => (invalid.value = false))

/*
 * Every way of opening the picker goes through here, and `browse` is asked
 * first: an app with its own picker (a desktop shell's file dialog,
 * showOpenFilePicker) calls preventDefault and opens that instead, then hands
 * what it got to the zone the same way a drop does.
 */
function browse() {
  const event = new Event("browse", { cancelable: true })
  emit("browse", event)
  if (!event.defaultPrevented) input.value?.click()
}

function press() {
  if (linking.value) return stopLink()
  browse()
}

const contentId = useId()

// Usage for `dropzoneTip`: someone who keeps going through the file dialog
// and never drops or pastes gets told that the zone takes both.
function direct() {
  hints.use(HINT_SIGNALS.dropzoneDirect)
}

function onPicked(event: Event) {
  const el = event.target as HTMLInputElement
  if (el.files?.length) {
    hints.use(HINT_SIGNALS.dropzoneBrowse)
    const zone = revealAnchor.value
    if (isElement(zone)) noteDropzone(zone)
  }
  take(el.files)
  // Cleared so picking the same file twice in a row fires again — otherwise
  // "I chose the wrong one, let me redo it" silently does nothing.
  el.value = ""
}

function windowPaste(event: ClipboardEvent) {
  // Already taken by the zone itself, which the paste bubbled up from.
  if (props.disabled || event.defaultPrevented) return
  // A paste aimed at somewhere you can type belongs to that thing.
  if (inTextField(event.target)) return
  onPaste(event)
}

const view = useView()
let listening = false
function listen(on: boolean) {
  if (on === listening || typeof window === "undefined") return
  listening = on
  // A paste stays in the document it happened in: inside an LpFrame, that one.
  const win = viewWindow(view.value)
  if (on) win.addEventListener("paste", windowPaste)
  else win.removeEventListener("paste", windowPaste)
}
let mounted = false
onMounted(() => {
  mounted = true
  listen(props.pasteTarget)
  measureRadius()
})
watch(
  () => props.pasteTarget,
  (on) => mounted && listen(on),
)
onBeforeUnmount(() => {
  mounted = false
  listen(false)
})

function menuFor(m: UseMenuItems): ContextMenuItemDef[] {
  return [
    { label: m.labels.value.browse, icon: "lucide:folder-open", onSelect: browse },
    m.pasteFilesItem((files) => {
      direct()
      take(files)
    }),
    ...(props.refusals ? [{ ...m.clearItem(() => refusals.value?.clear(), !refusals.value?.count, m.labels.value.clearRefused), separatorBefore: true }] : []),
  ]
}
const menuHost = useMenuHost(
  (event) => {
    const target = menuTarget(event)
    return target && (props.menu && !props.disabled) ? target : null
  },
  (m) => joinMenus(menuFor(m), props.menuItems),
)

defineExpose({ browse, link: startLink })

// The zone is a full-width block with generous padding by default, which is
// the right shape on a page and the wrong one in a sidebar — `class="w-40"`
// and `class="py-2"` have to be able to say so. The drag/reveal state classes
// go through the same merge so there is a single class source on the root.
const ui = useUi<DropzonePart>(
  "dropzone",
  () => ({
    root: [
      "lp-dropzone relative flex w-full flex-col items-center justify-center gap-2 rounded-card px-6 py-8 text-center lp-state has-[>.lp-dropzone__press:focus-visible]:ring-2 has-[>.lp-dropzone__press:focus-visible]:ring-ring",
      props.disabled ? "cursor-not-allowed opacity-55" : "",
      TONES[props.tone],
    ].join(" "),
    frame: "lp-dropzone__frame pointer-events-none absolute inset-0 size-full",
    content: "pointer-events-none relative flex w-full flex-1 flex-col items-center justify-center gap-[inherit]",
    icon: "text-muted transition-transform duration-[var(--duration-fast)] ease-[var(--ease-emphasized)] motion-reduce:transition-none",
    title: "text-sm font-medium text-ink",
    hint: "text-xs text-muted",
    link: "pointer-events-auto rounded-inner font-medium text-brand underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none",
    panel: [POPOVER_PANEL, PANEL_FIT, "z-(--z-popover) w-80 rounded-card p-3 outline-none"].join(" "),
    ...FILE_REFUSALS_UI,
  }),
  () => props.ui,
)
// The drag-over wash replaces the tone's background, as it always has.
const { class: rootClass, attrs: rest } = useMergedAttrs(() =>
  mergeClass(
    ui.value.root,
    over.value ? "bg-brand-soft lp-dropzone--over" : "",
    props.animate && !revealed.value ? "lp-dropzone--waiting" : "",
  ),
)

// The dashed frame is an SVG rect, which cannot inherit the box's
// border-radius: a zone rounded by the consumer (`rounded-control`) kept the
// card's curve on its dashes while the background clipped tighter. The kit's
// own rounding stays a live token, so a theme that changes it still applies.
const measuredRadius = ref("")
const frameRadius = computed(() =>
  rootClass.value.split(/\s+/).includes("rounded-card") || !measuredRadius.value
    ? "var(--radius-card)"
    : measuredRadius.value,
)
function measureRadius() {
  const zone = revealAnchor.value as HTMLElement | null
  if (zone) measuredRadius.value = nodeWindow(zone).getComputedStyle(zone).borderTopLeftRadius
}
watch(rootClass, () => nextTick(measureRadius))

// Overlays open in the window this component renders in (an LpFrame's, inside one).
const portalTo = usePortalTarget()
// What happens in another document (the page around a frame, or a frame in
// the page) is not "outside" for this layer.
const guardOutside = useOutsideGuard()
</script>

<template>
  <div
    ref="revealAnchor"
    :class="rootClass"
    data-lp-dropzone
    data-part="root"
    :aria-disabled="disabled || undefined"
    :style="heldHeight ? { minHeight: `${heldHeight}px` } : undefined"
    @dragenter.prevent="onDragOver"
    @dragover.prevent="onDragOver"
    @dragleave="onDragLeave"
    @drop.prevent="onDrop"
    @contextmenu="menuHost.onContextMenu"
  >
    <button
      ref="pressTarget"
      type="button"
      class="lp-dropzone__press absolute inset-0 rounded-[inherit] focus-visible:outline-none disabled:cursor-not-allowed"
      :disabled="disabled"
      :aria-labelledby="rest['aria-label'] ? undefined : contentId"
      v-bind="rest"
      @click="press"
      @paste="onPaste"
    />
    <!-- The border is drawn rather than declared, because `border-style:
         dashed` cannot be moved: a CSS border has no dash offset to animate.
         At rest it is a plain dashed outline; while something is being dragged
         over it the dashes travel, which answers "yes, let go here" to
         peripheral vision — the pointer is what the person is watching, not
         this box. -->
    <svg
      aria-hidden="true"
      :class="ui.frame"
      data-part="frame"
    >
      <rect
        x="0.5"
        y="0.5"
        :style="{ width: 'calc(100% - 1px)', height: 'calc(100% - 1px)', rx: frameRadius }"
        fill="none"
        stroke-width="1"
        stroke-dasharray="6 5"
      />
    </svg>

    <Transition
      mode="out-in"
      enter-active-class="transition-[opacity,translate] duration-[var(--duration-fast)] ease-[var(--ease-emphasized)] motion-reduce:transition-none"
      leave-active-class="transition-opacity duration-[var(--duration-fast)] ease-out motion-reduce:transition-none"
      enter-from-class="opacity-0 translate-y-1"
      leave-to-class="opacity-0"
      @after-enter="contentBack"
    >
      <div
        v-if="linking && !floating"
        key="link"
        class="relative z-10 flex w-full max-w-md"
        @focusout="onLinkLeave"
      >
        <DropzoneLinkField ref="linkField" v-model="draft" :invalid="invalid" :labels="labels" @add="addLink" @key="onLinkKey" />
      </div>
      <div
        v-else
        :id="contentId"
        key="zone"
        :class="ui.content"
        data-part="content"
      >
        <slot :over="over" :start-link="startLink">
          <LpIcon
            :name="icon"
            :size="22"
            :class="[ui.icon, over ? 'scale-110 text-brand' : '']"
            data-part="icon"
          />
          <span v-if="title" :class="ui.title" data-part="title">{{ title }}</span>
          <!-- Switching `links` slides the link in after the hint, or folds the whole line when it is all there is. -->
          <LpCollapse :open="!!hint || links" class="flow-root">
            <span :class="ui.hint" data-part="hint">
              {{ hint }}<LpCollapse :open="links" axis="width" class="inline-flex align-baseline">
                <span class="whitespace-pre"><template v-if="hint">{{ " · " }}</template><button
                  type="button"
                  :class="ui.link"
                  data-part="link"
                  :disabled="disabled || !links"
                  @click.stop="startLink"
                >{{ labels.orLink }}</button></span>
              </LpCollapse>
            </span>
          </LpCollapse>
        </slot>
      </div>
    </Transition>

    <!-- A zone too narrow for the field (a thumbnail beside its controls)
         keeps its picture and opens the field under itself instead. -->
    <PopoverRoot :open="linking && floating" @update:open="(open: boolean) => !open && stopLink(false)">
      <!-- Positioned by `reference`; its own empty element must not be a flex
           item, or the zone's gap adds a strip under the content. -->
      <PopoverAnchor :reference="revealAnchor ?? undefined" class="hidden" />
      <PopoverPortal :to="portalTo">
        <PopoverContent
          @interact-outside="guardOutside"
          @escape-key-down="guardOutside"
          :collision-padding="8"
          side="bottom"
          align="start"
          :side-offset="6"
          :class="ui.panel"
          data-part="panel"
          @open-auto-focus.prevent
        >
        <PanelScrollbar />
          <DropzoneLinkField ref="linkField" v-model="draft" :invalid="invalid" :labels="labels" @add="addLink" @key="onLinkKey" />
        </PopoverContent>
      </PopoverPortal>
    </PopoverRoot>

    <!-- Refused files: seen here, heard through its live region. -->
    <FileRefusals ref="refusals" :ui="ui" :labels="refusalLabels" :max-bytes="maxBytes" />

    <input
      ref="input"
      type="file"
      class="hidden"
      :accept="accept || undefined"
      :multiple="multiple"
      :disabled="disabled"
      @change="onPicked"
      @click.stop
    >
    <LazyMenu v-if="menuHost.wanted.value" v-bind="menuHost.props" />
  </div>
</template>

<style scoped>
.lp-dropzone__frame rect {
  stroke: var(--color-line);
  transition: stroke var(--duration-fast) linear;
}

.lp-dropzone:hover .lp-dropzone__frame rect {
  stroke: var(--color-line-strong);
}

/* Marching ants, and only while a drag is in flight. At rest this would be a
   loop nobody asked for, running for as long as the page is open and competing
   with every other thing on it; under a drag it is the answer to "can I let go
   here". One dash period per cycle, so the travel is continuous rather than
   jumping back at the seam. */
.lp-dropzone--over .lp-dropzone__frame rect {
  stroke: var(--color-brand);
  animation: lp-dropzone-ants 500ms linear infinite;
}

@keyframes lp-dropzone-ants {
  to {
    stroke-dashoffset: -11;
  }
}

/* The dashes fade in and the block settles up a few pixels. */
.lp-dropzone {
  --rise: 6px;
  /*
   * `backwards`, not `both`: an entrance that stays filled after its end keeps
   * hold of the opacity, and the fade of `disabled` cut in one frame.
   */
  animation: rise-in var(--duration-slow) var(--ease-settle) backwards;
}

.lp-dropzone--waiting {
  opacity: 0;
  animation: none;
}

@media (prefers-reduced-motion: reduce) {
  .lp-dropzone,
  .lp-dropzone--waiting {
    opacity: 1;
    transform: none;
    animation: none;
  }

  /* The ants stop, the colour stays: the brand stroke is what says "drop
     here", and it says it standing still. */
  .lp-dropzone--over .lp-dropzone__frame rect {
    animation: none;
  }
}
</style>

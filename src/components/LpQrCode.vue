<script lang="ts">
// The consumer's `class` is merged into the root's own, so the automatic
// pass-through that would add it a second time, unmerged, is off.
export default { inheritAttrs: false }

/** LpQrCode's parts, for its `ui` prop, `lpConfig({ ui: { qrCode } })` and `[data-part]` CSS. */
export type QrCodePart = "root" | "frame" | "code" | "modules" | "logo" | "actions" | "error"

/** Wording of the QR code. */
export type QrCodeLabels = {
  /** The picture's accessible name, before the encoded text. */
  code: string
  copy: string
  download: string
  /** Shown in place of the code when the text is too long for one. */
  tooLong: string
}
</script>

<script setup lang="ts">
/*
 * A QR code for a string, drawn as crisp SVG from the kit's own encoder
 * (qrcode.ts): no canvas, no network, no dependency. One path of whole-module
 * rectangles with `crispEdges`, so it stays sharp at any size and zoom.
 *
 * Colours come from the theme: the modules in ink on the surface. A scanner
 * wants dark modules on a light ground, so under a dark theme `palette="auto"`
 * (the default) swaps the two tokens rather than drawing a negative (it reads
 * the theme's mode from the `data-theme-mode` hint on the root); `theme`
 * keeps ink on surface as they are, `paper` is black on white whatever the
 * theme (for a code that will be photographed off a dim screen or printed).
 *
 * A logo (the `logo` slot or `icon`) sits in a cleared square in the middle,
 * and the error correction rises to H so the covered modules are recovered.
 * `actions` adds Copy (the text) and Download (an SVG file, black on white).
 */
import { computed } from "vue"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { downloadFile } from "./exportData"
import LpButton from "./LpButton.vue"
import LpCopyButton from "./LpCopyButton.vue"
import LpIcon from "./LpIcon.vue"
import { encodeQr, qrPath, qrSvg, type QrEcc, type QrMatrix } from "./qrcode"

const props = withDefaults(
  defineProps<{
    /** The text to encode (a link, a code, any UTF-8). */
    value: string
    /** Width and height in px, quiet zone included. */
    size?: number
    /** Quiet zone around the code, in modules. 4 is the standard's; 2 reads on most phones. */
    margin?: number
    /** Error-correction level (L, M, Q, H). Raised for free while the code stays the same size, and to H under a logo. */
    ecc?: QrEcc
    /** `auto`: dark modules on a light ground in every theme. `theme`: ink on surface as they are. `paper`: black on white. */
    palette?: "auto" | "theme" | "paper"
    /** An icon in the middle (any LpIcon name); the `logo` slot takes markup instead. */
    icon?: string
    /** The picture's accessible name. Unset: the "QR code" label and the text. */
    label?: string
    /** Copy and Download buttons under the code: true for both, or a list. */
    actions?: boolean | ("copy" | "download")[]
    /** The downloaded file's name. */
    filename?: string
    labels?: Partial<QrCodeLabels>
    /** Classes for the parts: root, frame (the box of code and logo), code (the svg), modules (the dark path), logo, actions, error. */
    ui?: UiOverrides<QrCodePart>
  }>(),
  { size: 192, margin: 4, ecc: "M", palette: "auto", actions: false, filename: "qr-code.svg" },
)

const slots = defineSlots<{
  /** Markup in the middle of the code (a brand mark); raises the error correction to H. */
  logo?: () => unknown
}>()

const text = useLabels<QrCodeLabels>("qrCode", { code: "QR code", copy: "Copy text", download: "Download", tooLong: "Too long for a QR code" }, () => props.labels)

const hasLogo = computed(() => !!props.icon || !!slots.logo)
const qr = computed<QrMatrix | null>(() => {
  try {
    return encodeQr(props.value, { ecc: hasLogo.value ? "H" : props.ecc })
  } catch {
    return null
  }
})
const view = computed(() => (qr.value ? qr.value.size + props.margin * 2 : 1))
/* The logo's square in modules: about a fifth of the side, odd so it centres on a module. */
const logoModules = computed(() => {
  if (!hasLogo.value || !qr.value) return 0
  const n = Math.round(qr.value.size * 0.22)
  return n % 2 ? n : n + 1
})
const logoFrom = computed(() => (qr.value ? (qr.value.size - logoModules.value) / 2 : 0))
const path = computed(() => {
  if (!qr.value) return ""
  const from = logoFrom.value
  const to = from + logoModules.value
  return qrPath(qr.value.modules, props.margin, logoModules.value ? (x, y) => x >= from && x < to && y >= from && y < to : undefined)
})
const logoPx = computed(() => (logoModules.value * props.size) / view.value)
const name = computed(() => props.label ?? `${text.value.code}: ${props.value}`)
const shown = computed(() => (props.actions === true ? ["copy", "download"] : props.actions || []))

function download() {
  downloadFile(props.filename, qrSvg(props.value, { ecc: props.ecc, margin: props.margin, size: 512 }), "image/svg+xml")
}

const ui = useUi<QrCodePart>(
  "qrCode",
  () => ({
    root: "lp-qr inline-flex flex-col items-center gap-2",
    frame: "relative grid shrink-0 place-items-center overflow-hidden rounded-inner",
    code: "block size-full",
    modules: "animate-[fade-in_var(--duration-medium)_ease] fill-(--lp-qr-dark) transition-[fill] duration-medium motion-reduce:animate-none motion-reduce:transition-none",
    logo: "absolute grid place-items-center overflow-hidden rounded-inner bg-(--lp-qr-light) text-(--lp-qr-dark) transition-colors duration-medium",
    actions: "flex items-center gap-1",
    error: "grid size-full place-items-center bg-surface-soft p-4 text-center text-xs text-muted",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div :class="rootClass" :data-palette="palette" data-lp-qr data-part="root" v-bind="rest">
    <div :class="ui.frame" :style="{ width: `${size}px`, height: `${size}px` }" data-part="frame">
      <svg
        v-if="qr"
        :class="ui.code"
        :viewBox="`0 0 ${view} ${view}`"
        shape-rendering="crispEdges"
        role="img"
        :aria-label="name"
        :data-version="qr.version"
        :data-ecc="qr.ecc"
        data-part="code"
      >
        <rect :width="view" :height="view" class="fill-(--lp-qr-light) transition-[fill] duration-medium motion-reduce:transition-none" />
        <!-- Keyed by the text: a new code fades in rather than snapping module by module. -->
        <path :key="value" :d="path" :class="ui.modules" data-part="modules" />
      </svg>
      <div v-else :class="ui.error" role="img" :aria-label="text.tooLong" data-part="error">{{ text.tooLong }}</div>
      <div
        v-if="qr && hasLogo"
        :class="ui.logo"
        :style="{ width: `${logoPx}px`, height: `${logoPx}px` }"
        aria-hidden="true"
        data-part="logo"
      >
        <slot name="logo"><LpIcon :name="icon!" :size="Math.round(logoPx * 0.62)" /></slot>
      </div>
    </div>
    <div v-if="shown.length" :class="ui.actions" data-part="actions">
      <LpCopyButton v-if="shown.includes('copy')" :value="value" size="sm" variant="ghost" :label="text.copy" />
      <LpButton v-if="shown.includes('download') && qr" size="sm" variant="ghost" icon="lucide:download" :aria-label="text.download" :title="text.download" @click="download" />
    </div>
  </div>
</template>

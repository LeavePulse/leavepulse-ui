<script lang="ts">
// The consumer's `class` is merged into the root's own (below) rather than
// appended to it, so opt out of the automatic pass-through that would add it
// a second time, unmerged.
export default { inheritAttrs: false }

/** Wording of LpOtpInput. */
export type OtpInputLabels = {
  /** The capsule the cells fuse into on a correct code, and what is announced. */
  verified: string
  /** Announced when the code is refused, as the digits drain out. */
  rejected: string
  /** One cell's accessible name: {n} is its place, {total} the length. */
  cell: string
}

/** The one-time code field's parts, for its `ui` prop, `lpConfig({ ui: { otpInput } })` and `[data-part]` CSS. */
export type OtpInputPart = "root" | "cell" | "input" | "glyph" | "caret" | "separator" | "capsule" | "verified"
</script>

<script setup lang="ts">
/*
 * One-time-code input (TOTP / 2FA). A row of single-character cells with the
 * usual OTP ergonomics — auto-advance, backspace-to-previous, and pasting the
 * whole code spreads it across the cells — all from reka PinInput.
 *
 * The kit-facing model is a single STRING (the joined code), not reka's per-cell
 * array: `v-model` is "123456", and @complete fires that string once every cell
 * is filled. Digits-only by default (TOTP); flip `alphanumeric` for backup codes.
 *
 * The cells share the row rather than keeping a fixed size: each grows to its
 * size's width and no further, and shrinks with the row when the container is
 * narrower, so eight cells fit a phone instead of running off its edge.
 *
 * Motion (none of it under reduced motion, where the states simply change):
 * - A typed character rises into its cell and the cell swells and settles.
 * - The caret in the empty focused cell breathes on a slow loop (the input's
 *   own caret is hidden: the characters are drawn over the cells, the real
 *   inputs underneath keep every key, paste and autofill as before).
 * - `v-model:status="'success'"`: the cells slide to the middle and fuse, under
 *   the shared goo filter (GooFilter), into one "✓ Verified" capsule. Only a
 *   layer of plain shapes is filtered; the words sit crisp above it.
 * - `v-model:status="'error'"`: a shiver runs down the row, then the
 *   characters drain out and the code is cleared (`v-model` becomes ""), focus
 *   on the first cell. Typing again sets the status back to "idle".
 */
import FieldWrapper from "./FieldWrapper.vue"
import GooFilter from "./GooFilter.vue"
import LpIcon from "./LpIcon.vue"
import LpLiveRegion from "./LpLiveRegion.vue"
import { PinInputInput, PinInputRoot } from "reka-ui"
import { computed, nextTick, onMounted, ref, useId, watch } from "vue"
import { prefersReducedMotion } from "../composables/easing"
import { nodeWindow } from "../composables/realm"
import { useAnnounce } from "../composables/useAnnounce"
import { useLabels } from "../composables/useLpConfig"
import { useSound } from "../sound/useSound"
import { useOwnField, mergeDescribedBy } from "../composables/useField"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { codeFromText, groupBreaks, joinCells, splitCode, upperCells, type OtpCells } from "./otp"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import { fillLabel, joinMenus, useMenuItems } from "./menuItems"

const props = withDefaults(
  defineProps<{
    /** The code as one string, e.g. "123456". Bind with v-model. */
    modelValue?: string
    /** Number of cells. */
    length?: number
    disabled?: boolean
    /** Take the cursor when the field appears: a form that turned from the password to the code. */
    autofocus?: boolean
    /** The code's name, shown above the cells as LpInput's label is. Without it name the code with `aria-label` or an LpFormField. */
    label?: string
    /** A line under the cells: where the code was sent, how long it lives. */
    hint?: string
    /** Marks the label and the cells as required. */
    required?: boolean
    /** Mask entered characters (•) — for sensitive codes. */
    mask?: boolean
    /** Allow letters too (backup codes). Default: digits only (TOTP). */
    alphanumeric?: boolean
    /**
     * Turn typed letters into capitals, and open a phone's keyboard in capitals.
     * Default: on with `alphanumeric`, where codes are printed in capitals and
     * compared without regard to case; pass `false` for a case-sensitive code.
     */
    uppercase?: boolean
    /**
     * Draw a separator after every `group` cells (e.g. 3 for "123-456"), or
     * after blocks of the exact sizes given (`[4, 6, 5]`), as LpCodeDisplay's
     * `groups` splits the printed code.
     */
    group?: number | number[]
    /** Error state — tints the cells red (e.g. wrong code). */
    invalid?: boolean
    /** A message under the control, as on LpInput: it marks it invalid and shows under it (what `form.field()` hands it). */
    error?: string
    size?: "sm" | "md" | "lg"
    labels?: Partial<OtpInputLabels>
    /**
     * Class overrides per part: root (the row), cell (one character's place), input
     * (its box), glyph (the drawn character), caret, separator (the dash between
     * groups), capsule (the pill the cells fuse into), verified (the words on it).
     */
    ui?: UiOverrides<OtpInputPart>
    /**
     * The right-click menu (also Shift+F10 / the menu key): Paste code (the
     * code is picked out of the clipboard's text: "Your code: 123 456"),
     * Copy (not with `mask`), Clear. False leaves the browser's own menu.
     */
    menu?: boolean
    /** The app's own items, below the field's. */
    menuItems?: ContextMenuItemDef[]
  }>(),
  { ui: undefined, length: 6, size: "md", alphanumeric: false, uppercase: undefined, menu: true },
)

const emit = defineEmits<{
  (e: "update:modelValue", value: string): void
  /** Fired once every cell is filled. Carries the full joined code. */
  (e: "complete", value: string): void
}>()

/**
 * How the code fared: "success" fuses the cells into a "Verified" capsule,
 * "error" shivers the row and drains the code out; "idle" is plain entry.
 * Bind with `v-model:status`: typing after a refusal sets it back to "idle".
 */
const status = defineModel<"idle" | "success" | "error">("status", { default: "idle" })

const upper = computed(() => props.alphanumeric && (props.uppercase ?? true))

// reka models the value as an array of per-cell strings; we bridge to a single
// string at the boundary so callers never touch the array shape.
//
// The cells are kept here, positions and all, rather than re-split from the
// string on every render: clearing a middle cell leaves a gap the string cannot
// express, and re-splitting it shifted every later digit one cell left. The
// cells are only rebuilt when the model changes from outside.
const local = ref<OtpCells>(splitCode(props.modelValue, props.length))
let emitted = props.modelValue ?? ""
watch(
  () => props.modelValue ?? "",
  (value) => {
    if (value === emitted) return
    emitted = value
    local.value = splitCode(value, props.length)
  },
)
watch(
  () => props.length,
  (length) => {
    local.value = local.value.slice(0, length)
  },
)
// Typed as reka's text-mode array; numeric mode holds numbers and holes, which
// the helpers in ./otp are written for.
const cells = computed<string[]>({
  get: () => local.value as string[],
  set: (arr) => {
    if (phase.value === "drain" && joinCells(arr)) {
      phase.value = "idle"
      if (status.value === "error") status.value = "idle"
    }
    local.value = upper.value ? upperCells(arr) : arr
    emitted = joinCells(local.value)
    emit("update:modelValue", emitted)
  },
})

const { field, wrapper, ownAttrs } = useOwnField(() => ({
  label: props.label,
  hint: props.hint,
  error: props.error,
  required: props.required,
  invalid: props.invalid,
  disabled: props.disabled,
}))

function onComplete(arr: OtpCells) {
  emit("complete", joinCells(upper.value ? upperCells(arr) : arr))
}

const breaks = computed(() => groupBreaks(props.length, props.group))

// The right-click menu: Paste code, Copy, Clear.
const shared = useMenuItems()
function pasteCode(text: string) {
  const code = codeFromText(text, props.length, props.alphanumeric)
  if (!code) return
  cells.value = splitCode(code, props.length)
  if (code.length === props.length) onComplete(local.value)
  void nextTick(() => root.value?.$el.querySelectorAll("input")[Math.min(code.length, props.length - 1)]?.focus())
}
const menuList = computed<ContextMenuItemDef[]>(() => {
  if (!props.menu) return []
  const code = joinCells(local.value)
  const editable = !field.value.disabled && !tinted.value
  return joinMenus(
    [
      shared.pasteItem(pasteCode, shared.labels.value.pasteCode, !editable),
      ...(props.mask ? [] : [shared.copyItem(code)]),
      shared.clearItem(() => (cells.value = []), !editable || !code),
    ],
    props.menuItems,
  )
})

/*
 * Backspace, as a phone's keyboard sends it.
 *
 * reka handles Backspace on keydown, but an on-screen keyboard reports most
 * keys as "Unidentified", so its handler never ran there: the browser deleted
 * the character itself, and reka read the now-empty cell as typed input and
 * moved the caret FORWARD — and an empty cell could not be backed out of at
 * all. `beforeinput` names the deletion on every keyboard, so it is done here
 * the way a hardware Backspace does it: clear this cell, or step back into
 * the previous one and clear that. A hardware key never reaches this, since
 * reka's keydown handler cancels it first.
 */
const root = ref<{ $el: HTMLElement } | null>(null)
function onBeforeInput(event: InputEvent, index: number) {
  if (event.inputType !== "deleteContentBackward") return
  event.preventDefault()
  const target = event.target as HTMLInputElement
  const next = [...local.value]
  let clear = index
  if (!target.value && index > 0) {
    clear = index - 1
    root.value?.$el.querySelectorAll("input")[clear]?.focus()
  }
  // Emptied the way reka empties a cell itself: numeric mode leaves a hole.
  next[clear] = props.alphanumeric ? "" : undefined
  cells.value = next as string[]
}

const cellSize = {
  sm: "max-w-9 text-base",
  md: "max-w-11 text-lg",
  lg: "max-w-13 text-xl",
}

const labels = useLabels<OtpInputLabels>("otpInput", { verified: "Verified", rejected: "Wrong code", cell: "pin input {n} of {total}" }, () => props.labels)
const live = useAnnounce()
const sound = useSound()
const gooId = `lp-otp-goo-${useId()}`
const el = () => root.value?.$el as HTMLElement | undefined
const reduced = () => {
  const node = el()
  return prefersReducedMotion(node ? nodeWindow(node) : undefined)
}

/* What each cell shows, drawn over the real input. */
const glyph = (i: number) => {
  const c = local.value[i]
  if (c === undefined || c === "") return ""
  return props.mask ? "•" : String(c)
}

/*
 * A cell swells when a new character lands in it. The animation is one of two
 * identical keyframes, swapped on every landing, so a second character in the
 * same cell restarts it instead of being ignored.
 */
const swells = ref<number[]>([])
watch(local, (now, was) => {
  const next = [...swells.value]
  for (let i = 0; i < props.length; i++) {
    if (glyph(i) && now[i] !== was?.[i]) next[i] = (next[i] ?? 0) + 1
  }
  swells.value = next
})
const swellOf = (i: number) => (swells.value[i] ? (swells.value[i]! % 2 ? "a" : "b") : undefined)

/* Which cell has focus, for the drawn caret. */
const focused = ref<number | null>(null)
function onFocusIn(event: FocusEvent) {
  const at = Array.from(el()?.querySelectorAll("input") ?? []).indexOf(event.target as HTMLInputElement)
  focused.value = at >= 0 ? at : null
}
function onFocusOut(event: FocusEvent) {
  const to = event.relatedTarget as Node | null
  if (!to || !el()?.contains(to)) focused.value = null
}

/*
 * idle → tint → fuse → fused → settled   on a correct code:
 *   tint     the cells take the success fill, characters crisp on it
 *   fuse     the same shapes, now in the goo layer, take the cells' place
 *            (the real boxes hide at once, so no grey ghost is left behind)
 *   fused    the shapes slide to the middle and melt into one blob; the
 *            capsule grows out of it only as they arrive
 *   settled  the capsule has its width: "✓ Verified" fades in
 * idle → shiver → drain on a wrong one
 */
const phase = ref<"idle" | "tint" | "fuse" | "fused" | "settled" | "shiver" | "drain">("idle")
const caretAt = computed(() => (phase.value === "idle" || phase.value === "drain") && focused.value !== null && !glyph(focused.value) ? focused.value : null)

/* Where each cell sits in the row, measured as the fuse begins. */
const blobs = ref<{ left: number; top: number; width: number; height: number; shift: number }[]>([])
const gooBlur = ref(4)
const capsule = ref({ top: 0, height: 0, center: 0, width: 128 })
function measure() {
  const row = el()
  if (!row) return
  const box = row.getBoundingClientRect()
  const cells = Array.from(row.querySelectorAll<HTMLElement>("[data-part=cell]"))
  // The middle of the cells, not of the row: capped cells leave the row's
  // end empty.
  const ends = [cells[0]?.getBoundingClientRect(), cells.at(-1)?.getBoundingClientRect()]
  const center = ends[0] && ends[1] ? (ends[0].left + ends[1].right) / 2 - box.left : box.width / 2
  blobs.value = cells.map((cell) => {
    const r = cell.getBoundingClientRect()
    const left = r.left - box.left
    return { left, top: r.top - box.top, width: r.width, height: r.height, shift: center - (left + r.width / 2) }
  })
  const first = blobs.value[0]
  const second = blobs.value[1]
  // Just under what would bridge the gap between two cells at rest, so they
  // stay apart until they move, and melt as they close in.
  gooBlur.value = first && second ? Math.max(2.5, (second.left - first.left - first.width) * 0.45) : 4
  capsule.value = { top: first?.top ?? 0, height: first?.height ?? box.height, center, width: Math.min(128, box.width) }
}

watch(status, async (now) => {
  if (now === "success") {
    measure()
    live.say(labels.value.verified)
    sound.play("success")
    if (reduced()) {
      phase.value = "settled"
      return
    }
    phase.value = "tint"
    // The tint's own transitionend moves on (onTintEnd); this only guards
    // against one that never fires (a theme where the two fills match).
    const node = el()
    if (node) nodeWindow(node).setTimeout(fuse, 2000)
  } else if (now === "error") {
    live.say(labels.value.rejected)
    sound.play("error")
    if (reduced()) drain()
    else phase.value = "shiver"
  } else {
    phase.value = "idle"
  }
})

/* The cells have taken the success fill: hand their shapes to the goo. */
function onTintEnd(event: TransitionEvent) {
  if (event.propertyName === "background-color") fuse()
}
async function fuse() {
  if (phase.value !== "tint") return
  phase.value = "fuse"
  await nextTick()
  const node = el()
  if (!node) return
  const win = nodeWindow(node)
  win.requestAnimationFrame(() => win.requestAnimationFrame(() => phase.value === "fuse" && (phase.value = "fused")))
}

/* The capsule has its width: the words come up. */
function onCapsuleEnd(event: TransitionEvent) {
  if (event.propertyName === "width" && phase.value === "fused") phase.value = "settled"
}

/* The shiver has reached the last cell: the characters drain out. */
function onShiverEnd(i: number) {
  if (phase.value === "shiver" && i === props.length - 1) drain()
}
function drain() {
  phase.value = "drain"
  const held = el()?.contains(el()!.ownerDocument.activeElement)
  cells.value = []
  // After reka has taken the emptied cells in, or its own focus handling
  // lands the caret back on the last cell.
  if (held) void nextTick(() => el()?.querySelector("input")?.focus())
}

/** The cursor in the first empty cell, or in the last one of a full code. */
function focus(options?: FocusOptions) {
  const inputs = Array.from(el()?.querySelectorAll("input") ?? [])
  ;(inputs.find((input) => !input.value) ?? inputs.at(-1))?.focus(options)
}
onMounted(() => {
  if (props.autofocus) focus()
})
defineExpose({ focus })

const ui = useUi<OtpInputPart>(
  "otpInput",
  () => ({
    root: "relative flex min-w-0 max-w-full items-center gap-1.5 sm:gap-2",
    cell: "lp-otp__cell relative flex aspect-square min-w-0 flex-1 basis-0",
    input:
      "lp-otp__box size-full min-w-0 p-0 rounded-control border text-center font-semibold text-transparent caret-transparent selection:bg-transparent outline-none lp-state disabled:cursor-not-allowed disabled:opacity-55",
    glyph: "pointer-events-none absolute inset-0 flex items-center justify-center font-semibold",
    caret: "lp-otp__caret h-[1.1em] w-0.5 rounded-pill bg-brand",
    separator: "h-0.5 w-2 shrink-0 rounded-full bg-muted transition-opacity duration-[var(--duration-fast)]",
    capsule: "lp-otp__capsule absolute -translate-x-1/2 rounded-pill bg-action",
    verified:
      "lp-otp__verified pointer-events-none absolute flex -translate-x-1/2 items-center justify-center gap-1.5 font-semibold text-ink-inverse",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root, () => ownAttrs())
const invalid = computed(() => field.value.invalid || phase.value === "shiver" || phase.value === "drain")
/* The goo layer is up and the real boxes are hidden. */
const fusing = computed(() => phase.value === "fuse" || phase.value === "fused" || phase.value === "settled")
/* The cells wear the success fill (tinting, or already handed to the goo). */
const tinted = computed(() => phase.value === "tint" || fusing.value)
</script>

<template>
  <FieldWrapper v-bind="wrapper">
  <LpContextMenu :items="menuList" :touch="false" no-hint>
  <PinInputRoot
    ref="root"
    v-model="cells"
    :type="alphanumeric ? 'text' : 'number'"
    :mask="mask"
    :disabled="field.disabled"
    :required="field.required"
    otp
    role="group"
    :aria-labelledby="rest['aria-label'] ? undefined : field.labelId"
    :class="[rootClass, 'lp-otp', { 'lp-otp--drain': phase === 'drain', 'lp-otp--shiver': phase === 'shiver' }]"
    :style="{ '--lp-otp-n': Math.max(1, length - 1) }"
    v-bind="rest"
    data-lp-otp-input
    data-part="root"
    :data-status="status"
    :data-phase="phase"
    @complete="onComplete"
    @focusin="onFocusIn"
    @focusout="onFocusOut"
  >
    <template v-for="i in length" :key="i">
      <span
        :class="[
          cellSize[size],
          ui.cell,
        ]"
        :style="{ '--lp-otp-i': i - 1 }"
        :data-swell="swellOf(i - 1)"
        data-part="cell"
        @animationend.self="onShiverEnd(i - 1)"
      >
        <PinInputInput
          :index="i - 1"
          :id="i === 1 ? field.id : undefined"
          :aria-label="fillLabel(labels.cell, { n: i, total: length })"
          :aria-invalid="invalid || undefined"
          :aria-describedby="mergeDescribedBy(rest['aria-describedby'], field.describedBy)"
          :autocapitalize="upper ? 'characters' : 'none'"
          :readonly="tinted || undefined"
          autocorrect="off"
          :spellcheck="false"
          data-part="input"
          :class="[
            ui.input,
            tinted
              ? 'border-action bg-action'
              : ['bg-surface-soft focus:border-brand focus:ring-2 focus:ring-ring', invalid ? 'border-danger focus:border-danger focus:ring-danger-soft' : 'border-line'],
            fusing ? 'opacity-0' : '',
          ]"
          @beforeinput="onBeforeInput($event as InputEvent, i - 1)"
          @transitionend="i === 1 && phase === 'tint' && onTintEnd($event)"
        />
        <!-- The character as drawn: it rises in, and drains out on a refusal.
             The input underneath holds the real value for keys and readers. -->
        <span
          aria-hidden="true"
          :class="[ui.glyph, tinted ? 'text-ink-inverse' : 'text-ink', fusing ? 'opacity-0' : 'transition-colors duration-[var(--duration-fast)]']"
          data-part="glyph"
        >
          <Transition name="lp-otp-glyph">
            <span v-if="glyph(i - 1)" :key="glyph(i - 1)" class="lp-otp__glyph">{{ glyph(i - 1) }}</span>
          </Transition>
          <span v-if="caretAt === i - 1" :class="ui.caret" data-part="caret" />
        </span>
      </span>
      <span
        v-if="breaks.has(i - 1)"
        aria-hidden="true"
        :class="[ui.separator, tinted ? 'opacity-0' : 'opacity-60']"
        data-part="separator"
      />
    </template>

    <!-- The fuse: plain shapes under the goo filter (cells sliding to the
         middle, a capsule growing from it), and the words crisp above them. -->
    <template v-if="fusing">
      <GooFilter :id="gooId" :blur="gooBlur" />
      <span aria-hidden="true" class="pointer-events-none absolute inset-0" :style="{ filter: `url(#${gooId})` }" data-part="goo">
        <span
          v-for="(b, k) in blobs"
          :key="k"
          class="lp-otp__blob absolute rounded-control bg-action"
          :style="{
            left: `${b.left}px`, top: `${b.top}px`, width: `${b.width}px`, height: `${b.height}px`,
            transform: phase === 'fused' || phase === 'settled' ? `translateX(${b.shift}px) scale(0.85)` : 'none',
          }"
        />
        <!-- Grows out of the merged blob: invisible and as narrow as a cell
             until the shapes have nearly met. -->
        <span
          :class="[ui.capsule, phase === 'fuse' ? 'opacity-0' : 'opacity-100']"
          :style="{
            left: `${capsule.center}px`, top: `${capsule.top}px`, height: `${capsule.height}px`,
            width: phase === 'fuse' ? `${capsule.height}px` : `${capsule.width}px`,
          }"
          data-part="capsule"
          @transitionend="onCapsuleEnd"
        />
      </span>
      <!-- The characters ride on their shapes, crisp above the goo, and fade
           as the shapes melt together. -->
      <span
        v-for="(b, k) in blobs"
        :key="`g${k}`"
        aria-hidden="true"
        class="lp-otp__rider pointer-events-none absolute flex items-center justify-center font-semibold text-ink-inverse"
        :class="[cellSize[size], phase === 'fuse' ? 'opacity-100' : 'opacity-0']"
        :style="{
          left: `${b.left}px`, top: `${b.top}px`, width: `${b.width}px`, height: `${b.height}px`, maxWidth: 'none',
          transform: phase === 'fuse' ? 'none' : `translateX(${b.shift}px) scale(0.85)`,
        }"
      >{{ glyph(k) }}</span>
      <span
        aria-hidden="true"
        :class="[ui.verified, phase === 'settled' ? 'opacity-100' : 'opacity-0']"
        :style="{ left: `${capsule.center}px`, top: `${capsule.top}px`, height: `${capsule.height}px`, width: `${capsule.width}px` }"
        data-part="verified"
      >
        <LpIcon name="lucide:check" class="size-4" />{{ labels.verified }}
      </span>
    </template>
  </PinInputRoot>
  </LpContextMenu>
  <LpLiveRegion :text="live.text" />
  </FieldWrapper>
</template>

<style>
/*
 * Unscoped: the transition classes reach elements Vue clones while they leave.
 * Everything is under .lp-otp. Timings are the kit's motion tokens: the rise
 * and swell ≈ 260ms, the shiver runs down the row in ≈ 620ms, the caret
 * breathes once every ≈ 1.1s.
 */
.lp-otp {
  --lp-otp-beat: calc(var(--duration-medium, 220ms) * 1.2);
}

/* A character rises into its cell. */
.lp-otp__glyph {
  display: inline-block;
}
.lp-otp-glyph-enter-active {
  transition:
    transform var(--lp-otp-beat) var(--ease-spring),
    opacity var(--lp-otp-beat) var(--ease-emphasized);
}
.lp-otp-glyph-enter-from {
  transform: translateY(45%);
  opacity: 0;
}
.lp-otp-glyph-leave-active {
  position: absolute;
  transition: opacity var(--duration-fast, 160ms) linear;
}
.lp-otp-glyph-leave-to {
  opacity: 0;
}
/* Refused: the characters drain down out of their cells, left to right. */
.lp-otp--drain .lp-otp-glyph-leave-active {
  transition:
    transform var(--duration-slow, 320ms) var(--ease-emphasized),
    opacity var(--duration-slow, 320ms) var(--ease-emphasized),
    filter var(--duration-slow, 320ms) var(--ease-emphasized);
  transition-delay: calc(var(--lp-otp-i, 0) * var(--duration-fast, 160ms) * 0.25);
}
.lp-otp--drain .lp-otp-glyph-leave-to {
  transform: translateY(70%);
  filter: blur(2px);
  opacity: 0;
}

/* …and its cell swells and settles. Two identical keyframes, so a landing
   in the same cell restarts it. */
.lp-otp__cell[data-swell="a"] .lp-otp__box {
  animation: lp-otp-swell-a var(--lp-otp-beat) var(--ease-emphasized);
}
.lp-otp__cell[data-swell="b"] .lp-otp__box {
  animation: lp-otp-swell-b var(--lp-otp-beat) var(--ease-emphasized);
}
@keyframes lp-otp-swell-a {
  40% { transform: scale(1.08); }
}
@keyframes lp-otp-swell-b {
  40% { transform: scale(1.08); }
}

/* A shiver runs down the row: each cell shakes a beat after the one before,
   the last finishing ≈ 620ms after the first began. */
.lp-otp--shiver .lp-otp__cell {
  animation: lp-otp-shiver calc(var(--duration-slow, 320ms) * 1.2) var(--ease-emphasized) both;
  animation-delay: calc(var(--lp-otp-i, 0) / var(--lp-otp-n, 1) * var(--duration-medium, 220ms) * 1.1);
}
@keyframes lp-otp-shiver {
  20% { transform: translateX(-4px); }
  40% { transform: translateX(4px); }
  60% { transform: translateX(-3px); }
  80% { transform: translateX(2px); }
}

/* The caret breathes. */
.lp-otp__caret {
  animation: lp-otp-breathe calc(var(--duration-medium, 220ms) * 5) ease-in-out infinite;
}
@keyframes lp-otp-breathe {
  50% { opacity: 0.2; }
}

/* The fuse: the cells slide to the middle as the capsule grows out of it; the
   goo filter melts them into one shape, then the words come up. */
.lp-otp__blob,
.lp-otp__rider {
  transition: transform calc(var(--duration-slow, 320ms) * 1.2) var(--ease-emphasized);
}
/* The characters are gone before the shapes crowd together. */
.lp-otp__rider {
  transition:
    transform calc(var(--duration-slow, 320ms) * 1.2) var(--ease-emphasized),
    opacity calc(var(--duration-slow, 320ms) * 0.5) linear;
}
/* Waits until the shapes have nearly met in the middle, then grows. */
.lp-otp__capsule {
  transition:
    width calc(var(--duration-slow, 320ms) * 1.4) var(--ease-spring) calc(var(--duration-slow, 320ms) * 0.5),
    opacity 0s linear calc(var(--duration-slow, 320ms) * 0.5);
}
.lp-otp__verified {
  transition: opacity var(--duration-medium, 220ms) var(--ease-emphasized);
}

@media (prefers-reduced-motion: reduce) {
  .lp-otp-glyph-enter-active,
  .lp-otp-glyph-leave-active,
  .lp-otp__blob,
  .lp-otp__rider,
  .lp-otp__capsule,
  .lp-otp__verified {
    transition: none !important;
  }
  .lp-otp__cell .lp-otp__box,
  .lp-otp__cell,
  .lp-otp__caret {
    animation: none !important;
  }
}
</style>

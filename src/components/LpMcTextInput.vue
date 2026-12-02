<script lang="ts">
export default { inheritAttrs: false }
/** The field's parts, for its `ui` prop, `lpConfig({ ui: { mcTextInput } })` and `[data-part]` CSS. */
export type McTextInputPart = "root" | "toolbar" | "input" | "preview"
export interface McTextInputLabels extends Record<string, string> {
  toolbar: string
  color: string
  custom: string
  gradient: string
  from: string
  to: string
  addStop: string
  removeStop: string
  apply: string
  bold: string
  italic: string
  underlined: string
  strikethrough: string
  obfuscated: string
  clear: string
  preview: string
  scope: string
  format: string
}
</script>

<script setup lang="ts">
/**
 * A text field for Minecraft formatted text (a MOTD, a plugin message, a
 * translation string) that writes the markup for the user: pick a colour, a
 * gradient across the selection, bold, italic, underline, strikethrough or
 * obfuscated, and the preview below shows it as the game will. The source
 * stays the user's: only the selection is rewritten, in the markup the file
 * already uses (`legacy` § codes with §x hex, `ampersand` & codes with
 * &#rrggbb, `minimessage` tags), and tags it does not draw (<click>, <hover>,
 * placeholders) are kept as written.
 *
 *   <LpMcTextInput v-model="motd" markup="legacy" label="MOTD" />
 *
 * With nothing selected a button formats the whole text. Keys: Ctrl+B, Ctrl+I,
 * Ctrl+U, Ctrl+Shift+X (strikethrough), Ctrl+Shift+O (obfuscated), Ctrl+\
 * (clear); the right-click menu has them all.
 */
import { computed, nextTick, ref, shallowRef } from "vue"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useLabels } from "../composables/useLpConfig"
import { useFieldControl } from "../composables/useField"
import { matchesCombo } from "../composables/useHotkeys"
import LpTextarea from "./LpTextarea.vue"
import LpButton from "./LpButton.vue"
import LpIcon from "./LpIcon.vue"
import LpPopover from "./LpPopover.vue"
import LpColorPicker from "./LpColorPicker.vue"
import LpTooltip from "./LpTooltip.vue"
import LpFormField from "./LpFormField.vue"
import LpMcText from "./LpMcText.vue"
import type { ContextMenuItemDef } from "./LpContextMenu.vue"
import { joinMenus } from "./menuText"
import { MC_COLORS, MC_DECORATIONS, editMcText, mcColorHex, mcGradientAt, mcSelectionStyle, type McDecoration, type McEdit, type McMarkup, type McSelection } from "./mcText"

const props = withDefaults(
  defineProps<{
    markup: McMarkup
    placeholder?: string
    disabled?: boolean
    invalid?: boolean
    label?: string
    hint?: string
    error?: string
    required?: boolean
    /** Lines the field starts with; it grows as the text does. Default 1. */
    rows?: number
    /** Show the preview under the field. Default true. */
    preview?: boolean
    /** The app's own items in the right-click menu, below the formatting. */
    menuItems?: ContextMenuItemDef[]
    labels?: Partial<McTextInputLabels>
    /** Classes for the parts: root, toolbar, input, preview. */
    ui?: UiOverrides<McTextInputPart>
  }>(),
  { rows: 1, preview: true },
)
const model = defineModel<string>({ default: "" })

// With a label, hint or error the field wraps itself in an LpFormField (above the
// toolbar); the textarea inside takes its id and messages from it.
const wrapped = computed(() => !!(props.label || props.hint || props.error))
const field = useFieldControl(() => ({ wrapped: false, disabled: props.disabled }))
const text = useLabels<McTextInputLabels>(
  "mcTextInput",
  {
    toolbar: "Formatting",
    color: "Colour",
    custom: "Custom colour",
    gradient: "Gradient",
    from: "From",
    to: "To",
    addStop: "Add a colour",
    removeStop: "Remove this colour",
    apply: "Apply",
    bold: "Bold",
    italic: "Italic",
    underlined: "Underline",
    strikethrough: "Strikethrough",
    obfuscated: "Obfuscated",
    clear: "Clear formatting",
    preview: "Preview",
    scope: "Applies to the selection, or to all the text",
    format: "Format",
  },
  () => props.labels,
)

const ui = useUi<McTextInputPart>(
  "mcTextInput",
  () => ({
    root: "flex flex-col gap-2",
    toolbar: "flex flex-wrap items-center gap-0.5",
    input: "font-mono",
    preview: "",
  }),
  () => props.ui,
)

/* --- the selection, followed as the user moves in the text --- */

const area = ref<InstanceType<typeof LpTextarea> | null>(null)
const el = () => (area.value as unknown as { el: HTMLTextAreaElement | null } | null)?.el ?? null
const sel = shallowRef<McSelection>({ from: 0, to: 0 })
function readSelection() {
  const t = el()
  if (t) sel.value = { from: t.selectionStart, to: t.selectionEnd }
}
/** The range a button acts on: the selection, or all of it when nothing is selected. */
const target = (): McSelection => (sel.value.from === sel.value.to ? { from: 0, to: model.value.length } : sel.value)
const current = computed(() => mcSelectionStyle(model.value, props.markup, target()))

async function run(edit: McEdit) {
  if (field.value.disabled) return
  const r = editMcText(model.value, props.markup, target(), edit)
  if (r.source === model.value) return
  // LpTextarea keeps its own undo history, a value set from here included: Ctrl+Z takes it back.
  model.value = r.source
  await nextTick()
  const t = el()
  if (t) {
    t.focus()
    t.setSelectionRange(r.selection.from, r.selection.to)
    sel.value = r.selection
  }
}
const toggle = (d: McDecoration) => run({ kind: "decoration", decoration: d, on: !current.value.decorations[d] })

/* --- colour and gradient --- */

const colorOpen = ref(false)
const custom = ref("#ff8800")
function pickColor(hex: string) {
  colorOpen.value = false
  void run({ kind: "color", color: hex })
}
const shownColor = computed(() => (current.value.color && current.value.color !== "mixed" ? current.value.color : undefined))

const gradientOpen = ref(false)
const stops = ref<string[]>(["#ff5555", "#5555ff"])
const gradientCss = computed(() => `linear-gradient(90deg, ${stops.value.map((s) => mcColorHex(s) ?? s).join(", ")})`)
const gradientSample = computed(() => {
  const sample = "Gradient"
  const hex = stops.value.map((s) => mcColorHex(s) ?? "#ffffff")
  return [...sample].map((ch, i) => ({ ch, color: mcGradientAt(hex, i, sample.length) }))
})
function applyGradient() {
  gradientOpen.value = false
  void run({ kind: "gradient", stops: stops.value.map((s) => mcColorHex(s) ?? "#ffffff") })
}

/* --- keys and the menu --- */

const DECO: { d: McDecoration; icon: string; combo: string; key: string }[] = [
  { d: "bold", icon: "lucide:bold", combo: "Ctrl+B", key: "Ctrl+B" },
  { d: "italic", icon: "lucide:italic", combo: "Ctrl+I", key: "Ctrl+I" },
  { d: "underlined", icon: "lucide:underline", combo: "Ctrl+U", key: "Ctrl+U" },
  { d: "strikethrough", icon: "lucide:strikethrough", combo: "Ctrl+Shift+X", key: "Ctrl+Shift+X" },
  { d: "obfuscated", icon: "lucide:shuffle", combo: "Ctrl+Shift+O", key: "Ctrl+Shift+O" },
]
function onKeydown(e: KeyboardEvent) {
  for (const x of DECO) {
    if (matchesCombo(e, x.combo)) {
      e.preventDefault()
      void toggle(x.d)
      return
    }
  }
  if (matchesCombo(e, "Ctrl+\\")) {
    e.preventDefault()
    void run({ kind: "clear" })
  }
}
const menu = computed<ContextMenuItemDef[]>(() =>
  joinMenus(
    [
      {
        label: text.value.format,
        icon: "lucide:palette",
        disabled: field.value.disabled,
        children: [
          ...DECO.map((x) => ({ label: text.value[x.d]!, icon: x.icon, shortcut: x.key, onSelect: () => void toggle(x.d) })),
          { label: text.value.clear, icon: "lucide:eraser", shortcut: "Ctrl+\\", separatorBefore: true, onSelect: () => void run({ kind: "clear" }) },
        ],
      },
      {
        label: text.value.color,
        icon: "lucide:paintbrush",
        disabled: field.value.disabled,
        children: MC_COLORS.map((c) => ({ label: c.name.replace(/_/g, " "), icon: "lucide:circle", onSelect: () => pickColor(c.hex) })),
      },
    ],
    props.menuItems,
  ),
)

defineExpose({ focus: () => el()?.focus() })
</script>

<template>
  <component :is="wrapped ? LpFormField : 'div'" v-bind="wrapped ? { label, hint, error, required } : {}">
    <div :class="ui.root" v-bind="$attrs" data-part="root">
      <div :class="ui.toolbar" role="toolbar" :aria-label="text.toolbar" data-part="toolbar">
        <LpPopover v-model:open="colorOpen" align="start" :aria-label="text.color" panel-class="w-60">
          <template #trigger>
            <LpButton variant="ghost" size="xs" square :disabled="field.disabled" :aria-label="text.color" data-mc-color>
              <span class="relative grid size-4 place-items-center">
                <LpIcon name="lucide:paintbrush" :size="14" />
                <span class="absolute -bottom-0.5 inset-x-0 h-0.5 rounded-full transition-colors duration-(--duration-fast)" :style="{ background: shownColor ?? 'transparent' }" />
              </span>
            </LpButton>
          </template>
          <div class="flex flex-col gap-3">
            <div class="grid grid-cols-8 gap-1">
              <LpTooltip v-for="c in MC_COLORS" :key="c.code" :content="c.name.replace(/_/g, ' ')">
                <button
                  type="button"
                  class="size-6 rounded-inner ring-1 ring-line transition-transform duration-(--duration-fast) ease-(--ease-settle) hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  :class="shownColor === c.hex ? 'ring-2 ring-ink' : ''"
                  :style="{ background: c.hex }"
                  :aria-label="c.name.replace(/_/g, ' ')"
                  :data-mc-swatch="c.code"
                  @click="pickColor(c.hex)"
                />
              </LpTooltip>
            </div>
            <div class="flex items-end gap-2">
              <LpColorPicker v-model="custom" format="hex" :label="text.custom" size="sm" class="min-w-0 flex-1" />
              <LpButton size="sm" @click="pickColor(mcColorHex(custom) ?? '#ffffff')">{{ text.apply }}</LpButton>
            </div>
            <p class="text-xs text-muted">{{ text.scope }}</p>
          </div>
        </LpPopover>

        <LpPopover v-model:open="gradientOpen" align="start" :aria-label="text.gradient" panel-class="w-72">
          <template #trigger>
            <LpButton variant="ghost" size="xs" square :disabled="field.disabled" :aria-label="text.gradient" data-mc-gradient>
              <span class="size-3.5 rounded-full" :style="{ background: gradientCss }" />
            </LpButton>
          </template>
          <div class="flex flex-col gap-3">
            <p class="rounded-control bg-[#1b1b1f] px-3 py-2 text-center font-mono text-sm font-bold">
              <span v-for="(g, i) in gradientSample" :key="i" :style="{ color: g.color }">{{ g.ch }}</span>
            </p>
            <div v-for="(s, i) in stops" :key="i" class="flex items-end gap-2">
              <LpColorPicker v-model="stops[i]" format="hex" size="sm" :label="i === 0 ? text.from : i === stops.length - 1 ? text.to : undefined" class="min-w-0 flex-1" />
              <LpButton v-if="stops.length > 2" variant="ghost" size="sm" square icon="lucide:x" :aria-label="text.removeStop" @click="stops.splice(i, 1)" />
            </div>
            <div class="flex items-center justify-between gap-2">
              <LpButton v-if="stops.length < 5" variant="ghost" size="sm" icon="lucide:plus" @click="stops.splice(stops.length - 1, 0, stops[stops.length - 1]!)">{{ text.addStop }}</LpButton>
              <LpButton size="sm" class="ms-auto" @click="applyGradient">{{ text.apply }}</LpButton>
            </div>
          </div>
        </LpPopover>

        <span class="mx-1 h-4 w-px bg-line" aria-hidden="true" />
        <LpTooltip v-for="x in DECO" :key="x.d" :content="`${text[x.d]} (${x.key})`">
          <LpButton
            variant="ghost"
            size="xs"
            square
            :icon="x.icon"
            :disabled="field.disabled"
            :aria-label="text[x.d]"
            :aria-pressed="current.decorations[x.d]"
            :class="current.decorations[x.d] ? 'bg-surface-soft text-ink' : ''"
            :data-mc-deco="x.d"
            @click="toggle(x.d)"
          />
        </LpTooltip>
        <span class="mx-1 h-4 w-px bg-line" aria-hidden="true" />
        <LpTooltip :content="`${text.clear} (Ctrl+\\)`">
          <LpButton variant="ghost" size="xs" square icon="lucide:eraser" :disabled="field.disabled" :aria-label="text.clear" data-mc-clear @click="run({ kind: 'clear' })" />
        </LpTooltip>
      </div>

      <LpTextarea
        ref="area"
        v-model="model"
        :rows="rows"
        autosize
        :placeholder="placeholder"
        :disabled="field.disabled"
        :invalid="invalid || !!error"
        :menu-items="menu"
        :class="ui.input"
        spellcheck="false"
        data-part="input"
        @select="readSelection"
        @keyup="readSelection"
        @mouseup="readSelection"
        @input="readSelection"
        @focus="readSelection"
        @keydown="onKeydown"
      />

      <div v-if="preview" :class="ui.preview" data-part="preview">
        <span class="sr-only">{{ text.preview }}:</span>
        <LpMcText :source="model || placeholder || ''" :markup="markup" surface class="min-h-9" />
      </div>
    </div>
  </component>
</template>

<script setup lang="ts">
/*
 * A component with its props on switches. The controls come from the
 * component's own types (meta.json): a string union becomes a choice, a
 * boolean a switch, a number a number field, a string a text field.
 *
 * What it switches is the component as the entry's example uses it: the first
 * element of that component in the example's template, with its data
 * (`:items`, `:series`, `:columns`), its `v-model` and its slot content, so a
 * table has rows and a modal has a body. Drawn bare, from props alone, most
 * of the kit had nothing to show or failed on a missing required prop. An
 * element bound to `v-model:open` gets a button that opens it. What the
 * controls set is the code below, ready to copy.
 */
import { NodeTypes, parse, type AttributeNode, type DirectiveNode, type ElementNode, type TemplateChildNode } from "@vue/compiler-dom"
import { computed, defineComponent, h, onErrorCaptured, reactive, ref, watch, type Component } from "vue"
import { LpButton, LpCodeBlock, LpIcon, LpInput, LpSegmented, LpSelect, LpSlider, LpSwap, LpSwitch } from "../../src"
import type { PropMeta } from "./meta"
import type { ComponentEntry } from "./registry"

const props = defineProps<{
  name: string
  component: Component
  meta: PropMeta[]
  slots: string[]
  entry: ComponentEntry
}>()

const SKIP = new Set(["modelValue", "class", "style", "id", "labels", "text", "ariaLabel", "as", "to", "href", "palette", "ui"])

/* Props that set the scale their neighbours live on (`:used` beside `:limit`). */
const BOUNDS = ["limit", "max", "total", "capacity", "of"]

type Kind = "choice" | "boolean" | "number" | "string"
interface Control {
  name: string
  kind: Kind
  choices?: string[]
  /** The component's own default, against which the code below is written. */
  base: unknown
  /** A range its documentation states ("0..100", "0–1"). */
  range?: [number, number]
}

function kindOf(p: PropMeta): Kind | null {
  if (p.choices?.length) return "choice"
  const type = p.type.replace(/\s*\|\s*undefined/g, "").trim()
  if (type === "boolean") return "boolean"
  if (type === "number") return "number"
  if (type === "string") return "string"
  return null
}

function unquote(value?: string): unknown {
  if (value === undefined) return undefined
  if (/^".*"$/.test(value)) return value.slice(1, -1)
  if (value === "true" || value === "false") return value === "true"
  const n = Number(value)
  return Number.isFinite(n) ? n : undefined
}

const camel = (s: string) => s.replace(/-(\w)/g, (_, c: string) => c.toUpperCase())
const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)

const controls = computed<Control[]>(() =>
  props.meta
    .filter((p) => !SKIP.has(camel(p.name)) && !p.name.startsWith("on"))
    .flatMap((p) => {
      const kind = kindOf(p)
      const stated = p.description?.match(/(-?\d+(?:\.\d+)?)\s*(?:\.\.|–|—|to)\s*(-?\d+(?:\.\d+)?)/)
      const range = stated ? ([Number(stated[1]), Number(stated[2])] as [number, number]) : undefined
      return kind ? [{ name: camel(p.name), kind, choices: p.choices, base: p.default === "undefined" ? undefined : (unquote(p.default) ?? (kind === "boolean" ? false : undefined)), range }] : []
    }),
)
const controlled = computed(() => new Set(controls.value.map((c) => c.name)))

// The element in the example, found depth first by its name in either case.
// One inside a `v-for` or a scoped slot reads names that exist only there,
// so it is passed over for a later one, or for the component alone.
const SCOPING = ["for", "slot"]
const scoping = (node: ElementNode) => node.props.some((p) => p.type === NodeTypes.DIRECTIVE && SCOPING.includes(p.name))
function findElement(nodes: TemplateChildNode[]): ElementNode | null {
  const tags = new Set([props.name, kebab(props.name).replace(/^-/, "")])
  for (const node of nodes) {
    if (node.type !== NodeTypes.ELEMENT || scoping(node)) continue
    if (tags.has(node.tag)) return node
    const inner = findElement(node.children)
    if (inner) return inner
  }
  return null
}

const source = computed(() => props.entry.template.trim())
const element = computed(() => {
  try {
    return findElement(parse(source.value).children)
  } catch {
    return null
  }
})

const propName = (p: AttributeNode | DirectiveNode) =>
  p.type === NodeTypes.ATTRIBUTE ? camel(p.name) : p.name === "bind" && p.arg?.type === NodeTypes.SIMPLE_EXPRESSION ? camel(p.arg.content) : null

// The example's own attributes, minus the ones a control now owns and the
// conditions that would hide it (`v-if` on state the playground never sets).
const kept = computed(() =>
  (element.value?.props ?? []).filter((p) => {
    if (p.type === NodeTypes.DIRECTIVE && ["if", "else-if", "else", "show", "for"].includes(p.name)) return false
    const name = propName(p)
    return !(name && controlled.value.has(name))
  }),
)

const inner = computed(() => {
  const children = element.value?.children ?? []
  if (!children.length) return ""
  return source.value.slice(children[0]!.loc.start.offset, children[children.length - 1]!.loc.end.offset)
})

// An overlay is closed until something opens it; the example opens it with a
// button of its own, which is not part of the element.
const opener = computed(() => {
  const model = element.value?.props.find(
    (p): p is DirectiveNode =>
      p.type === NodeTypes.DIRECTIVE && p.name === "model" && p.arg?.type === NodeTypes.SIMPLE_EXPRESSION && p.arg.content === "open",
  )
  return model?.exp?.type === NodeTypes.SIMPLE_EXPRESSION ? model.exp.content : null
})

const scope = ref<Record<string, unknown>>({})
const values = reactive<Record<string, unknown>>({})

function evaluate(expression: string): unknown {
  try {
    return new Function("scope", `with (scope) { return (${expression}) }`)(scope.value)
  } catch {
    return undefined
  }
}

// A control starts where the example has it, else at the component's default.
function startOf(control: Control): unknown {
  const own = element.value?.props.find((p) => propName(p) === control.name)
  if (!own) return control.base
  if (own.type === NodeTypes.ATTRIBUTE) return own.value ? own.value.content : true
  return own.exp?.type === NodeTypes.SIMPLE_EXPRESSION ? evaluate(own.exp.content) : control.base
}

const failed = ref<string | null>(null)
/* Each number knob's scale, fixed when the controls are set up (see rangeOf). */
const ranges = ref<Record<string, { min: number; max: number; step: number }>>({})
watch(
  () => props.name,
  () => {
    scope.value = reactive(props.entry.state?.() ?? {})
    for (const k of Object.keys(values)) delete values[k]
    const scales: Record<string, { min: number; max: number; step: number }> = {}
    for (const c of controls.value) {
      const start = startOf(c)
      values[c.name] = c.kind === "choice" || c.kind === "string" || c.kind === "number" || c.kind === "boolean" ? start : undefined
      if (c.kind === "number") scales[c.name] = rangeOf(c)
    }
    ranges.value = scales
    failed.value = null
  },
  { immediate: true },
)

const openTag = (attrs: string[]) => [`<${props.name}`, ...attrs].join(" ")
const close = (open: string) => (inner.value ? `${open}>${inner.value}</${props.name}>` : `${open} />`)

// Every control is bound all the time, so a toggle changes a value rather
// than the template, and the component is not rebuilt on each click.
const live = computed(() => {
  if (!element.value) return null
  const bound = controls.value.map((c) => `:${kebab(c.name)}="lpPlay['${c.name}']"`)
  const tag = close(openTag([...kept.value.map((p) => p.loc.source), ...bound]))
  const button = opener.value
    ? `<LpButton variant="outline" size="sm" @click="${opener.value} = true">Open ${props.name.replace(/^Lp/, "")}</LpButton>`
    : ""
  if (props.entry.stage === "context") {
    const at = element.value.loc
    return source.value.slice(0, at.start.offset) + tag + source.value.slice(at.end.offset)
  }
  return `<div class="mx-auto flex w-full max-w-lg flex-col gap-3">${button ? `<div>${button}</div>` : ""}<div>${tag}</div></div>`
})

const Live = computed<Component | null>(() =>
  live.value
    ? {
        components: { LpButton, ...props.entry.components },
        setup: () => Object.assign(scope.value, { lpPlay: values }),
        template: live.value,
      }
    : null,
)

/*
 * A value the component throws on (a locale tag typed half way, "r" before
 * "ru") must not stick: the next turn of any knob clears the error and draws
 * again, under a fresh boundary, so it only shows while the value is bad.
 */
const attempt = ref(0)
watch(
  values,
  () => {
    if (!failed.value) return
    failed.value = null
    attempt.value++
  },
  { deep: true },
)

const Boundary = defineComponent({
  setup(_, { slots }) {
    onErrorCaptured((e) => {
      failed.value = e instanceof Error ? e.message : String(e)
      return false
    })
    return () => slots.default?.()
  },
})

// Without the element in the example, the component alone, from props.
const hasDefault = computed(() => props.slots.includes("default"))
// Data a component cannot be drawn without and no control can supply.
const missing = computed(() => props.meta.filter((p) => p.required && !controlled.value.has(camel(p.name))).map((p) => p.name))
const label = computed(() => props.name.replace(/^Lp/, ""))
const Bare = computed(() => () => {
  const bound = Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined && v !== ""))
  return h(props.component, bound, hasDefault.value ? { default: () => label.value } : undefined)
})

// The code: the example's element with the controls that differ from the
// component's default written in as values.
const code = computed(() => {
  const changed = controls.value
    .filter((c) => {
      const v = values[c.name]
      return v !== undefined && v !== "" && v !== null && v !== c.base
    })
    .map((c) => {
      const v = values[c.name]
      if (v === true) return kebab(c.name)
      if (typeof v === "boolean" || typeof v === "number") return `:${kebab(c.name)}="${v}"`
      return `${kebab(c.name)}="${String(v).replace(/"/g, "&quot;")}"`
    })
  if (!element.value) return hasDefault.value ? `${openTag(changed)}>${label.value}</${props.name}>` : `${openTag(changed)} />`
  return close(openTag([...kept.value.map((p) => p.loc.source), ...changed]))
})

/* Preview or the code the knobs write. */
const view = ref<"preview" | "code">("preview")

/*
 * A number knob needs a range the type does not give: around where it starts
 * (its default or the example's value), whole steps for whole numbers. Worked
 * out once, from the start: a scale read from the live value moved under the
 * hand, every drag to its end tripled it, and the knob ran off to millions.
 */
const scaleOf = (c: Control) => ranges.value[c.name] ?? rangeOf(c)
function rangeOf(c: Control): { min: number; max: number; step: number } {
  if (c.range) {
    const [min, max] = c.range
    return { min, max, step: Number.isInteger(min) && Number.isInteger(max) && max - min >= 10 ? 1 : (max - min) / 100 }
  }
  const start = Number(values[c.name] ?? c.base ?? 0)
  // A bound the example sets beside it (`:used` beside `:limit`) is the scale it lives on; a little past it, so over the limit is reachable too.
  const bound = siblingBound(c)
  // Only for a value on the same scale: a 0..1 threshold beside a byte limit is not measured in bytes.
  if (bound !== undefined && bound > 0 && start >= bound / 1000) {
    const max = niceCeil(Math.max(bound * 1.4, start))
    return { min: 0, max, step: stepFor(max) }
  }
  const whole = Number.isInteger(start)
  if (start > 1000) {
    const max = niceCeil(start * 2)
    return { min: 0, max, step: stepFor(max) }
  }
  const top = start > 0 ? (start <= 1 && !whole ? 1 : Math.max(10, Math.ceil(start * 3))) : 100
  return { min: 0, max: Math.max(top, start), step: whole ? 1 : 0.01 }
}
function siblingBound(c: Control): number | undefined {
  if (BOUNDS.includes(c.name)) return undefined
  for (const p of element.value?.props ?? []) {
    const name = propName(p)
    if (!name || !BOUNDS.includes(name)) continue
    const v = p.type === NodeTypes.ATTRIBUTE ? Number(p.value?.content) : p.exp?.type === NodeTypes.SIMPLE_EXPRESSION ? Number(evaluate(p.exp.content)) : NaN
    if (Number.isFinite(v)) return v
  }
  return undefined
}
/* 1, 2 or 5 times a power of ten at or above n: a scale end that reads. */
function niceCeil(n: number): number {
  const p = 10 ** Math.floor(Math.log10(n))
  return ([1, 2, 5, 10].find((m) => m * p >= n) ?? 10) * p
}
/* A step of a two-hundredth of the scale, rounded to a power of ten: whole numbers on a big scale. */
function stepFor(max: number): number {
  return 10 ** Math.floor(Math.log10(max / 200))
}
/* A row of choices only when every word is whole in it: the rail gives them about 224px in equal parts. */
const fitsRow = (choices: string[]) => choices.length <= 4 && choices.every((v) => v.length * 7.5 + 24 <= 224 / choices.length)
/* The reading: a big number compact (6.7B), a small one as is. */
const compact = new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 })
const plain = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 })
function readingOf(n: number): string {
  return Math.abs(n) >= 10_000 ? compact.format(n) : plain.format(n)
}
</script>

<template>
  <!-- The stage: the component live in a quiet tray, its knobs on a rail beside it, Preview or Code on top. -->
  <!-- The tray keeps its own height and stays beside a long rail of knobs, so a knob turned far down still shows its effect. -->
  <div class="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_17rem]" data-playground>
    <div class="relative flex min-w-0 flex-col overflow-hidden rounded-card bg-surface shadow-[inset_0_0_0_1px_var(--color-line)] lg:sticky lg:top-24">
      <div class="flex items-center justify-center p-3">
        <LpSegmented v-model="view" size="sm" :options="[{ value: 'preview', label: 'Preview' }, { value: 'code', label: 'Code' }]" aria-label="Show" />
      </div>
      <LpSwap :swap-key="view" class="flex-1">
        <div v-if="view === 'preview'" class="flex min-h-[11rem] items-center justify-center overflow-x-auto px-6 pb-8 pt-2 sm:min-h-[14rem] sm:px-8 [justify-content:safe_center]">
          <p v-if="failed" class="flex items-start gap-2 text-sm text-danger">
            <LpIcon name="lucide:triangle-alert" :size="16" class="mt-0.5 shrink-0" />{{ failed }}
          </p>
          <Boundary v-else-if="Live" :key="`${name}:${attempt}`">
            <component :is="Live" />
          </Boundary>
          <p v-else-if="missing.length" class="max-w-sm text-center text-sm text-muted">
            {{ name }} is drawn from data ({{ missing.join(", ") }}), which the example below sets up.
          </p>
          <Boundary v-else :key="`${name}-bare:${attempt}`">
            <component :is="Bare" />
          </Boundary>
        </div>
        <div v-else class="px-4 pb-4">
          <LpCodeBlock :model-value="code" lang="html" copyable />
        </div>
      </LpSwap>
    </div>
    <div class="flex flex-col gap-1.5 rounded-card bg-surface-raised p-3 shadow-[inset_0_0_0_1px_var(--color-line)]" data-knobs>
      <p class="px-1 pb-1.5 pt-0.5 text-sm font-medium text-ink">{{ name }}</p>
      <p v-if="!controls.length" class="px-1 text-sm text-muted">Set up with data rather than switches: the example below shows how.</p>
      <template v-for="c in controls" :key="c.name">
        <!-- A number is a knob you drag: its name and reading inside the row. -->
        <LpSlider
          v-if="c.kind === 'number'"
          v-model="values[c.name] as number"
          variant="field"
          :label="c.name"
          :min="scaleOf(c).min"
          :max="scaleOf(c).max"
          :step="scaleOf(c).step"
          :format="readingOf"
        />
        <!-- A switch is a row that flips. -->
        <label v-else-if="c.kind === 'boolean'" class="flex h-9 cursor-pointer items-center justify-between gap-3 rounded-control bg-surface-soft px-3 text-sm">
          <span class="truncate text-muted-strong">{{ c.name }}</span>
          <LpSwitch v-model="values[c.name] as boolean" :aria-label="c.name" />
        </label>
        <div v-else-if="c.kind === 'choice'" class="flex flex-col gap-1 rounded-control bg-surface-soft px-3 py-2 text-sm">
          <span class="truncate text-muted-strong">{{ c.name }}</span>
          <LpSegmented
            v-if="fitsRow(c.choices!)"
            v-model="values[c.name] as string"
            size="sm"
            block
            :options="c.choices!.map((v) => ({ value: v, label: v }))"
            :aria-label="c.name"
          />
          <LpSelect
            v-else
            v-model="values[c.name] as string"
            size="sm"
            :options="c.choices!.map((v) => ({ value: v, label: v }))"
            placeholder="default"
            clearable
            :aria-label="c.name"
          />
        </div>
        <div v-else class="flex flex-col gap-1 rounded-control bg-surface-soft px-3 py-2 text-sm">
          <span class="truncate text-muted-strong">{{ c.name }}</span>
          <LpInput v-model="values[c.name] as string" size="sm" :aria-label="c.name" />
        </div>
      </template>
    </div>
  </div>
</template>

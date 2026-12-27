<script lang="ts">
/** The text's parts, for its `ui` prop, `lpConfig({ ui: { mcText } })` and `[data-part]` CSS. */
export type McTextPart = "root" | "run" | "raw"
</script>

<script setup lang="ts">
/**
 * Minecraft formatted text drawn as the game draws it: the colours, bold,
 * italic, underline, strikethrough and the shimmering "obfuscated" text, from
 * the markup a server's files use (`legacy` § codes, `ampersand` & codes with
 * &#rrggbb, `minimessage` tags). What it does not draw (a <click>, a <hover>,
 * a placeholder) shows as written, dimmed, so nothing is hidden.
 *
 *   <LpMcText source="§6Gold §lbold" markup="legacy" />
 *
 * The colours are the game's own, so the box behind them is the app's to set;
 * `surface` gives it the game's dark backdrop. Obfuscated text holds still
 * under reduced motion.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { usePrefersReducedMotion } from "../composables/useReducedMotion"
import { useInView } from "../composables/useInView"
import { useUi, type UiOverrides } from "../composables/useUi"
import { readMcText, type McMarkup, type McRun } from "./mcText"

const props = withDefaults(
  defineProps<{
    source: string
    markup: McMarkup
    /** Draw on the game's dark backdrop, with its text shadow. */
    surface?: boolean
    /** Classes for the parts: root, run (styled text), raw (a tag shown as written). */
    ui?: UiOverrides<McTextPart>
  }>(),
  { surface: false },
)

const runs = computed(() => readMcText(props.source, props.markup))

const ui = useUi<McTextPart>(
  "mcText",
  () => ({
    root: props.surface
      ? "block whitespace-pre-wrap break-words rounded-control bg-[#1b1b1f] px-3 py-2 font-mono text-sm leading-relaxed text-[#aaaaaa] [text-shadow:0.08em_0.08em_0_rgb(0_0_0/0.55)]"
      : "whitespace-pre-wrap break-words",
    run: "transition-colors duration-(--duration-fast) ease-(--ease-settle)",
    raw: "rounded-inner bg-white/8 px-0.5 text-[0.85em] text-current opacity-60",
  }),
  () => props.ui,
)

function styleOf(r: McRun): Record<string, string> {
  const s = r.style
  const line = [s.underlined && "underline", s.strikethrough && "line-through"].filter(Boolean).join(" ")
  return {
    ...(s.color ? { color: s.color } : {}),
    ...(s.bold ? { fontWeight: "700" } : {}),
    ...(s.italic ? { fontStyle: "italic" } : {}),
    ...(line ? { textDecorationLine: line } : {}),
  }
}

// Obfuscated runs: every character changes a few times a second, as in game.
// The timer runs only while there is such a run on screen and the window is
// not idle: text without one has nothing to change.
const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789#$%&?@"
const tick = ref(0)
const hasObfuscated = computed(() => runs.value.some((r) => r.style.obfuscated))
const { el: root, inView } = useInView()
const mounted = ref(false)
onMounted(() => (mounted.value = true))
const calm = usePrefersReducedMotion()
let timer: ReturnType<typeof setInterval> | undefined
watch(
  () => hasObfuscated.value && inView.value && mounted.value && !calm.value,
  (run) => {
    clearInterval(timer)
    timer = run ? setInterval(() => tick.value++, 90) : undefined
  },
)
onBeforeUnmount(() => clearInterval(timer))
function shown(r: McRun): string {
  if (!r.style.obfuscated) return r.text
  void tick.value
  return [...r.text].map((ch) => (/\s/.test(ch) ? ch : GLYPHS[Math.floor(Math.random() * GLYPHS.length)]!)).join("")
}
</script>

<template>
  <span ref="root" :class="ui.root" data-part="root"><template v-for="(r, i) in runs" :key="i"><span v-if="r.raw" :class="ui.raw" :title="r.text" data-part="raw">{{ r.text }}</span><span v-else :class="ui.run" :style="styleOf(r)" :aria-hidden="r.style.obfuscated ? 'true' : undefined" data-part="run">{{ shown(r) }}</span></template></span>
</template>

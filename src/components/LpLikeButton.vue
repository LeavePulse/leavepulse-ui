<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** Wording of LpLikeButton. */
export type LikeButtonLabels = {
  /** The button's name (it stays the same; `aria-pressed` says whether it is on), and the menu's item to like. */
  like: string
  /** The menu's item to take the like back. */
  unlike: string
  /** The menu's item that copies the count. */
  copy: string
}

/** The like button's parts, for its `ui` prop, `lpConfig({ ui: { likeButton } })` and `[data-part]` CSS. */
export type LikeButtonPart = "heart" | "count"
</script>

<script setup lang="ts">
/*
 * A heart with its count, under a post, a comment, a build someone shipped.
 *
 *   <LpLikeButton v-model:liked="liked" v-model:count="likes" />
 *   <LpLikeButton v-model:liked="liked" :count="likes" />   the app keeps the count
 *
 * - Liking is a small celebration: the heart vanishes, a disc in the tone
 *   blooms and hollows into a ring that thins away (560ms), seven pairs of
 *   dots in the burst tones fly out from it (620ms, starting 200ms in), and
 *   the heart springs back filled, past its size and home (760ms). Durations
 *   are the spec's at the default motion tokens and scale with
 *   --duration-slow, so a theme's faster motion is faster here too.
 * - Only the digits that changed roll (LpRollingText's columns), each a beat
 *   after the changed one to its right: up when liking, down when unliking.
 * - With `v-model:count` the button counts the viewer's like itself; with a
 *   plain `:count` the app owns the number and the button only asks.
 * - A toggle button (`aria-pressed`), so Enter and Space flip it and a screen
 *   reader hears the state; its name stays "Like" with the count read after.
 * - Right-click (Shift+F10, a long press): like / unlike, copy the count.
 * - A like is heard (pop); taking it back is quiet. Under reduced motion the
 *   heart simply fills and the digits change in place.
 */
import { computed, onBeforeUnmount, ref, watch } from "vue"
import { durationToken, easingToken, prefersReducedMotion } from "../composables/easing"
import { nodeWindow } from "../composables/realm"
import { useClipboard } from "../composables/useClipboard"
import { useLocale } from "../composables/useLocale"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useSound } from "../sound/useSound"
import { formatNumber } from "./format"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import LpIcon from "./LpIcon.vue"
import LpRollingText from "./LpRollingText.vue"
import { toneColor } from "./tone"

const props = withDefaults(
  defineProps<{
    /** The heart and the ring: a tone name (danger, brand, success, warning…) or a theme colour. */
    tone?: string
    /** The dots of the burst, pair by pair (tone names), repeated round the seven pairs. */
    burst?: string[]
    /** The icon; a filled heart reads best. */
    icon?: string
    size?: "sm" | "md" | "lg"
    disabled?: boolean
    /** How the count is written; the locale's grouping by default. */
    format?: (n: number) => string
    labels?: Partial<LikeButtonLabels>
    ui?: UiOverrides<LikeButtonPart>
  }>(),
  { tone: "danger", burst: () => ["danger", "warning", "brand", "success"], icon: "lucide:heart", size: "md" },
)

/** The viewer likes it. */
const liked = defineModel<boolean>("liked", { default: false })
/** How many like it, the viewer included; unset hides the number. */
const count = defineModel<number>("count")

const labels = useLabels<LikeButtonLabels>("likeButton", { like: "Like", unlike: "Unlike", copy: "Copy count" }, () => props.labels)

const locale = useLocale()
const shown = computed(() =>
  count.value === undefined ? "" : props.format ? props.format(count.value) : formatNumber(count.value, locale.value, { maximumFractionDigits: 0 }),
)
// Up when the number grows, down when it shrinks, whoever changed it.
const direction = ref<"up" | "down">("up")
watch(count, (now, was) => (direction.value = (now ?? 0) >= (was ?? 0) ? "up" : "down"), { flush: "sync" })

const sound = useSound()
function toggle() {
  if (props.disabled) return
  const on = !liked.value
  liked.value = on
  if (count.value !== undefined) count.value = Math.max(0, count.value + (on ? 1 : -1))
  if (on) {
    sound.play("pop")
    bloom()
  }
}

/* ── the burst ─────────────────────────────────────────────── */

const PAIRS = 7
const ICON = { sm: 14, md: 16, lg: 20 } as const
const iconSize = computed(() => ICON[props.size])
const color = computed(() => toneColor(props.tone, "danger"))
// Each pair: a larger dot leading, a smaller one just behind it on the turn, in the next tone.
const dots = computed(() =>
  Array.from({ length: PAIRS * 2 }, (_, i) => {
    const pair = Math.floor(i / 2)
    const second = i % 2 === 1
    return {
      angle: (pair / PAIRS) * Math.PI * 2 - Math.PI / 2 + (second ? 0.32 : 0),
      size: Math.round(iconSize.value * (second ? 0.16 : 0.24) * 10) / 10,
      reach: second ? 0.86 : 1,
      color: toneColor(props.burst[(pair + (second ? 1 : 0)) % props.burst.length] ?? props.tone, "danger"),
    }
  }),
)

const heartEl = ref<HTMLElement | null>(null)
const discEl = ref<HTMLElement | null>(null)
const dotEls = ref<HTMLElement[]>([])
let running: Animation[] = []
const stop = () => {
  for (const a of running) a.cancel()
  running = []
}
onBeforeUnmount(stop)

function bloom() {
  const heart = heartEl.value
  const disc = discEl.value
  if (!heart || !disc || prefersReducedMotion(nodeWindow(heart))) return
  stop()
  // The spec's timings are at --duration-slow 320ms; a theme that retunes it scales the whole burst.
  const k = durationToken("duration-slow", 320, heart) / 320
  const emphasized = easingToken("ease-emphasized", undefined, heart)
  const spring = easingToken("ease-spring", "cubic-bezier(0.28, 1.3, 0.36, 1)", heart)
  const r = iconSize.value
  running.push(
    // The heart: gone at once, back after the disc has bloomed, past its size and home.
    heart.animate(
      [
        { transform: "scale(1)" },
        { transform: "scale(0)", offset: 0.08 },
        { transform: "scale(0)", offset: 0.3, easing: spring },
        { transform: "scale(1.28)", offset: 0.72, easing: emphasized },
        { transform: "scale(1)" },
      ],
      { duration: 760 * k },
    ),
    // The disc: blooms full, then hollows from the middle into a ring that thins away.
    disc.animate(
      [
        { transform: "scale(0.2)", borderWidth: `${r}px`, opacity: 1 },
        { transform: "scale(0.9)", borderWidth: `${r}px`, opacity: 1, offset: 0.4 },
        { transform: "scale(1.1)", borderWidth: "0px", opacity: 1 },
      ],
      { duration: 560 * k, easing: emphasized },
    ),
    // The dots: out from the ring's edge, shrinking to nothing on the way.
    ...dotEls.value.map((dot, i) => {
      const d = dots.value[i]
      const at = (dist: number) => `translate(${Math.cos(d.angle) * dist}px, ${Math.sin(d.angle) * dist}px)`
      return dot.animate(
        [
          { transform: `${at(r * 0.95 * d.reach)} scale(1)`, opacity: 1 },
          { transform: `${at(r * 1.85 * d.reach)} scale(0)`, opacity: 1 },
        ],
        { duration: 620 * k, delay: 200 * k, easing: emphasized },
      )
    }),
  )
}

/* ── menu ──────────────────────────────────────────────────── */

const clipboard = useClipboard()
const menu = computed<ContextMenuItemDef[]>(() =>
  props.disabled
    ? []
    : [
        { label: liked.value ? labels.value.unlike : labels.value.like, icon: liked.value ? "lucide:heart-off" : "lucide:heart", onSelect: toggle },
        ...(count.value === undefined
          ? []
          : [{ label: labels.value.copy, icon: "lucide:copy", onSelect: () => void clipboard.copy(String(count.value), { toast: true }) }]),
      ],
)

const BOX = { sm: "h-7 gap-1 px-2 text-xs", md: "h-8 gap-1.5 px-2.5 text-sm", lg: "h-10 gap-2 px-3 text-base" } as const
const ui = useUi<LikeButtonPart>(
  "likeButton",
  () => ({
    heart: "relative grid place-items-center",
    count: "tabular-nums",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(
  () =>
    `lp-tap inline-flex select-none items-center rounded-full font-medium outline-none lp-press active:scale-95 motion-reduce:active:scale-100 transition-colors duration-[var(--duration-fast)] focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-55 ${BOX[props.size]} ${
      liked.value ? "bg-[color-mix(in_oklab,var(--lp-like)_12%,transparent)] text-[var(--lp-like)]" : "text-muted-strong hover:bg-ink/[0.06] hover:text-ink"
    }`,
)
</script>

<template>
  <LpContextMenu :items="menu">
    <button
      v-bind="rest"
      type="button"
      :class="rootClass"
      :style="{ '--lp-like': color }"
      :aria-pressed="liked ? 'true' : 'false'"
      :disabled="disabled"
      data-lp-like-button
      :data-liked="liked ? '' : undefined"
      @click="toggle"
    >
      <span :class="ui.heart" :style="{ width: `${iconSize}px`, height: `${iconSize}px` }" aria-hidden="true" data-part="heart">
        <!-- The disc: a circle drawn by its border, so thinning the border hollows it from the middle. -->
        <span
          ref="discEl"
          class="pointer-events-none absolute rounded-full border-solid opacity-0"
          :style="{ width: `${iconSize * 2}px`, height: `${iconSize * 2}px`, borderColor: 'var(--lp-like)', borderWidth: 0 }"
        />
        <span
          v-for="(d, i) in dots"
          :key="i"
          :ref="(el) => { if (el) dotEls[i] = el as HTMLElement }"
          class="pointer-events-none absolute rounded-full opacity-0"
          :style="{ width: `${d.size}px`, height: `${d.size}px`, background: d.color }"
        />
        <span ref="heartEl" class="grid place-items-center">
          <LpIcon
            :name="icon"
            :size="iconSize"
            class="transition-colors duration-[var(--duration-fast)]"
            :class="liked ? 'text-[var(--lp-like)] [&_*]:fill-current' : ''"
          />
        </span>
      </span>
      <span class="sr-only">{{ labels.like }}</span>
      <template v-if="count !== undefined">
        <LpRollingText :value="shown" :class="ui.count" :direction="direction" :stagger="70" :duration="420" aria-hidden="true" data-part="count" />
        <span class="sr-only">{{ shown }}</span>
      </template>
    </button>
  </LpContextMenu>
</template>

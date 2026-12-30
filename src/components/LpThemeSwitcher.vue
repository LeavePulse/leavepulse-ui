<script lang="ts">
/** The theme switcher's parts, for its `ui` prop, `lpConfig({ ui: { themeSwitcher } })` and `[data-part]` CSS. */
export type ThemeSwitcherPart = "root" | "trigger" | "chip" | "icon" | "label" | "panel"
</script>

<script setup lang="ts">
import { usePaletteTheme } from "../theme/palette"
/*
 * Theme switcher. The kit convention for theming, so consumers stop hand-rolling
 * their own. By default LEFT-click cycles to the
 * next theme in the list (with the circular-reveal transition from the click
 * point); RIGHT-click opens a menu to pick any theme directly. Fully data-driven
 * and configurable — pass your own `themes`, bind `v-model` to the active name,
 * and pick how the trigger looks.
 *
 * Applying + caching goes through useTheme() so every kit component re-skins live
 * and the choice survives a reload (anti-flash bootstrap). The component never
 * fetches; it just drives the theme engine.
 */
import { PopoverAnchor, PopoverContent, PopoverPortal, PopoverRoot } from "reka-ui"
import { computed, onMounted, ref, useId } from "vue"
import { useLabels } from "../composables/useLpConfig"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useOutsideGuard, usePortalTarget } from "../composables/useView"
import { presets } from "../theme/presets"
import { STUDIO_SYSTEM, useThemeStudio } from "../theme/studio"
import type { TokenSet } from "../theme/tokens"
import { useTheme } from "../theme/useTheme"
import { PANEL_FIT, POPOVER_PANEL } from "./dropdown"
import PanelScrollbar from "./PanelScrollbar.vue"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import LpIcon from "./LpIcon.vue"
import LpRollingText from "./LpRollingText.vue"
import LpShift from "./LpShift.vue"
import LpThemeStudio, { type ThemeStudioPart } from "./LpThemeStudio.vue"

/** Wording of the theme switcher. `{name}` in `trigger` is the current theme. */
export type ThemeSwitcherLabels = {
  trigger: string
  system: string
  studio: string
  openStudio: string
}

const props = withDefaults(
  defineProps<{
    /** Active theme NAME (v-model). Falls back to the first theme. */
    modelValue?: string
    /** Themes to offer. Defaults to all built-in presets. */
    themes?: TokenSet[]
    /**
     * Themes the LEFT-click cycles through — names from `themes`, or TokenSets.
     * Defaults to the full list (cycle everything). Pass two, e.g.
     * `:cycle-themes="['Dark', 'Light']"`, for a quick dark/light toggle while
     * the right-click menu still offers every theme.
     */
    cycleThemes?: (string | TokenSet)[]
    /**
     * Trigger style:
     *  - "swatch" (default): a round chip previewing the theme's surface and brand.
     *  - "icon": a sun/moon icon following the active theme's mode.
     *  - "pill": the chip and the theme name in a rounded pill.
     */
    variant?: "swatch" | "icon" | "pill"
    /** Show the active theme's name next to the trigger (forced on for "pill"). */
    showLabel?: boolean
    /**
     * Default theme applied on mount when nothing is cached yet — the theme NAME
     * (must be in `themes`) or a TokenSet. Lets a consuming app pick its default
     * declaratively (<LpThemeSwitcher :default="'Violet'">) with no separate
     * bootstrap plugin; a previously saved choice still wins over it.
     * `"system"` (with `system`) starts by following the OS.
     */
    default?: string | TokenSet
    /** Animate theme changes with the circular reveal. On by default. */
    transition?: boolean
    size?: "sm" | "md" | "lg"
    "aria-label"?: string
    /**
     * Offer a "System" entry in the menu that follows the OS colour scheme,
     * switching between these two themes (names from `themes`, or TokenSets).
     */
    system?: { light: string | TokenSet; dark: string | TokenSet }
    /** Text overrides. `trigger` may contain `{name}`. */
    labels?: Partial<ThemeSwitcherLabels>
    /**
     * The right-click menu ends with "Theme studio…", set apart from the
     * themes, which opens LpThemeStudio by the trigger: the theme plus brand
     * colour, corners, control size and motion, remembered under `studioKey`.
     * Picks and left-click cycling go through the studio then, so a tuned
     * brand or corner survives the next theme. Rows of the app's own go in
     * the `#studio-start` / `#studio-end` slots, built-in ones leave with
     * `studioHide`.
     */
    studio?: boolean
    studioKey?: string
    studioHide?: ThemeStudioPart[]
    /**
     * Classes for the parts: root (the wrapper the studio hangs from),
     * trigger (the button), chip (the theme's swatch), icon (the sun or moon),
     * label (the theme's name), panel (the studio's popover).
     */
    ui?: UiOverrides<ThemeSwitcherPart>
  }>(),
  {
    variant: "swatch",
    transition: true,
    size: "md",
  },
)

const emit = defineEmits<{
  (e: "update:modelValue", name: string): void
  (e: "change", theme: TokenSet): void
}>()

const theme = useTheme()
const systemNames = () => {
  const pair = props.system
  const name = (t: string | TokenSet) => (typeof t === "string" ? t : t.name)
  return pair ? { light: name(pair.light), dark: name(pair.dark) } : undefined
}
const startName = () => (typeof props.default === "string" ? props.default : props.default?.name)
const tuner = props.studio
  ? useThemeStudio({ themes: props.themes, storageKey: props.studioKey, system: systemNames(), start: startName() })
  : null
const studioOpen = ref(false)
const portalTo = usePortalTarget()
const guardOutside = useOutsideGuard()
// The trigger is not "outside" the studio: the menu hands focus back to it
// as the studio opens, and a left-click on it while the studio is open is
// the next theme, watched in the open panel. Found by a mark rather than a
// template ref: PopoverAnchor's as-child puts its own ref on the element.
// Neither is the menu that opened it: it is still fading out when the studio
// appears, and a real pointer moving over it focuses it, which closed the
// studio the moment it opened (a synthetic click never moves the pointer).
const anchorId = `lp-theme-trigger-${useId()}`
function keepForTrigger(event: Event) {
  guardOutside(event)
  const original = (event as CustomEvent<{ originalEvent?: Event }>).detail?.originalEvent
  const target = (original ?? event).target as Element | null
  if (
    target &&
    typeof target.closest === "function" &&
    (target.closest(`[data-lp-theme-trigger="${anchorId}"]`) || target.closest('[data-dismissable-layer][data-state="closed"]'))
  ) {
    event.preventDefault()
  }
}

const text = useLabels<ThemeSwitcherLabels>(
  "themeSwitcher",
  {
    trigger: "Theme: {name}. Click to switch, right-click to choose.",
    system: "System",
    studio: "Theme studio",
    openStudio: "Theme studio…",
  },
  () => props.labels,
)

const list = computed<TokenSet[]>(() =>
  props.themes && props.themes.length ? props.themes : Object.values(presets),
)
// Active theme name: an explicit modelValue wins (controlled use); otherwise the
// kit's self-managed `currentName` (so a consumer needs NO ref/bootstrap — the
// kit remembers the theme like an i18n locale). Falls back to the first theme.
const activeName = computed(
  () => props.modelValue ?? tuner?.state.value.theme ?? (theme.currentName.value || list.value[0]?.name || ""),
)

// Apply the consumer's default on mount when nothing is cached yet. init()
// hydrates from the cache first (a saved choice wins), so this only takes effect
// on a first visit / cleared storage. Resolving a name goes through the offered
// list, so <LpThemeSwitcher :default="'Violet'"> just works.
onMounted(() => {
  if (props.default == null || tuner) return
  if (props.default === STUDIO_SYSTEM) {
    if (!theme.currentName.value) followSystem()
    return
  }
  const fallback =
    typeof props.default === "string"
      ? list.value.find((t) => t.name === props.default)
      : props.default
  if (fallback) theme.init(fallback)
})

const SIZES = { sm: "size-7", md: "size-8", lg: "size-9" } as const
const HEIGHTS = { sm: "h-7", md: "h-8", lg: "h-9" } as const
const ICON_SIZE = { sm: 15, md: 16, lg: 18 } as const
const CHIP = { sm: "size-3.5", md: "size-4", lg: "size-[18px]" } as const

const ui = useUi<ThemeSwitcherPart>(
  "themeSwitcher",
  () => ({
    root: "inline-flex shrink-0",
    trigger:
      "inline-flex shrink-0 items-center justify-center gap-2 outline-none transition-colors duration-[var(--duration-fast)] focus-visible:ring-2 focus-visible:ring-ring",
    chip: "shrink-0 rounded-full shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--color-ink)_22%,transparent)]",
    icon: "grid shrink-0 place-items-center",
    label: "text-sm font-medium",
    panel: "z-(--z-popover) w-96 rounded-card p-3 text-sm text-ink outline-none",
  }),
  () => props.ui,
)

const wantsLabel = computed(() => props.showLabel || props.variant === "pill")

// Apply a theme through the kit's self-managed setter (it persists + updates
// the shared `current`), then notify. The reveal animates from the click point.
function applyTheme(t: TokenSet, ev?: MouseEvent) {
  if (tuner) {
    tuner.pickTheme(t.name, ev ? { x: ev.clientX, y: ev.clientY } : undefined)
    emit("update:modelValue", t.name)
    emit("change", tuner.theme.value)
    return
  }
  if (props.transition) {
    theme.setTheme(t, ev ? { x: ev.clientX, y: ev.clientY } : undefined)
  } else {
    theme.apply(t)
  }
  emit("update:modelValue", t.name)
  emit("change", t)
}

// The left-click rotation, which can be narrower than the offered `themes` —
// names resolve against that list. Falls back to the full list, so a switcher
// with no `cycleThemes` keeps cycling everything as before.
const cycleList = computed<TokenSet[]>(() => {
  if (!props.cycleThemes?.length) return list.value
  const resolved = props.cycleThemes
    .map((t) =>
      typeof t === "string" ? list.value.find((x) => x.name === t) : t,
    )
    .filter((t): t is TokenSet => Boolean(t))
  return resolved.length ? resolved : list.value
})

// Left-click → next theme in the rotation (wraps), revealing from the click
// point. When the active theme is outside the rotation (picked from the
// right-click menu), findIndex gives -1 and we land on its first entry.
function cycle(ev: MouseEvent) {
  const arr = cycleList.value
  if (!arr.length) return
  // Following the OS the name is none of the list's: go on from the theme on
  // the page, or the first click on a dark system picked Dark and showed nothing.
  const at = (name: string) => arr.findIndex((t) => t.name === name)
  const i = at(activeName.value) < 0 ? at(theme.currentName.value) : at(activeName.value)
  const next = arr[(i + 1) % arr.length]
  if (next) applyTheme(next, ev)
}

// Right-click menu: every theme, the active one checked. A circular-reveal from
// the (saved) click point isn't available here, so the menu picks reveal from
// the trigger centre via applyWithTransition's default origin.
function resolve(t: string | TokenSet): TokenSet | undefined {
  return typeof t === "string" ? list.value.find((x) => x.name === t) : t
}

const systemPair = computed(() => {
  if (!props.system) return null
  const light = resolve(props.system.light)
  const dark = resolve(props.system.dark)
  return light && dark ? { light, dark } : null
})

function followSystem() {
  const pair = systemPair.value
  if (!pair) return
  // With the studio, "System" is its base theme, so the tuning stays on top.
  if (tuner) {
    tuner.pickTheme(STUDIO_SYSTEM)
    // A v-model bound to the switcher learns "system" too, or it would keep
    // the previous name and win over the studio: the check stayed on it.
    emit("update:modelValue", STUDIO_SYSTEM)
    emit("change", tuner.theme.value)
    return
  }
  theme.setSystem(pair)
  const next = theme.current.value as TokenSet | null
  if (next) {
    emit("update:modelValue", next.name)
    emit("change", next)
  }
}

const menu = computed<ContextMenuItemDef[]>(() => {
  const following = tuner ? tuner.state.value.theme === STUDIO_SYSTEM : theme.system.value
  const items: ContextMenuItemDef[] = list.value.map((t) => ({
    label: t.name,
    icon:
      !following && t.name === activeName.value
        ? "lucide:check"
        : t.mode === "dark"
          ? "lucide:moon"
          : "lucide:sun",
    onSelect: () => applyTheme(t),
  }))
  if (systemPair.value) {
    items.unshift({
      label: text.value.system,
      icon: following ? "lucide:check" : "lucide:monitor",
      onSelect: followSystem,
    })
  }
  // Apart from the themes, so it does not read as one more of them.
  if (tuner) {
    items.push({
      label: text.value.openStudio,
      icon: "lucide:sliders-horizontal",
      separatorBefore: true,
      onSelect: () => (studioOpen.value = true),
    })
  }
  return items
})

/*
 * The theme the SERVER rendered is not necessarily the one the client restores:
 * SSR paints from the `lp-theme` cookie (or the default), while on the client
 * `bootstrapTheme()` deliberately wins from localStorage, which holds the full
 * token set including custom themes the server cannot name. The colours cope —
 * they are CSS variables, reapplied on boot — but a label that spells the theme
 * OUT is text, and Vue compares text: every SSR consumer logged a hydration
 * mismatch on this attribute alone.
 *
 * So the label says what the server said until the component is mounted, then
 * names the theme actually in effect. Nobody reads a tooltip in the frame
 * before hydration, and the a11y name settles on the truth.
 */
const hydrated = ref(false)
onMounted(() => {
  hydrated.value = true
})

const labelName = computed(() =>
  hydrated.value
    ? activeName.value === STUDIO_SYSTEM
      ? text.value.system
      : activeName.value
    : (list.value[0]?.name ?? ""),
)

const triggerLabel = computed(
  () => props["aria-label"] ?? text.value.trigger.replace("{name}", labelName.value),
)

usePaletteTheme(() => tuner ?? undefined, { hide: props.studioHide })
// Template notes (here, not as HTML comments at the template's root: in dev
// those make the root a fragment, so a parent's ref $el is a text node):
// The studio opens by the trigger, from the last item of its menu.
</script>

<template>
  <PopoverRoot v-model:open="studioOpen">
    <PopoverAnchor as-child>
      <span :data-lp-theme-trigger="anchorId" :class="ui.root" data-lp-theme-switcher data-part="root">
        <LpContextMenu :items="menu">
        <button
          type="button"
          :aria-label="triggerLabel"
          :title="triggerLabel"
          data-part="trigger"
          :class="[
            ui.trigger,
            wantsLabel
              ? [
                  HEIGHTS[size],
                  'rounded-pill border border-line bg-surface-raised pl-2 pr-3 text-ink hover:border-line-strong hover:bg-surface-soft',
                ]
              : [SIZES[size], 'rounded-control text-muted hover:bg-surface-soft hover:text-ink'],
          ]"
          @click="cycle"
        >
          <!-- A preview of the applied theme: its surface and brand halves. Read from
               the applied variables rather than the theme object, so the server's
               render (painted from the cookie) and the client's agree. -->
          <span
            v-if="variant !== 'icon'"
            :class="[ui.chip, CHIP[size]]"
            data-part="chip"
            style="background: linear-gradient(135deg, var(--color-surface) 50%, var(--color-brand) 50%)"
          />
          <!-- sun/moon by mode, chosen by CSS from the applied theme's mode -->
          <span v-else :class="ui.icon" data-part="icon">
            <LpIcon
              name="lucide:moon"
              :size="ICON_SIZE[size]"
              class="in-data-[theme-mode=light]:hidden"
            />
            <LpIcon
              name="lucide:sun"
              :size="ICON_SIZE[size]"
              class="hidden in-data-[theme-mode=light]:block"
            />
          </span>

          <!-- The name rolls and the pill eases to its width: the studio hangs
               from this button, and a jump here jumped the whole panel. -->
          <LpShift v-if="wantsLabel" axis="width">
            <LpRollingText :class="ui.label" data-part="label" :value="labelName" align="start" />
          </LpShift>
        </button>
        </LpContextMenu>
      </span>
    </PopoverAnchor>
    <PopoverPortal v-if="tuner" :to="portalTo">
      <PopoverContent
        :collision-padding="8"
        side="bottom"
        align="end"
        :side-offset="6"
        :aria-label="text.studio"
        :class="[POPOVER_PANEL, PANEL_FIT, ui.panel]"
        data-part="panel"
        data-lp-glide-position
        @interact-outside="keepForTrigger"
        @escape-key-down="guardOutside"
      >
        <PanelScrollbar />
        <LpThemeStudio :studio="tuner" :hide="studioHide">
          <template #start="scope"><slot name="studio-start" v-bind="scope" /></template>
          <template #end="scope"><slot name="studio-end" v-bind="scope" /></template>
        </LpThemeStudio>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>

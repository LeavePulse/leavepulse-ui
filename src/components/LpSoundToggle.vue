<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
import type { SoundPack } from "../sound/patches"
export default { inheritAttrs: false }

/** The sound toggle's parts, for its `ui` prop, `lpConfig({ ui: { soundToggle } })` and `[data-part]` CSS. */
export type SoundTogglePart =
  | "root" | "speaker" | "settings" | "chevron" | "panel" | "body" | "volume" | "heading" | "slider" | "value" | "packs" | "preview"

/** Wording of LpSoundToggle. `{pack}` is a pack's name. */
export type SoundToggleLabels = {
  /** The speaker button's name: it is a toggle, pressed while sound is on. */
  toggle: string
  /** The chevron's name. */
  settings: string
  /** Headings in the panel. */
  volume: string
  pack: string
  /** A pack's preview button. */
  preview: string
  /** The panel's on/off switch, and the menu's first item. */
  enabled: string
  /** The menu's last item, opening the panel. */
  more: string
} & Record<SoundPack, string> & Record<`${SoundPack}Note`, string>
</script>

<script setup lang="ts">
/*
 * The person's switch for interface sounds, for a header or a settings
 * page: a speaker that turns sound on and off, and beside it a chevron that
 * opens the rest (the volume, and which pack, each with a play button to hear
 * it first). All three choices are theirs and remembered (see useSound);
 * every kit component hears them at once.
 *
 *   <LpSoundToggle />            in a header, next to the theme switcher
 *   <LpSoundToggle :panel="false" />   just the speaker
 *
 * - A click on the speaker flips sound and, turning it on, plays a toggle so
 *   the person hears what they just enabled.
 * - A right-click (or a long press) on the speaker is the quick way, as on the
 *   theme switcher beside it: a menu with sound on/off, the packs (each heard
 *   as it is picked), the volume in four steps, and the full panel.
 * - The speaker is a toggle button (`aria-pressed`); the panel is a dialog
 *   with a switch, a slider and a radio list of packs.
 */
import LpButton from "./LpButton.vue"
import LpRadioGroup from "./LpRadioGroup.vue"
import { computed, ref, useId } from "vue"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { SOUND_PACK_DESCRIPTIONS, SOUND_PACK_NAMES } from "../sound/patches"
import { useSound } from "../sound/useSound"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import { afterMenuCloses } from "../composables/menuRoot"
import LpIcon from "./LpIcon.vue"
import LpPopover from "./LpPopover.vue"
import LpSlider from "./LpSlider.vue"
import LpSwitch from "./LpSwitch.vue"
import LpTooltip from "./LpTooltip.vue"

const props = withDefaults(
  defineProps<{
    /** Offer the chevron and its panel (volume, pack). */
    panel?: boolean
    size?: "sm" | "md"
    labels?: Partial<SoundToggleLabels>
    /**
     * Classes for the parts: root (the pair of buttons), speaker (the on/off
     * button), settings (the chevron button), chevron (its icon), panel (the
     * popover), body (its column), volume (the volume block), heading (the
     * small headings), slider, value (the volume figure), packs (the pack
     * list), preview (a pack's play button).
     */
    ui?: UiOverrides<SoundTogglePart>
  }>(),
  { panel: true, size: "sm" },
)

const labels = useLabels<SoundToggleLabels>(
  "soundToggle",
  {
    toggle: "Interface sounds",
    settings: "Sound settings",
    volume: "Volume",
    pack: "Sound",
    preview: "Play {pack}",
    enabled: "Interface sounds",
    more: "Sound settings…",
    soft: "Soft",
    glass: "Glass",
    wood: "Wood",
    minimal: "Minimal",
    retro: "Retro",
    softNote: SOUND_PACK_DESCRIPTIONS.soft,
    glassNote: SOUND_PACK_DESCRIPTIONS.glass,
    woodNote: SOUND_PACK_DESCRIPTIONS.wood,
    minimalNote: SOUND_PACK_DESCRIPTIONS.minimal,
    retroNote: SOUND_PACK_DESCRIPTIONS.retro,
  },
  () => props.labels,
)

const sound = useSound()
const open = ref(false)

function flip() {
  sound.enabled.value = !sound.enabled.value
  // Heard only when it turns on: off is confirmed by the silence.
  sound.play("toggle-on")
}

const uid = useId()
const packOptions = computed(() => SOUND_PACK_NAMES.map((name) => ({ value: name, label: labels.value[name], description: labels.value[`${name}Note`] })))
// Arrows through the packs pick each one in turn: the new pack is heard once the arrows stop, not a chord per step.
let packTimer = 0
function choose(pack: SoundPack) {
  sound.pack.value = pack
  window.clearTimeout(packTimer)
  packTimer = window.setTimeout(() => sound.play("success", { force: true }), 220)
}
/* Heard in that pack, without making it the person's choice (writing the pack
   and back stored a pack nobody picked, hiding the look's and the config's). */
function preview(pack: SoundPack) {
  sound.play("success", { force: true, pack })
}

const percent = computed({
  get: () => Math.round(sound.volume.value * 100),
  set: (v: number) => (sound.volume.value = v / 100),
})
// The new level is heard as the slider is let go, not on every step of a drag.
let previewTimer = 0
function onVolume() {
  window.clearTimeout(previewTimer)
  previewTimer = window.setTimeout(() => sound.play("tap", { force: true }), 180)
}

/* The right-click menu: the panel's choices, quickly. */
const VOLUME_STEPS = [25, 50, 75, 100]
const menu = computed<ContextMenuItemDef[]>(() => [
  { label: labels.value.enabled, checked: sound.enabled.value, onSelect: flip },
  ...SOUND_PACK_NAMES.map((name, i) => ({
    label: labels.value[name],
    selected: sound.pack.value === name,
    separatorBefore: i === 0,
    onSelect: () => choose(name),
  })),
  {
    label: labels.value.volume,
    icon: "lucide:volume-1",
    separatorBefore: true,
    children: VOLUME_STEPS.map((step) => ({
      label: `${step}%`,
      // The step the current level rounds to.
      selected: Math.abs(percent.value - step) < 12.5,
      onSelect: () => {
        percent.value = step
        sound.play("tap", { force: true })
      },
    })),
  },
  ...(props.panel ? [{ label: labels.value.more, icon: "lucide:sliders-horizontal", onSelect: () => afterMenuCloses(() => (open.value = true), rootEl.value) }] : []),
])

// Opened from the menu, the panel waits for the menu to close and hand focus back, or that return pulled focus out of it.
const rootEl = ref<HTMLElement | null>(null)
/*
 * Opened from the menu, the panel must not take the menu handing focus back
 * to the speaker (or the menu's own closing layer) for a click outside it.
 */
function keepOpen(event: Event) {
  const original = (event as CustomEvent<{ originalEvent?: Event }>).detail?.originalEvent
  const target = (original ?? event).target as Element | null
  if (target?.closest?.("[data-lp-sound-toggle]") || target?.closest?.('[data-dismissable-layer][data-state="closed"]')) {
    event.preventDefault()
  }
}

const BOX = { sm: "h-8", md: "h-9" } as const
const ui = useUi<SoundTogglePart>(
  "soundToggle",
  () => ({
    root: `inline-flex items-stretch rounded-control border border-line bg-surface-soft ${BOX[props.size]}`,
    speaker:
      "lp-tap grid aspect-square place-items-center text-muted outline-none transition-colors duration-[var(--duration-fast)] hover:text-ink focus-visible:ring-2 focus-visible:ring-ring",
    settings:
      "grid w-6 place-items-center rounded-e-control border-s border-line text-muted outline-none transition-colors duration-[var(--duration-fast)] hover:text-ink focus-visible:ring-2 focus-visible:ring-ring",
    chevron: "transition-transform duration-[var(--duration-fast)]",
    panel: "w-72 p-3",
    body: "flex flex-col gap-3",
    volume: "flex flex-col gap-1.5",
    heading: "text-xs font-medium text-muted",
    slider: "flex-1",
    value: "w-8 text-end text-xs tabular-nums text-muted",
    packs: "gap-1",
    preview: "rounded-full text-muted hover:text-ink",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
</script>

<template>
  <div ref="rootEl" v-bind="rest" :class="rootClass" data-lp-sound-toggle data-part="root" :data-on="sound.enabled.value ? '' : undefined">
    <LpContextMenu :items="menu">
    <LpTooltip :content="labels.toggle" label>
      <button
        type="button"
        data-part="speaker"
        :class="[ui.speaker, panel ? 'rounded-s-control' : 'rounded-control', sound.enabled.value ? 'text-ink' : '']"
        :aria-pressed="sound.enabled.value ? 'true' : 'false'"
        data-lp-sound-speaker
        @click="flip"
      >
        <span class="relative grid size-4 place-items-center">
          <Transition
            mode="out-in"
            enter-active-class="transition-[opacity,scale] duration-[var(--duration-fast)] ease-[var(--ease-settle)] motion-reduce:transition-none"
            enter-from-class="scale-75 opacity-0"
            leave-active-class="transition-[opacity,scale] duration-[var(--duration-fast)] motion-reduce:transition-none"
            leave-to-class="scale-75 opacity-0"
          >
            <LpIcon v-if="sound.enabled.value" key="on" name="lucide:volume-2" :size="16" />
            <LpIcon v-else key="off" name="lucide:volume-x" :size="16" />
          </Transition>
        </span>
      </button>
    </LpTooltip>
    </LpContextMenu>

    <LpPopover v-if="panel" v-model:open="open" align="end" :panel-class="ui.panel" :aria-label="labels.settings" @interact-outside="keepOpen">
      <template #trigger>
        <button
          type="button"
          :class="ui.settings"
          data-part="settings"
          :aria-label="labels.settings"
          data-lp-sound-settings
        >
          <LpIcon name="lucide:chevron-down" :size="12" :class="[ui.chevron, open ? 'rotate-180' : '']" data-part="chevron" />
        </button>
      </template>

      <div :class="ui.body" data-part="body">
        <LpSwitch v-model="sound.enabled.value" :label="labels.enabled" />

        <div :class="[ui.volume, sound.enabled.value ? '' : 'opacity-55']" data-part="volume">
          <span :class="ui.heading" data-part="heading">{{ labels.volume }}</span>
          <div class="flex items-center gap-2">
            <LpIcon name="lucide:volume-1" :size="14" class="text-muted" />
            <LpSlider v-model="percent" :min="0" :max="100" :aria-label="labels.volume" :class="ui.slider" data-part="slider" @update:model-value="onVolume" />
            <span :class="ui.value" data-part="value">{{ percent }}</span>
          </div>
        </div>

        <div class="flex flex-col gap-1">
          <span :id="`${uid}-pack`" :class="ui.heading" data-part="heading">{{ labels.pack }}</span>
          <!-- The kit's radio group: one Tab stop, arrows move and pick. -->
          <LpRadioGroup
            :model-value="sound.pack.value"
            :options="packOptions"
            :aria-labelledby="`${uid}-pack`"
            :class="ui.packs"
            data-part="packs"
            @update:model-value="(v: string) => choose(v as SoundPack)"
          >
            <template #option-end="{ option }">
              <LpButton
                variant="ghost" size="xs" square
                :class="ui.preview"
                data-part="preview"
                :aria-label="labels.preview.replace('{pack}', labels[option.value as SoundPack])"
                @click.prevent.stop="preview(option.value as SoundPack)"
              >
                <LpIcon name="lucide:play" :size="12" />
              </LpButton>
            </template>
          </LpRadioGroup>
        </div>
      </div>
    </LpPopover>
  </div>
</template>

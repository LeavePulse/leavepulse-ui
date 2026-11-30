import { reactive } from "vue"
import { LpButton, LpChatComposer, LpReactions, LpSegmented, LpSlideConfirm, LpSwitch, LpWheelPicker, SOUND_PACK_DESCRIPTIONS, SOUND_PACK_NAMES, useToast } from "../../../../src"
import { ConfigScope, SoundBoard } from "../../demos"
import type { EntryDef } from "../shared"

export default {
  name: "Sounds",
  description:
    "Interface sounds, synthesised on the spot (no audio files): a switch that clicks, a toast that chimes, a slide that confirms, a message that whooshes. Off until the person turns them on; their choice and volume are remembered and shared by every component.\n\n- `useSound()` gives `enabled`, `volume`, `pack` and `play(name)`; put its `enabled` on a switch in the app's settings.\n- The app sets defaults with `lpConfig({ sound: { pack, volume, enabled, taps, muted } })`; the person's own choice wins.\n- Packs: `soft` (warm rounded tones, the default), `glass` (small FM bells, airy), `wood` (a soft mallet on a marimba, dry), `minimal` (short quiet blips for tools in constant use), `retro` (filtered 8-bit chirps; the pixel look's default). Every pack says the same things the same way: rising is on and good, falling is off and wrong, all notes from one pentatonic scale, frequent sounds quieter than important ones.\n- Kit components play their own: LpSwitch/LpCheckbox, toasts by kind, LpButton confirm and LpSlideConfirm, LpModal/LpDrawer open and close, LpWheelPicker, LpReactions, LpChatComposer. `tap` on every button press is opt-in (`taps: true`).\n- Nothing plays while the page is hidden or before the person has interacted with it (the browser's rule).",
  components: { ConfigScope, SoundBoard, LpButton, LpSwitch, LpSlideConfirm, LpWheelPicker, LpReactions, LpChatComposer, LpSegmented },
  state: () => {
    const toast = useToast()
    const s = reactive({
      pack: "soft",
      packs: SOUND_PACK_NAMES.map((value) => ({ value, label: value[0]!.toUpperCase() + value.slice(1) })),
      descriptions: SOUND_PACK_DESCRIPTIONS,
      taps: false,
      wifi: true,
      hour: 9,
      hours: Array.from({ length: 24 }, (_, i) => ({ value: i, label: String(i).padStart(2, "0") })),
      reactions: [{ emoji: "👍", count: 3 }] as { emoji: string; count: number; mine?: boolean }[],
      draft: "",
      react(emoji: string, on: boolean) {
        const r = s.reactions.find((x) => x.emoji === emoji)
        if (r) {
          r.count += on ? 1 : -1
          r.mine = on
          s.reactions = s.reactions.filter((x) => x.count > 0)
        } else s.reactions.push({ emoji, count: 1, mine: true })
      },
      toast,
    })
    return s
  },
  template: `<ConfigScope :sound="{ pack, taps }">
  <div class="flex w-[36rem] max-w-full flex-col gap-5">
    <div class="flex flex-wrap items-center gap-3">
      <LpSegmented v-model="pack" :options="packs" size="sm" aria-label="Sound pack" />
      <LpSwitch v-model="taps" label="Tap on every button" />
    </div>
    <p class="-mt-3 text-xs text-muted">{{ descriptions[pack] }}</p>
    <SoundBoard />
    <div class="grid gap-4 rounded-card border border-line bg-surface-raised p-4 sm:grid-cols-2">
      <LpSwitch v-model="wifi" label="Wi-Fi" />
      <div class="flex flex-wrap gap-1.5">
        <LpButton size="sm" @click="toast.success('Saved')">Success</LpButton>
        <LpButton size="sm" variant="danger" @click="toast.error('Could not save')">Error</LpButton>
        <LpButton size="sm" variant="outline" @click="toast.info('New version')">Info</LpButton>
      </div>
      <LpSlideConfirm :labels="{ slide: 'Slide to deploy' }" :action="() => new Promise((r) => setTimeout(r, 600))" />
      <LpButton confirm="again" variant="danger" size="sm">Delete</LpButton>
      <div class="w-24"><LpWheelPicker v-model="hour" :options="hours" label="Hour" :rows="3" /></div>
      <LpReactions :items="reactions" @toggle="react" />
      <LpChatComposer v-model="draft" class="sm:col-span-2" :attachments="false" />
    </div>
  </div>
</ConfigScope>`,
  thumb: `<div class="flex items-center gap-3 text-muted"><span class="text-3xl">🔊</span><span class="text-sm">soft · glass · wood · minimal · retro</span></div>`,
  thumbState: false,
} satisfies EntryDef

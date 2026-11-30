import { reactive } from "vue"
import { LpButton, LpChatComposer, LpReactions, LpSlideConfirm, LpSwitch, LpSoundToggle, LpWheelPicker, useToast } from "../../../../src"
import { ConfigScope, SoundBoard } from "../../demos"
import type { EntryDef } from "../shared"

export default {
  name: "Sounds",
  description:
    "Interface sounds, synthesised on the spot (no audio files): a switch that clicks, a toast that chimes, a slide that confirms, a message that whooshes. Off until the person turns them on; their choice and volume are remembered and shared by every component.\n\n- `LpSoundToggle` is the person's control, for a header: the speaker turns sound on and off, the chevron opens volume and pack, each pack with a play button. `useSound()` gives the same `enabled`, `volume`, `pack` and `play(name)` for an app's own settings.\n- The person's choices (on/off, volume, pack) are remembered and win over the app's defaults.\n- The app sets defaults with `lpConfig({ sound: { pack, volume, enabled, taps, muted } })`; the person's own choice wins.\n- Packs: `soft` (warm rounded tones, the default), `glass` (small FM bells, airy), `wood` (a soft mallet on a marimba, dry), `minimal` (short quiet blips for tools in constant use), `retro` (filtered 8-bit chirps; the pixel look's default). Every pack says the same things the same way: rising is on and good, falling is off and wrong, all notes from one pentatonic scale, frequent sounds quieter than important ones.\n- Kit components play their own: LpSwitch/LpCheckbox, toasts by kind, LpButton confirm and LpSlideConfirm, LpModal/LpDrawer open and close, LpWheelPicker, LpReactions, LpChatComposer. `tap` on every button press is opt-in (`taps: true`).\n- Nothing plays while the page is hidden or before the person has interacted with it (the browser's rule).",
  components: { ConfigScope, SoundBoard, LpButton, LpSwitch, LpSlideConfirm, LpWheelPicker, LpReactions, LpChatComposer, LpSoundToggle },
  state: () => {
    const toast = useToast()
    const s = reactive({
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
  template: `<ConfigScope :sound="{ taps }">
  <div class="flex w-[36rem] max-w-full flex-col gap-5">
    <div class="flex flex-wrap items-center gap-3">
      <LpSoundToggle />
      <span class="text-xs text-muted">← the person's control (also in this site's header): on/off, volume, pack</span>
      <LpSwitch v-model="taps" label="Tap on every button" />
    </div>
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
  thumb: `<div class="flex flex-col items-center gap-4">
  <div class="flex h-14 items-center gap-1"><span class="w-1.5 rounded-full bg-ink/20" style="height:6px" /><span class="w-1.5 rounded-full bg-ink/20" style="height:10px" /><span class="w-1.5 rounded-full bg-ink/20" style="height:16px" /><span class="w-1.5 rounded-full bg-ink/20" style="height:12px" /><span class="w-1.5 rounded-full bg-ink/20" style="height:22px" /><span class="w-1.5 rounded-full bg-ink/20" style="height:30px" /><span class="w-1.5 rounded-full bg-ink/20" style="height:18px" /><span class="w-1.5 rounded-full bg-ink/20" style="height:26px" /><span class="w-1.5 rounded-full bg-brand" style="height:40px" /><span class="w-1.5 rounded-full bg-brand" style="height:52px" /><span class="w-1.5 rounded-full bg-brand" style="height:34px" /><span class="w-1.5 rounded-full bg-brand" style="height:46px" /><span class="w-1.5 rounded-full bg-brand" style="height:28px" /><span class="w-1.5 rounded-full bg-brand" style="height:20px" /><span class="w-1.5 rounded-full bg-brand" style="height:14px" /><span class="w-1.5 rounded-full bg-ink/20" style="height:24px" /><span class="w-1.5 rounded-full bg-ink/20" style="height:12px" /><span class="w-1.5 rounded-full bg-ink/20" style="height:8px" /><span class="w-1.5 rounded-full bg-ink/20" style="height:14px" /><span class="w-1.5 rounded-full bg-ink/20" style="height:6px" /></div>
  <div class="flex flex-wrap justify-center gap-1.5 text-[11px]"><span class="rounded-pill bg-brand px-2 py-0.5 text-ink-inverse">soft</span><span class="rounded-pill border border-line px-2 py-0.5 text-muted">glass</span><span class="rounded-pill border border-line px-2 py-0.5 text-muted">wood</span><span class="rounded-pill border border-line px-2 py-0.5 text-muted">minimal</span><span class="rounded-pill border border-line px-2 py-0.5 text-muted">retro</span></div>
</div>`,
  thumbState: false,
} satisfies EntryDef

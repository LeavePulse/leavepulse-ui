import { reactive } from "vue"
import { LpButton, LpDynamicIsland, LpProgress } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Dynamic island",
  description:
    "A small dark pill that grows into whatever is going on and shrinks back when it is over: an upload, a call, a timer, \"deployed\". One place on screen for live activity instead of a toast per event.\n\n- `view` names the slot shown. The pill takes that content's own size. The morph is one spring running 0 to 1 (`bounce` 0..100, 40 by default): width, height, corner and the new content's fade are all read off it, while a brief uniform swell on its own clock gives it life without bending the corner.\n- `tone`: black or white. `--lp-island-radius` keeps inner corners concentric.\n- `null` (or a view with no slot) is the bare pill.\n- A live region: each view's text is read out. Under reduced motion it changes size at once.",
  components: { LpDynamicIsland, LpButton, LpProgress },
  state: () => {
    const s = reactive({
      view: null as string | null,
      bounce: 40,
      tone: "black" as "black" | "white",
      progress: 0,
      timer: 0 as ReturnType<typeof setInterval> | 0,
      upload: () => {
        clearInterval(s.timer)
        s.view = "upload"
        s.progress = 0
        s.timer = setInterval(() => {
          s.progress = Math.min(100, s.progress + 7)
          if (s.progress >= 100) {
            clearInterval(s.timer)
            s.view = "done"
            setTimeout(() => { if (s.view === "done") s.view = null }, 2200)
          }
        }, 180)
      },
      call: () => { clearInterval(s.timer); s.view = "call" },
      clear: () => { clearInterval(s.timer); s.view = null },
    })
    return s
  },
  template: `<div class="flex w-[28rem] max-w-full flex-col items-center gap-8">
  <LpDynamicIsland :view="view" :bounce="bounce" :tone="tone">
    <template #upload>
      <div class="flex w-72 items-center gap-3 px-4 py-3">
        <span class="text-sm font-medium">Uploading world.zip</span>
        <LpProgress :value="progress" class="flex-1" aria-label="Upload" />
        <span class="w-9 text-right text-xs tabular-nums opacity-70">{{ progress }}%</span>
      </div>
    </template>
    <template #done>
      <div class="flex items-center gap-2 px-4 py-2 text-sm font-medium"><span class="text-action">●</span> Deployed</div>
    </template>
    <template #call>
      <div class="flex w-80 flex-col gap-3 p-4">
        <div class="flex items-center gap-3">
          <span class="size-10 bg-gradient-to-br from-brand to-action" style="border-radius: calc(var(--lp-island-radius) - 16px)" />
          <div class="flex-1"><p class="text-sm font-semibold">Mia</p><p class="text-xs opacity-60">Voice call · 0:42</p></div>
        </div>
        <div class="flex justify-end gap-2">
          <button type="button" class="rounded-pill bg-current/10 px-3 py-1 text-xs" @click="clear">Mute</button>
          <button type="button" class="rounded-pill bg-danger px-3 py-1 text-xs font-medium" @click="clear">End</button>
        </div>
      </div>
    </template>
  </LpDynamicIsland>
  <div class="flex flex-wrap justify-center gap-2">
    <LpButton size="sm" variant="outline" @click="upload">Upload</LpButton>
    <LpButton size="sm" variant="outline" @click="call">Incoming call</LpButton>
    <LpButton size="sm" variant="ghost" @click="clear">Idle</LpButton>
    <LpButton size="sm" variant="ghost" @click="tone = tone === 'black' ? 'white' : 'black'">Tone: {{ tone }}</LpButton>
  </div>
</div>`,
  thumbState: false,
  thumb: `<div class="flex flex-col items-center gap-3">
  <div class="h-6 w-20 rounded-full bg-[oklch(0.16_0_0)] shadow-panel" />
  <div class="flex w-52 items-center gap-2 rounded-full bg-[oklch(0.16_0_0)] px-3 py-2 text-[11px] text-white shadow-panel">Uploading <span class="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15"><span class="block h-full w-2/3 rounded-full bg-brand" /></span> 64%</div>
</div>`,
} satisfies EntryDef

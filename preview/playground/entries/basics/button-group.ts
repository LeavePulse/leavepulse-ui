import { reactive } from "vue"
import { LpButton, LpButtonGroup, LpIcon, LpInput, LpSplitButton } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Button group",
  description:
    "Buttons joined into one control. Inner corners square off, neighbours share one border line, and the hovered or focused one rises so its ring is whole. `orientation=\"vertical\"` stacks them; it is a group to a screen reader, so name it.\n\nLpSplitButton is the usual action with its variants a click away: \"Start ▾\". The main part is an LpButton (`action`, `loading`, `confirm` work as there); the caret opens an LpDropdownMenu of `items`.",
  components: { LpButton, LpButtonGroup, LpIcon, LpInput, LpSplitButton },
  state: () => {
    const s = reactive({
      last: "—",
      start: (): Promise<unknown> => new Promise((r) => setTimeout(() => { s.last = "Start"; r(null) }, 700)),
      startItems: [
        { label: "Start in safe mode", icon: "lucide:shield", onSelect: (): void => { s.last = "Safe mode" } },
        { label: "Start with console open", icon: "lucide:terminal", onSelect: (): void => { s.last = "With console" } },
      ],
      backupItems: [
        { label: "Backup world only", onSelect: (): void => { s.last = "World backup" } },
        { label: "Schedule…", onSelect: (): void => { s.last = "Schedule" } },
      ],
    })
    return s
  },
  template: `<div class="flex flex-col items-start gap-5">
  <LpButtonGroup aria-label="Power">
    <LpButton variant="outline"><LpIcon name="lucide:play" :size="14" />Start</LpButton>
    <LpButton variant="outline"><LpIcon name="lucide:square" :size="14" />Stop</LpButton>
    <LpButton variant="outline"><LpIcon name="lucide:rotate-cw" :size="14" />Restart</LpButton>
  </LpButtonGroup>
  <div class="flex gap-3">
    <LpSplitButton label="Start" icon="lucide:play" :action="start" :items="startItems" />
    <LpSplitButton label="Backup" variant="outline" :items="backupItems" @click="last = 'Backup'" />
  </div>
  <LpButtonGroup aria-label="Server address" class="w-80">
    <LpInput model-value="play.example.net:25565" readonly class="flex-1" aria-label="Address" />
    <LpButton variant="outline">Copy</LpButton>
  </LpButtonGroup>
  <p class="text-sm text-muted">Last: <span class="font-medium text-ink">{{ last }}</span></p>
</div>`,
  thumbState: false,
  thumb: `<div class="flex flex-col items-center gap-3 text-xs">
  <div class="flex"><span class="rounded-s-control border border-line px-3 py-1.5">Start</span><span class="-ms-px border border-line px-3 py-1.5">Stop</span><span class="-ms-px rounded-e-control border border-line px-3 py-1.5">Restart</span></div>
  <div class="flex"><span class="rounded-s-control bg-brand px-3 py-1.5 font-medium text-ink-inverse">▶ Start</span><span class="rounded-e-control border-s border-ink-inverse/20 bg-brand px-2 py-1.5 text-ink-inverse">⌄</span></div>
</div>`,
} satisfies EntryDef

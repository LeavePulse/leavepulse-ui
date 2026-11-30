import { reactive } from "vue"
import { LpButton, LpCollapse, LpIcon, LpInput, LpSwitch } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Collapse",
  description:
    "Content that comes and goes by folding open and shut, with no chrome of its own: fields that a switch reveals, a details row, a toolbar group sliding out sideways (`axis=\"width\"`). Toggling mid-way reverses from where it is. `keepMounted` keeps a closed body in the DOM so its state survives, `lazy` delays mounting it until first opened. Reduced motion: instant.",
  components: { LpCollapse, LpSwitch, LpInput, LpButton, LpIcon },
  state: () => reactive({ proxy: true, tools: false, log: [] as string[] }),
  template: `<div class="flex w-96 flex-col gap-5">
  <div class="flex flex-col rounded-card border border-line bg-surface-soft p-4">
    <label class="flex items-center gap-2 text-sm text-ink"><LpSwitch v-model="proxy" /> Use a proxy</label>
    <LpCollapse v-model:open="proxy" keep-mounted @opened="log.unshift('opened')" @closed="log.unshift('closed')">
      <div class="grid gap-3 pt-4">
        <LpInput placeholder="Host" />
        <LpInput placeholder="Port" />
      </div>
    </LpCollapse>
  </div>
  <div class="flex items-center gap-2">
    <LpButton size="sm" variant="soft" @click="tools = !tools">
      <LpIcon :name="tools ? 'lucide:chevron-left' : 'lucide:chevron-right'" :size="14" /> Tools
    </LpButton>
    <LpCollapse v-model:open="tools" axis="width">
      <div class="flex gap-2 whitespace-nowrap">
        <LpButton size="sm" variant="ghost">Bold</LpButton>
        <LpButton size="sm" variant="ghost">Italic</LpButton>
        <LpButton size="sm" variant="ghost">Link</LpButton>
      </div>
    </LpCollapse>
  </div>
  <p class="text-xs text-muted">Events: {{ log.slice(0, 4).join(", ") || "—" }}</p>
</div>`,
  thumb: `<div class="flex w-64 flex-col rounded-card border border-line bg-surface-soft p-3">
  <div class="flex items-center gap-2 text-sm text-ink"><LpSwitch :model-value="tOpen" /> Use a proxy</div>
  <LpCollapse :open="tOpen">
    <div class="grid gap-2 pt-3">
      <div class="h-7 rounded-control border border-line bg-surface"></div>
      <div class="h-7 rounded-control border border-line bg-surface"></div>
    </div>
  </LpCollapse>
</div>`,
  thumbLoop: { every: 1600, frames: [{ tOpen: true }, { tOpen: false }] },
} satisfies EntryDef

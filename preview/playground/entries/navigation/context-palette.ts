import CommandContextDemo from "../../CommandContextDemo.vue"
import type { EntryDef } from "../shared"

export default { name: "Contextual palette",
  description: "A palette built from the current page: fields keep their original bindings, tabs and table actions register themselves, and Theme opens a draft editor. Page commands add a validated input step and an action with Undo. Try CPU, Theme, dtnrb, @, #, &, >, ?; Alt+P pins the highlighted result. See README for the provider and registration API.",
  components: { CommandContextDemo }, template: `<CommandContextDemo />`,
  thumb: `<div class="w-56 overflow-hidden rounded-card border border-line bg-surface-raised text-xs shadow-panel">
  <div class="flex items-center gap-2 border-b border-line px-3 py-2 text-muted"><span class="text-brand">›</span>cpu<span class="ms-auto rounded border border-line px-1 text-[10px]">Ctrl K</span></div>
  <div class="px-2 py-1 text-[10px] font-semibold uppercase text-muted">This page</div>
  <div class="mx-1 rounded-control bg-brand-soft px-2 py-1.5 text-ink">CPU limit · field</div>
  <div class="px-3 py-1.5 text-muted">Sort table by CPU</div>
  <div class="px-3 py-1.5 text-muted">Theme…</div>
</div>`,
  thumbState: false,
} satisfies EntryDef

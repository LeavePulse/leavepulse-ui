import { reactive } from "vue"
import { LpButton, LpChart, LpIcon, LpKeys, LpContextMenu, LpTour, hints, openContextMenu, type TourContext } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Tour",
  description:
    "A guided walk over the real interface: each step lights its target through the scrim and explains it in a card beside it.\n\n- Keyboard: arrow keys and Enter step through, Escape closes.\n- Targets: a `v-hint` id, a selector or an element; a step whose target is not on the page is skipped, so a tour built from the hinted controls only ever shows what this user can see.\n- `try` steps wait for the user to press the control themselves (with an optional \"do it for me\").\n- `enter` can open what the target lives in, registering its undo with `onLeave` (this step) or `onEnd` (the rest of the tour), so the page is left as it was found.\n- On a phone the card becomes a sheet at the bottom.",
  components: { LpTour, LpButton, LpContextMenu, LpChart, LpIcon, LpKeys },
  state: () =>
    reactive({
      open: false,
      step: 0,
      log: "",
      steps: [
        { title: "A quick look around", text: "Three controls, one minute. Arrow keys work too." },
        { target: "demo.search", title: "Search", text: "Finds people, roles and channels.", keys: "Ctrl+K" },
        { target: "demo.export", title: "Export", text: "Downloads what the table shows, filters included.", try: true, perform: () => {} },
        { target: "demo.missing", title: "Not on this page", text: "Skipped: the target is not rendered for this user." },
        { target: "demo.chart", title: "Traffic", text: "Requests per hour. Empty here, so the chart draws an example while this step is on it." },
        {
          target: () => document.querySelector("[role=menu]"),
          title: "Row menu",
          text: "Right-click any row for its actions. The tour opened this one for you and closes it when you move on.",
          side: "right",
          enter: ({ onLeave }: TourContext) => {
            const row = hints.element("demo.row")
            if (!row) return
            onLeave(openContextMenu(row))
          },
        },
      ],
    }),
  template: `<div class="flex w-full max-w-md flex-col gap-3">
  <div class="flex flex-wrap gap-2">
    <LpButton v-hint="'demo.search'" variant="outline" size="sm">Search</LpButton>
    <LpButton v-hint="'demo.export'" variant="outline" size="sm" @click="log = 'Exported'">Export</LpButton>
  </div>
  <div v-hint="'demo.chart'">
    <LpChart :series="[{ name: 'Requests', data: [] }, { name: 'Errors', data: [], axis: 'right' }]" :height="140" />
  </div>
  <LpContextMenu :items="[{ label: 'Open card' }, { label: 'Copy ID' }]">
    <div v-hint="'demo.row'" class="rounded-control border border-line px-3 py-2 text-sm">Row: right-click me</div>
  </LpContextMenu>
  <div class="flex items-center gap-3">
    <LpButton size="sm" @click="step = 0; open = true">Start the tour</LpButton>
    <span class="text-xs text-muted">{{ log }}</span>
  </div>
  <LpTour v-model:open="open" v-model:step="step" :steps="steps" @finish="log = 'Finished'" @dismiss="(at) => log = 'Closed on step ' + (at + 1)" />
</div>`,
  thumb: `<div class="flex items-center gap-3">
  <div class="rounded-control p-1 ring-2 ring-brand ring-offset-2 ring-offset-surface">
    <LpButton variant="outline" size="sm">{{ ["Search", "Filters", "Export"][tStep] }}</LpButton>
  </div>
  <div class="w-48 rounded-card border border-line bg-surface-overlay p-3 text-sm text-ink shadow-panel">
    <div class="flex items-start justify-between gap-2"><p class="m-0 font-medium">{{ ["Search", "Filters", "Export"][tStep] }}</p><LpIcon name="lucide:x" :size="14" class="text-muted" /></div>
    <p class="m-0 mt-1 text-xs text-muted">{{ ["Finds people, roles and channels.", "Narrows the list to what matters.", "Saves the table as a CSV file."][tStep] }}</p>
    <LpKeys :combo="['Ctrl+K', 'Ctrl+F', 'Ctrl+E'][tStep]" size="sm" class="mt-1.5" />
    <div class="mt-2 flex items-center justify-between"><span class="text-xs tabular-nums text-muted">{{ tStep + 2 }} / 5</span><LpButton size="xs">Next</LpButton></div>
  </div>
</div>`,
  thumbLoop: { every: 2000, frames: [{ tStep: 0 }, { tStep: 1 }, { tStep: 2 }] },
} satisfies EntryDef

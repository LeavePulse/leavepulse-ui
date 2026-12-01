import { reactive } from "vue"
import { LpTooltipProvider, LpButton, LpIcon, LpTooltip } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Tooltip",
  description:
    "Themed replacement for the native `title` attribute, which the OS draws (so it looks different on every platform), delays about a second, cannot wrap, and is read inconsistently by screen readers.\n\n- Opens on keyboard focus as well as hover and closes on Escape.\n- Naming: use `label` when the tip IS the control's name (an icon button) and it becomes the accessible name; leave it off when the control already has a name and the tip only adds to it.\n- Placement: `side`, `delay` and `side-offset` tune placement and timing.\n- Groups: wrap a group in LpTooltipProvider and neighbouring tips open without a second delay. In a group the tip grows out of its button and drains back into it, and moving to a neighbour (pointer or Tab) carries the open tip over on a spring instead of closing and reopening it (`:travel=\"false\"` on the provider turns that off). Reduced motion swaps at once.",
  components: { LpTooltip, LpTooltipProvider, LpButton, LpIcon },
  state: () => reactive({}),
  template: `<div class="flex flex-wrap items-center gap-3">
  <!-- Names the button: it has no visible text of its own. -->
  <LpTooltip content="Delete instance" label>
    <LpButton variant="ghost"><LpIcon name="lucide:trash-2" :size="16" /></LpButton>
  </LpTooltip>

  <!-- Describes a button that already has a name. -->
  <LpTooltip content="Copies the whole folder — this can take a while">
    <LpButton variant="outline">Duplicate</LpButton>
  </LpTooltip>

  <LpTooltip content="Appears below instead" side="bottom">
    <LpButton variant="ghost">Side</LpButton>
  </LpTooltip>

  <LpTooltip content="No waiting" :delay="0">
    <LpButton variant="ghost">Instant</LpButton>
  </LpTooltip>

  <LpTooltip content="A longer explanation that wraps onto several lines instead of running off the edge of the screen the way a native title would.">
    <LpButton variant="ghost">Long text</LpButton>
  </LpTooltip>

  <!-- One provider for a toolbar: after the first tip, moving to a neighbour carries the tip over to it. -->
  <LpTooltipProvider :delay="400">
    <div class="flex gap-1 rounded-control border border-line p-1">
      <LpTooltip content="Bold" label><LpButton variant="ghost" size="sm"><LpIcon name="lucide:bold" :size="16" /></LpButton></LpTooltip>
      <LpTooltip content="Italic" label><LpButton variant="ghost" size="sm"><LpIcon name="lucide:italic" :size="16" /></LpButton></LpTooltip>
      <LpTooltip content="Underline" label><LpButton variant="ghost" size="sm"><LpIcon name="lucide:underline" :size="16" /></LpButton></LpTooltip>
    </div>
  </LpTooltipProvider>
</div>`,
  thumb: `<div class="flex flex-col items-center gap-1.5">
  <div class="rounded-control border border-line bg-surface-overlay px-2.5 py-1.5 text-xs text-ink shadow-panel transition duration-300 ease-out" :class="tShow ? '' : 'translate-y-1 opacity-0'">Delete instance</div>
  <LpButton variant="outline" square aria-label="Delete instance"><LpIcon name="lucide:trash-2" :size="16" /></LpButton>
</div>`,
  thumbLoop: { every: 1500, frames: [{ tShow: true }, { tShow: true }, { tShow: false }] },
} satisfies EntryDef

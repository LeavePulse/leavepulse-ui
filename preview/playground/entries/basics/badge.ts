import { LpBadge } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Badge",
  description: "Status pills in tonal variants.",
  components: { LpBadge },
  template: `<div class="flex flex-wrap gap-2">
  <LpBadge tone="neutral" dot>Neutral</LpBadge>
  <LpBadge tone="brand" dot>Online</LpBadge>
  <LpBadge tone="action">Active</LpBadge>
  <LpBadge tone="success" dot>Success</LpBadge>
  <LpBadge tone="outline">Outline</LpBadge>
  <LpBadge tone="danger" dot>Error</LpBadge>
</div>`,
  thumb: `<div class="flex max-w-64 flex-wrap justify-center gap-2">
  <LpBadge :tone="['brand', 'warning', 'neutral'][tStatus]" dot>{{ ["Online", "Away", "Offline"][tStatus] }}</LpBadge>
  <LpBadge tone="success" dot>Healthy</LpBadge>
  <LpBadge tone="action">Active</LpBadge>
  <LpBadge tone="danger" dot>Error</LpBadge>
  <LpBadge tone="neutral">Draft</LpBadge>
  <LpBadge tone="outline">v2.4</LpBadge>
</div>`,
  thumbLoop: { every: 1800, frames: [{ tStatus: 0 }, { tStatus: 1 }, { tStatus: 2 }] },
} satisfies EntryDef

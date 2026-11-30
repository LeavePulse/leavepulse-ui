import { reactive } from "vue"
import { LpBadge, LpButton, LpCard, LpShift } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Shift",
  description:
    "Eases a box whose size comes from its content, so what sits around it glides instead of jumping.\n\n- Use it wherever a change of content changes measurements: a toolbar gaining a button, a label swapped by a translation, a validation message appearing under a field.\n- `axis` picks the dimension that is content-derived; pin only the one that actually moves.\n- It is the NEIGHBOURS that motivate it: the row below is what jolts when a box above resizes in one frame.",
  components: { LpShift, LpButton, LpBadge, LpCard },
  state: () =>
    reactive({
      eased: true,
      extra: false,
      detail: false,
    }),
  template: `<div class="flex w-96 flex-col gap-4">
  <div class="flex items-center gap-2">
    <LpButton size="sm" variant="outline" @click="extra = !extra">
      {{ extra ? 'Remove' : 'Add' }} a control
    </LpButton>
    <LpButton size="sm" variant="outline" @click="detail = !detail">
      {{ detail ? 'Collapse' : 'Expand' }} detail
    </LpButton>
    <LpButton size="sm" variant="ghost" @click="eased = !eased">
      {{ eased ? 'Easing on' : 'Easing off' }}
    </LpButton>
  </div>

  <!-- width: the row of controls is content-derived, and the badge after it is
       what would otherwise jump sideways. -->
  <div class="flex items-center gap-2">
    <LpShift axis="width" :disabled="!eased">
      <div class="flex items-center gap-2">
        <LpButton size="sm">Deploy</LpButton>
        <LpButton v-if="extra" size="sm" variant="outline">Roll back</LpButton>
      </div>
    </LpShift>
    <LpBadge tone="neutral">\u2190 this shifts</LpBadge>
  </div>

  <!-- height: the card grows, and the line under it rides the tween. -->
  <LpShift axis="height" :disabled="!eased">
    <LpCard variant="flat" padded>
      <p class="m-0 text-sm text-ink">app-vps-1 \u00b7 healthy</p>
      <p v-if="detail" class="m-0 mt-2 text-sm leading-relaxed text-muted">
        14 services, last reconciled 40 seconds ago. The private address is
        pinned to the bridge, and the health gate reads the ready endpoint.
      </p>
    </LpCard>
  </LpShift>
  <span class="text-sm text-muted">\u2191 toggle with easing off to see the jump</span>
</div>`,
  thumb: `<div class="flex flex-col items-center gap-3">
  <div class="flex items-center gap-2">
    <LpShift axis="width">
      <div class="flex items-center gap-2">
        <LpButton size="sm">Deploy</LpButton>
        <LpButton v-if="tMore" size="sm" variant="outline">Roll back</LpButton>
      </div>
    </LpShift>
    <LpBadge tone="neutral">← this shifts</LpBadge>
  </div>
  <LpCard variant="flat" padded class="w-64"><p class="m-0 text-sm text-ink">app-vps-1 · healthy</p></LpCard>
</div>`,
  thumbLoop: { every: 2000, frames: [{ tMore: true }, { tMore: false }] }
} satisfies EntryDef

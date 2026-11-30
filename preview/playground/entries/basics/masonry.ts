import { reactive } from "vue"
import { LpButton, LpCard, LpMasonry, LpSegmented } from "../../../../src"
import { memo } from "../../support/layout"
import type { EntryDef } from "../shared"

export default {
  name: "Masonry",
  description:
    "Items of different heights packed into columns without the gaps a grid leaves: memo cards, screenshots, mod tiles.\n\n- Placement: each item goes, in order, into the shortest column, so the newest stay at the top and an appended item leaves the rest alone.\n- Columns: the count follows the container (`minColumnWidth`, or `columns` as a number or a `{ minWidth: count }` table).\n- Motion: items glide to their new places when the width, an item's size or the list changes, the height eases along, and the block makes a staggered entrance the first time it is seen.",
  components: { LpMasonry, LpCard, LpButton, LpSegmented },
  state: () =>
    reactive({
      items: Array.from({ length: 8 }, (_, n) => memo(n)),
      next: 8,
      width: "wide",
      widths: [
        { value: "narrow", label: "Narrow" },
        { value: "wide", label: "Wide" },
      ],
      add() {
        this.items.unshift(memo(this.next))
        this.next += 1
      },
      remove() {
        this.items.splice(Math.floor(this.items.length / 2), 1)
      },
      shuffle() {
        this.items.reverse()
      },
    }),
  template: `<div class="flex w-full max-w-3xl flex-col gap-3">
  <div class="flex flex-wrap items-center gap-2">
    <LpButton size="sm" @click="add()">Add to top</LpButton>
    <LpButton size="sm" variant="outline" @click="remove()">Remove one</LpButton>
    <LpButton size="sm" variant="outline" @click="shuffle()">Reverse</LpButton>
    <LpSegmented v-model="width" :options="widths" size="sm" />
  </div>
  <div :class="width === 'wide' ? 'w-full' : 'w-[22rem]'" class="transition-[width] duration-(--duration-slow) ease-(--ease-emphasized)">
    <LpMasonry :items="items" item-key="id" :min-column-width="170" :gap="12">
      <template #default="{ item }">
        <LpCard variant="flat" :class="item.tone" class="text-sm text-ink">{{ item.text }}</LpCard>
      </template>
    </LpMasonry>
  </div>
</div>`,
  thumb: `<div class="w-64">
  <LpMasonry :items="tItems" item-key="id" :columns="3" :gap="6" :entrance="false">
    <template #default="{ item }">
      <div class="rounded-control border border-line" :class="item.tone" :style="{ height: item.h + 'px' }" />
    </template>
  </LpMasonry>
</div>`,
  thumbLoop: {
    every: 1600,
    frames: [
      { tItems: [{ id: 1, h: 46, tone: "bg-brand/25" }, { id: 2, h: 30, tone: "bg-action/25" }, { id: 3, h: 60, tone: "bg-surface-soft" }, { id: 4, h: 38, tone: "bg-success/25" }, { id: 5, h: 52, tone: "bg-warning/25" }, { id: 6, h: 28, tone: "bg-brand/15" }] },
      { tItems: [{ id: 7, h: 34, tone: "bg-action/30" }, { id: 1, h: 46, tone: "bg-brand/25" }, { id: 2, h: 30, tone: "bg-action/25" }, { id: 3, h: 60, tone: "bg-surface-soft" }, { id: 4, h: 38, tone: "bg-success/25" }, { id: 5, h: 52, tone: "bg-warning/25" }, { id: 6, h: 28, tone: "bg-brand/15" }] },
      { tItems: [{ id: 7, h: 34, tone: "bg-action/30" }, { id: 1, h: 46, tone: "bg-brand/25" }, { id: 3, h: 60, tone: "bg-surface-soft" }, { id: 4, h: 38, tone: "bg-success/25" }, { id: 6, h: 28, tone: "bg-brand/15" }] },
    ],
  },
} satisfies EntryDef

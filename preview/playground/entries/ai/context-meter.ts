import { reactive } from "vue"
import { LpButton, LpContextMeter, LpSegmented } from "../../../../src"
import type { EntryDef } from "../shared"

const START = [
  { label: "System", value: 4200, tone: "neutral" },
  { label: "Tools", value: 11800, tone: "brand" },
  { label: "Messages", value: 46300, tone: "success" },
  { label: "Files", value: 18400, tone: "warning" },
]

export default {
  name: "ContextMeter",
  description:
    "How full an AI chat's context window is, and with what: a field of dots, one per 1k tokens (20 × 10), each kind of content in its own band and tone, or the same as one bar.\n\n- The big number pops: only the changed digits rise in out of a slight blur, one beat apart, from below as it grows and from above as it shrinks (LpNumberFlow `motion=\"pop\"`).\n- Point at a chip or a dot: that kind lights and the rest fall back. The legend is one Tab stop; ← → walk it and light each kind.\n- Compact: the dots that change colour ripple along the field, and the bands after it close up.\n- `per` tokens per dot, `cols` × `rows` dots, or `limit` for the window's size. Right-click copies the breakdown. To a screen reader, a meter (\"80,700 of 200,000 tokens (40%)\") and the legend.",
  components: { LpContextMeter, LpButton, LpSegmented },
  state: () => {
    const s = reactive({
      parts: START.map((p) => ({ ...p })),
      variant: "dots" as "dots" | "bar",
      variants: [
        { value: "dots", label: "dots" },
        { value: "bar", label: "bar" },
      ],
      send() {
        s.parts = s.parts.map((p) => (p.label === "Messages" ? { ...p, value: p.value + 6300 + Math.round(Math.random() * 4000) } : p))
      },
      attach() {
        s.parts = s.parts.map((p) => (p.label === "Files" ? { ...p, value: p.value + 12000 } : p))
      },
      compact() {
        s.parts = s.parts.map((p) => (p.label === "Messages" ? { ...p, value: Math.round(p.value * 0.3) } : p.label === "Files" ? { ...p, value: Math.round(p.value * 0.5) } : p))
      },
      reset() {
        s.parts = START.map((p) => ({ ...p }))
      },
    })
    return s
  },
  template: `<div class="flex w-full max-w-sm flex-col gap-4">
  <LpContextMeter :parts="parts" :variant="variant" label="Context" />
  <div class="flex flex-wrap items-center gap-1.5">
    <LpButton size="xs" variant="soft" @click="send()">Send a message</LpButton>
    <LpButton size="xs" variant="soft" @click="attach()">Attach a file</LpButton>
    <LpButton size="xs" variant="outline" @click="compact()">Compact</LpButton>
    <LpButton size="xs" variant="ghost" @click="reset()">Reset</LpButton>
    <LpSegmented v-model="variant" :options="variants" size="sm" />
  </div>
</div>`,
  thumb: `<LpContextMeter :parts="tParts" :cols="16" :rows="6" :per="1000" hide-legend class="w-56" />`,
  thumbLoop: {
    every: 1600,
    frames: [
      { tParts: [{ label: "System", value: 4000, tone: "neutral" }, { label: "Tools", value: 10000, tone: "brand" }, { label: "Messages", value: 30000, tone: "success" }] },
      { tParts: [{ label: "System", value: 4000, tone: "neutral" }, { label: "Tools", value: 10000, tone: "brand" }, { label: "Messages", value: 52000, tone: "success" }] },
      { tParts: [{ label: "System", value: 4000, tone: "neutral" }, { label: "Tools", value: 10000, tone: "brand" }, { label: "Messages", value: 14000, tone: "success" }] },
    ],
  },
} satisfies EntryDef

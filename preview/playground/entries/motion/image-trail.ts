import { reactive } from "vue"
import { LpImageTrail } from "../../../../src"
import type { EntryDef } from "../shared"

/* Gradient plates drawn as SVG, so the demo needs no image files. */
const plate = (a: string, b: string, label: string) =>
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="220" viewBox="0 0 320 220"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="320" height="220" fill="url(#g)"/><text x="20" y="200" font-family="system-ui" font-size="22" font-weight="700" fill="rgba(255,255,255,.9)">${label}</text></svg>`,
  )

const shots = [
  plate("#00bcff", "#6366f1", "spawn"),
  plate("#39e58c", "#0ea5e9", "harbor"),
  plate("#f0b35a", "#ef4444", "forge"),
  plate("#a855f7", "#ec4899", "night"),
  plate("#14b8a6", "#84cc16", "grove"),
]

export default {
  name: "Image trail",
  description:
    "Images left behind the pointer as it crosses an area: a landing page's hero, a gallery cover, a wall of screenshots. Each pops up where the pointer is, then shrinks and fades.\n\n- A new image every `spacing` px of travel, from `images` in turn; each lives `lifetime` ms, at most `max` at once.\n- Decoration only: the images take no pointer events and are hidden from screen readers; the slot's content sits above them.\n- A mouse or a pen leaves the trail, a finger scrolling does not. Under reduced motion there is none.",
  components: { LpImageTrail },
  state: () => reactive({ shots }),
  template: `<LpImageTrail :images="shots" size="9rem" class="grid h-80 w-[36rem] max-w-full place-items-center rounded-card border border-line bg-surface">
  <div class="pointer-events-none flex h-full flex-col items-center justify-center gap-2 text-center">
    <p class="text-3xl font-semibold tracking-tight">Worlds, shipped.</p>
    <p class="text-sm text-muted">Move the pointer across</p>
  </div>
</LpImageTrail>`,
  thumbState: false,
  thumb: `<div class="relative h-36 w-60">
  <div class="absolute left-2 top-12 h-14 w-20 rotate-[-8deg] rounded-card opacity-30" style="background:linear-gradient(135deg,#00bcff,#6366f1)" />
  <div class="absolute left-16 top-6 h-16 w-24 rotate-[4deg] rounded-card opacity-60" style="background:linear-gradient(135deg,#39e58c,#0ea5e9)" />
  <div class="absolute left-32 top-2 h-20 w-28 rotate-[-3deg] rounded-card shadow-panel" style="background:linear-gradient(135deg,#f0b35a,#ef4444)" />
  <p class="absolute bottom-1 left-0 right-0 text-center text-sm font-semibold">Worlds, shipped.</p>
</div>`,
} satisfies EntryDef

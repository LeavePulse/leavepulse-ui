import { reactive } from "vue"
import { LpButton, LpIcon, LpLightbox, type LightboxItem } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Lightbox",
  description:
    "Full-screen image viewer: arrows or swipe to page, wheel zooms toward the cursor over the picture and pages through the set off it, drag pans, double-click toggles fit/2x, pinch on touch, rotate, download, copy. Esc or a backdrop click closes; a filmstrip tracks the set. Keyboard: ←/→, Home/End, +/−, 0, R.",
  components: { LpLightbox, LpButton, LpIcon },
  state: () => {
    // Inline SVGs so the demo needs no network (and works in a Tauri shell).
    const plate = (label: string, from: string, to: string, w = 1200, h = 800) =>
      "data:image/svg+xml;utf8," +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
<stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>
<rect width="${w}" height="${h}" fill="url(#g)"/>
<g fill="none" stroke="rgba(255,255,255,.22)" stroke-width="2">
${Array.from({ length: 12 }, (_, i) => `<circle cx="${w / 2}" cy="${h / 2}" r="${40 + i * 46}"/>`).join("")}
</g>
<text x="50%" y="50%" text-anchor="middle" dominant-baseline="middle"
 font-family="Inter,system-ui,sans-serif" font-size="${Math.round(h / 9)}" font-weight="700"
 fill="rgba(255,255,255,.92)">${label}</text>
<text x="50%" y="${h - 40}" text-anchor="middle" font-family="Inter,system-ui,sans-serif"
 font-size="26" fill="rgba(255,255,255,.6)">${w} × ${h}</text></svg>`,
      )

    return reactive({
      open: false,
      index: 0,
      shots: [
        { src: plate("Spawn", "#0ea5e9", "#1e3a8a"), title: "2026-07-28_09.14.22.png", description: "1200 × 800 · 412 KB" },
        { src: plate("Nether", "#f97316", "#7f1d1d", 1600, 900), title: "2026-07-27_23.01.10.png", description: "1600 × 900 · 780 KB" },
        { src: plate("Base", "#22c55e", "#14532d", 900, 1200), title: "2026-07-26_18.44.03.png", description: "900 × 1200 · 640 KB — portrait" },
        { src: plate("End", "#a855f7", "#312e81"), title: "2026-07-25_07.30.55.png", description: "1200 × 800 · 505 KB" },
      ] as LightboxItem[],
    })
  },
  template: `<div class="flex flex-col gap-3">
  <div class="flex flex-wrap gap-2">
    <button
      v-for="(shot, i) in shots"
      :key="i"
      type="button"
      class="size-24 overflow-hidden rounded-card outline-none ring-1 ring-line transition-[scale,box-shadow] hover:scale-[1.03] hover:ring-brand focus-visible:ring-2 focus-visible:ring-ring"
      @click="index = i; open = true"
    >
      <img :src="shot.src" :alt="shot.title" class="size-full object-cover" />
    </button>
  </div>
  <p class="text-xs text-muted">
    Click a thumbnail · wheel = zoom to cursor · drag = pan (or swipe to page at fit) ·
    double-click = fit/2x · ←/→ Home/End +/− 0 R
  </p>

  <LpLightbox
    v-model:open="open"
    v-model:index="index"
    :items="shots"
    copyable
  />
</div>`,
  thumb: `<div class="relative flex h-36 w-72 flex-col items-center justify-center gap-2 overflow-hidden rounded-card bg-black/90 p-2">
  <div class="absolute right-2 top-2 flex gap-1 text-white/70">
    <LpIcon name="lucide:zoom-in" :size="14" />
    <LpIcon name="lucide:rotate-cw" :size="14" />
    <LpIcon name="lucide:download" :size="14" />
    <LpIcon name="lucide:x" :size="14" />
  </div>
  <div class="flex items-center gap-3">
    <LpIcon name="lucide:chevron-left" :size="18" class="text-white/70" />
    <img :src="shots[tShot].src" alt="" class="h-20 rounded-inner object-cover" />
    <LpIcon name="lucide:chevron-right" :size="18" class="text-white/70" />
  </div>
  <div class="flex gap-1">
    <img v-for="(s, i) in shots" :key="i" :src="s.src" alt="" class="h-5 w-7 rounded-[3px] object-cover transition-opacity duration-300" :class="i === tShot ? 'ring-2 ring-white' : 'opacity-50'" />
  </div>
</div>`,
  thumbLoop: { every: 1800, frames: [{ tShot: 0 }, { tShot: 1 }, { tShot: 2 }] },
} satisfies EntryDef

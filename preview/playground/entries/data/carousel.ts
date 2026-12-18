import { reactive } from "vue"
import { LpBadge, LpButton, LpCarousel } from "../../../../src"
import type { EntryDef } from "../shared"

const RELEASES = [
  { title: "Confirm on the button", note: "Hold or press again, no dialog", tone: "danger", hue: 0 },
  { title: "Slide to confirm", note: "For the actions a click undersells", tone: "warning", hue: 35 },
  { title: "Sortable lists", note: "Drag, keys or the right-click menu", tone: "brand", hue: 200 },
  { title: "Split panes", note: "Fold away with a double click", tone: "brand", hue: 230 },
  { title: "AI set", note: "Status orb, composer, ghost input", tone: "success", hue: 150 },
  { title: "Interface sounds", note: "Five packs, synthesised", tone: "neutral", hue: 280 },
]

export default {
  name: "Carousel",
  description:
    "Slides seen a few at a time: screenshots of a release, plans side by side, onboarding cards.\n\n- The browser's own scrolling moves it, snapping slide by slide: a finger swipes, a trackpad slides, a mouse drags or turns the wheel. Arrows step (`step=\"page\"` for a view's worth), dots jump.\n- `perView` slides at once; a fraction (1.2) lets the next peek in. `gap` between them. `v-model` is the first in view.\n- `autoplay` (ms, or true for 5s) moves on and rewinds; it pauses under the pointer, with focus inside, off screen or in a hidden tab, never starts under reduced motion, and the active dot fills as its time runs. A pause button stops it for good.\n- `limit` is the last slide the person may reach: swipes, arrows, keys and autoplay stop there, and the later dots stay, dimmed and disabled. Raise it once a step is answered; lowered under the slide in view, it glides back.\n- A region named a carousel, each slide a group \"3 of 8\"; arrows and Home/End move it while focus is inside, and the slide reached is announced.",
  components: { LpCarousel, LpBadge, LpButton },
  state: () => reactive({ slide: 0, releases: RELEASES, step: 0, answered: 0, steps: ["Welcome", "Pick a name", "Allow notifications", "All set"] }),
  template: `<div class="flex w-[40rem] max-w-full flex-col gap-8">
  <LpCarousel v-model="slide" :items="releases" :per-view="1.2" autoplay label="What's new">
    <template #default="{ item, active }">
      <div
        class="flex h-44 flex-col justify-end gap-1 rounded-card border border-line bg-origin-border p-5 transition-opacity duration-[var(--duration-medium)]"
        :class="active ? '' : 'opacity-60'"
        :style="{ backgroundImage: 'linear-gradient(135deg, hsl(' + item.hue + ' 70% 45% / 0.35), transparent 70%)' }"
      >
        <LpBadge :tone="item.tone" size="sm" class="self-start">v0.110</LpBadge>
        <p class="text-lg font-semibold text-ink">{{ item.title }}</p>
        <p class="text-sm text-muted">{{ item.note }}</p>
      </div>
    </template>
  </LpCarousel>
  <LpCarousel :items="releases" :per-view="3" :gap="12" step="page" label="Three at a time">
    <template #default="{ item }">
      <div class="grid h-24 place-items-center rounded-card border border-line bg-surface-raised p-3 text-center text-sm">{{ item.title }}</div>
    </template>
  </LpCarousel>
  <LpCarousel v-model="step" :items="steps" :limit="answered + 1" label="Onboarding">
    <template #default="{ item, index }">
      <div class="flex h-40 flex-col items-center justify-center gap-3 rounded-card border border-line bg-surface-raised p-5">
        <p class="text-lg font-semibold text-ink">{{ item }}</p>
        <LpButton v-if="index > 0 && index < steps.length - 1" size="sm" :variant="answered >= index ? 'outline' : 'solid'" @click="answered = Math.max(answered, index)">
          {{ answered >= index ? "Answered" : "Answer this step" }}
        </LpButton>
      </div>
    </template>
  </LpCarousel>
</div>`,
  thumb: `<LpCarousel :items="[1, 2, 3, 4]" :per-view="1.3" :arrows="false" class="w-60">
  <template #default="{ item }"><div class="grid h-24 place-items-center rounded-card border border-line bg-surface-raised text-2xl font-semibold text-muted">{{ item }}</div></template>
</LpCarousel>`,
} satisfies EntryDef

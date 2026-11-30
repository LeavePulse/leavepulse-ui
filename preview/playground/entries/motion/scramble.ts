import { reactive } from "vue"
import { LpButton, LpCard, LpScramble, LpSegmented } from "../../../../src"
import { options, KEYS } from "../../support/text"
import type { EntryDef } from "../shared"

export default {
  name: "Scramble",
  description:
    "A value that decrypts into place: each character churns through random glyphs and settles.\n\n- Order: left to right (`sequential`) or in one burst (`together`).\n- For values that were just produced: a new API key, a hash a job returned, an invite code.\n- Plays on sight, at mount, on hover or only when `value` changes.\n- Each position is sized by the character it will land on, so the width holds still even in a proportional font, and a length change eases.\n- Screen readers get the value once.\n- The clock is `useScramble`, for a component that wants the effect on its own markup.",
  components: { LpScramble, LpButton, LpSegmented, LpCard },
  state: () => reactive({ keys: KEYS, i: 0, order: "sequential", orders: options(["sequential", "together"]) }),
  template: `<div class="flex w-[28rem] flex-col gap-4">
  <LpSegmented v-model="order" :options="orders" size="sm" />
  <LpCard class="flex items-center justify-between gap-3">
    <LpScramble :value="keys[i]" :order="order" class="font-mono text-sm text-ink" />
    <LpButton size="sm" variant="outline" @click="i = (i + 1) % keys.length">Regenerate</LpButton>
  </LpCard>
  <p class="m-0 text-lg font-semibold text-ink">
    <LpScramble value="ACCESS GRANTED" trigger="hover" order="together" class="font-mono" />
    <span class="ml-2 text-xs font-normal text-muted">← hover</span>
  </p>
  <p class="m-0 text-sm text-muted">Proportional text holds its width too: <LpScramble value="Release notes" trigger="hover" class="text-ink" /></p>
</div>`,
  thumb: `<div class="flex w-64 flex-col gap-2">
  <LpCard><LpScramble :value="tKey" class="font-mono text-sm text-ink" /></LpCard>
  <LpScramble :value="tWord" order="together" class="font-mono text-lg font-semibold text-brand" />
</div>`,
  thumbLoop: {
    every: 2200,
    frames: [
      { tKey: KEYS[0], tWord: "ACCESS GRANTED" },
      { tKey: KEYS[1], tWord: "KEY ROTATED" },
      { tKey: KEYS[2], tWord: "ACCESS GRANTED" },
    ],
  },
} satisfies EntryDef

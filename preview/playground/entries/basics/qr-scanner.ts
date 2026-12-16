import { reactive } from "vue"
import { LpBadge, LpInput, LpQrCode, LpQrScanner, LpSwitch } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "QrScanner",
  description:
    "A QR scanner of the kit's own: a live viewfinder from the camera (the rear one first), a calm frame and scan line in the theme's tokens, and on a read the frame flies to the code's corners and `detect` goes out with the text. Reads with the browser's BarcodeDetector where it has one, else the kit's own decoder (`decodeQrImage`, no network) on a frame scaled to 480 px in idle moments.\n\n- States with words that say what to do: asking, denied (how to allow it), no camera, camera busy, unsupported (an insecure page or an old browser); the `manual` slot is the way in without a camera.\n- Torch where the camera has one, a switch where there are two cameras, pause and resume; `paused`, `continuous`, `hold`, `facing`, `reader=\"kit\"`.\n- Reduced motion stills the scan line and lands the lock at once. The camera stops on unmount and while the tab is hidden.\n- Hold the code on the right up to a phone running this page, or open it on a laptop and show it a code on your phone.",
  components: { LpBadge, LpInput, LpQrCode, LpQrScanner, LpSwitch },
  state: () => reactive({ found: [] as string[], typed: "", continuous: false, state: "idle" }),
  template: `<div class="flex flex-wrap items-start gap-6">
  <div class="flex w-80 flex-col gap-3">
    <LpQrScanner :continuous="continuous" @detect="found.unshift($event.text)" @state="state = $event">
      <template #manual><LpInput v-model="typed" placeholder="Or type the code" @keydown.enter="typed && (found.unshift(typed), (typed = ''))" /></template>
    </LpQrScanner>
    <div class="flex items-center justify-between gap-2">
      <LpSwitch v-model="continuous" label="Continuous" />
      <LpBadge size="sm" :tone="state === 'detected' ? 'success' : state === 'scanning' ? 'brand' : 'neutral'" dot>{{ state }}</LpBadge>
    </div>
    <ul class="flex flex-col gap-1 text-sm">
      <li v-for="(f, i) in found.slice(0, 5)" :key="i + f" class="truncate rounded-inner bg-surface-soft px-2 py-1">{{ f }}</li>
    </ul>
  </div>
  <div class="flex flex-col items-center gap-2 text-xs text-muted">
    <LpQrCode value="https://leavepulse.dev/ui" palette="paper" :size="200" />
    A code to scan
  </div>
</div>`,
  thumb: `<div class="relative grid size-40 place-items-center overflow-hidden rounded-card bg-surface-inset">
  <LpQrCode value="https://leavepulse.dev/ui" palette="paper" :size="96" />
  <span class="lp-qr-scan-line pointer-events-none absolute left-6 top-6 h-0.5 w-28 rounded-full bg-[linear-gradient(90deg,transparent,var(--color-brand),transparent)]" style="--lp-scan-span: 112px" />
</div>`,
} satisfies EntryDef

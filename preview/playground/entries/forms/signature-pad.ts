import { reactive } from "vue"
import { LpSignaturePad } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "SignaturePad",
  description:
    "A signature drawn with a finger, a pen or a mouse.\n\n- Curves through the points, thinner where the hand moved fast and heavier where a pen pressed. Kept as points, so it is redrawn sharp on a dense screen, after a resize, and in the theme's ink when the theme changes.\n- `v-model` is a PNG data URL (\"\" when empty); `v-model:strokes` the raw strokes, to store or replay; `toSVG()` a vector copy.\n- Undo (button or Ctrl/⌘+Z on the pad) and Clear.\n- A pad cannot be drawn from a keyboard, so \"Type instead\" takes the name in a field and sets it in a handwriting face; it becomes the signature the same way.",
  components: { LpSignaturePad },
  state: () => reactive({ signature: "" }),
  template: `<div class="flex w-[28rem] max-w-full flex-col gap-3">
  <LpSignaturePad v-model="signature" />
  <div class="flex items-center gap-3 text-xs text-muted">
    <span>{{ signature ? "Signed, " + Math.round(signature.length / 1024) + " KB PNG" : "Not signed yet" }}</span>
    <img v-if="signature" :src="signature" alt="The signature as an image" class="h-10 rounded border border-line bg-surface-soft" />
  </div>
</div>`,
  thumb: `<LpSignaturePad :height="100" :typeable="false" class="w-60" />`,
  thumbState: false,
} satisfies EntryDef

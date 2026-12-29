import { reactive } from "vue"
import { LpInput, LpQrCode, LpSegmented } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "QrCode",
  description:
    "A QR code for any text as crisp SVG, from the kit's own encoder: no canvas, no network, no dependency. Byte mode with UTF-8 (Cyrillic and emoji are fine), versions 1 to 40, levels L, M, Q and H (raised for free while the code stays the same size), the mask chosen by the standard's penalty rules.\n\n- `size` in px and `margin` (the quiet zone, in modules: 4 by default).\n- `palette`: `auto` keeps dark modules on a light ground in every theme (it swaps ink and surface under a dark theme rather than drawing a negative), `theme` keeps ink on surface as they are, `paper` is black on white.\n- `icon` or the `logo` slot puts a mark in a cleared square in the middle and raises the error correction to H.\n- `actions` adds Copy (the text) and Download (an SVG, black on white).\n- `encodeQr()` gives the module matrix, `qrSvg()` a standalone SVG string for a favicon or a print sheet.",
  components: { LpInput, LpQrCode, LpSegmented },
  state: () => reactive({ text: "https://leavepulse.dev/invite/harbour", palette: "auto", ecc: "M" }),
  template: `<div class="flex w-[34rem] flex-col gap-5">
  <LpInput v-model="text" placeholder="Any text: a link, a code, a Wi-Fi login" />
  <div class="flex flex-wrap items-center gap-2">
    <LpSegmented v-model="palette" size="sm" aria-label="Palette" :options="[{ value: 'auto', label: 'auto' }, { value: 'theme', label: 'theme' }, { value: 'paper', label: 'paper' }]" />
    <LpSegmented v-model="ecc" size="sm" aria-label="Error correction" :options="['L', 'M', 'Q', 'H'].map((v) => ({ value: v, label: v }))" />
  </div>
  <div class="flex flex-wrap items-start gap-6">
    <LpQrCode :value="text" :palette="palette" :ecc="ecc" actions />
    <LpQrCode :value="text" :palette="palette" icon="lucide:zap" :size="160" />
    <LpQrCode :value="text" :palette="palette" :size="120" :margin="2" />
  </div>
</div>`,
  thumb: `<div class="flex items-center gap-4">
  <LpQrCode :value="tText" :size="120" />
  <LpQrCode :value="tText" :size="96" icon="lucide:zap" />
</div>`,
  thumbLoop: { every: 1800, frames: [{ tText: "https://leavepulse.dev" }, { tText: "LeavePulse kit" }, { tText: "Привет, мир" }] },
} satisfies EntryDef

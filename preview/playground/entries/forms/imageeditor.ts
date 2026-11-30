import { reactive } from "vue"
import { LpButton, LpIcon, LpImageEditor, LpSelect } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "ImageEditor",
  description:
    "Straighten and crop a picture on the way to an upload: quarter turns, wheel/pinch zoom, drag to pan.\n\n- Export: `export()` returns the visible region as a Blob, or null when nothing was changed, so an untouched picture uploads byte for byte rather than a generation worse.\n- Addresses: `file` also takes an address (a link from LpDropzone's `link` event), loaded with CORS.\n- Errors: a file that does not open draws a failed state and emits `error` (cause \"decode\", or \"load\" for an address).\n- CORS: a picture whose server refuses CORS is still shown and edited, and export emits `error` with cause \"cors\" instead of throwing.",
  components: { LpImageEditor, LpButton, LpSelect, LpIcon },
  state: () => {
    // A deliberately sideways photograph, the case this exists for.
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1600" viewBox="0 0 900 1600">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
<stop offset="0" stop-color="#1f2937"/><stop offset="1" stop-color="#0b1220"/></linearGradient></defs>
<rect width="900" height="1600" fill="url(#g)"/>
<rect x="120" y="560" width="660" height="440" rx="18" fill="#e5e7eb"/>
<text x="450" y="760" text-anchor="middle" font-family="Inter,system-ui,sans-serif"
 font-size="64" font-weight="700" fill="#111827">MLF-A001</text>
<text x="450" y="840" text-anchor="middle" font-family="Inter,system-ui,sans-serif"
 font-size="44" fill="#374151">24V ⎓ 0.38A</text>
<text x="450" y="1520" text-anchor="middle" font-family="Inter,system-ui,sans-serif"
 font-size="34" fill="rgba(255,255,255,.5)">900 × 1600 — portrait</text>
</svg>`
    const file = new File([svg], "plate.svg", { type: "image/svg+xml" })
    const sources: Record<string, File | string> = {
      plate: file,
      broken: new File(["not a picture"], "broken.png", { type: "image/png" }),
      link: "https://picsum.photos/id/1018/800/600.jpg",
      closed: "https://www.google.com/images/branding/googlelogo/2x/googlelogo_color_272x92dp.png",
    }
    const state = reactive({
      file: file as File | string,
      which: "plate",
      error: "",
      sources,
      aspect: "free",
      type: "image/jpeg",
      result: "",
      editor: null as { export: () => Promise<Blob | null> } | null,
      async save() {
        const blob = await state.editor?.export()
        state.result = blob
          ? `${blob.type}, ${(blob.size / 1024).toFixed(1)} KB written`
          : state.error
            ? ""
            : "unchanged — the original is uploaded as it arrived"
      },
    })
    return state
  },
  template: `<div class="flex flex-col gap-3" style="max-width: 22rem">
  <LpSelect
    v-model="aspect"
    :options="[
      { value: 'free', label: 'free' },
      { value: 'square', label: 'square' },
      { value: '4:3', label: '4:3' },
      { value: '3:4', label: '3:4' },
      { value: '16:9', label: '16:9' },
    ]"
  />
  <LpSelect
    v-model="type"
    :options="[
      { value: 'image/jpeg', label: 'JPEG' },
      { value: 'image/png', label: 'PNG' },
      { value: 'image/webp', label: 'WebP' },
      { value: 'source', label: 'source (SVG → PNG)' },
    ]"
  />
  <LpSelect
    v-model="which"
    :options="[
      { value: 'plate', label: 'file: sideways plate' },
      { value: 'broken', label: 'file: not a picture' },
      { value: 'link', label: 'address (CORS)' },
      { value: 'closed', label: 'address (no CORS: export reports it)' },
    ]"
    @update:model-value="(v) => { file = sources[v]; error = ''; result = '' }"
  />
  <LpImageEditor
    :ref="(el) => (editor = el)"
    :file="file"
    :aspect="aspect"
    :type="type"
    @error="(e) => (error = e.cause + ': ' + e.message)"
  />
  <p v-if="error" class="text-xs text-danger">{{ error }}</p>
  <LpButton size="sm" @click="save">Export</LpButton>
  <p v-if="result" class="text-xs text-muted">{{ result }}</p>
</div>`,
  thumb: `<div class="flex w-64 flex-col gap-2">
  <div class="relative h-28 overflow-hidden rounded-card border border-line bg-surface-soft">
    <div class="absolute inset-3 rounded-control" style="background: linear-gradient(135deg, #1f2937, #0b1220)" />
    <div class="absolute inset-x-10 inset-y-6 grid place-items-center rounded-inner bg-[#e5e7eb] text-xs font-bold text-[#111827]">MLF-A001</div>
    <div class="absolute inset-5 border-2 border-white/90" />
    <div class="absolute inset-5 grid grid-cols-3 grid-rows-3">
      <span v-for="n in 9" :key="n" class="border border-white/25" />
    </div>
  </div>
  <div class="flex items-center justify-center gap-1">
    <LpButton size="sm" variant="ghost" square aria-label="Rotate left"><LpIcon name="lucide:rotate-ccw" :size="15" /></LpButton>
    <LpButton size="sm" variant="ghost" square aria-label="Rotate right"><LpIcon name="lucide:rotate-cw" :size="15" /></LpButton>
    <LpButton size="sm" variant="ghost" square aria-label="Zoom in"><LpIcon name="lucide:zoom-in" :size="15" /></LpButton>
    <LpButton size="sm">Export</LpButton>
  </div>
</div>`,
} satisfies EntryDef

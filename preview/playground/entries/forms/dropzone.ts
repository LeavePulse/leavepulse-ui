import { reactive } from "vue"
import { LpDropzone, LpSelect } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Dropzone",
  description:
    "Drop files, click to browse, or paste from the clipboard: three routes to the same intent, because a zone that takes only one of them is the one people call broken.\n\n- `accept` filters a drop the same way it filters a browse, so the two cannot disagree.\n- Links: `links` adds an address by the same routes. Drag a picture in from another tab (a browser gives its address, not a file), paste a copied link, or press \"or a link\" and type it where the zone was (a zone narrower than 280px opens the field in a popover under itself instead); Enter adds, Escape goes back.\n- Only http(s) is taken, and it arrives as the `link` event; whether it serves a picture is the app's call.\n- A refused file (over `max-bytes`, or not of an `accept`ed kind) is not dropped in silence: it lands in the zone as a chip with its reason, shakes, and falls out; the reason is read out and the refusal heard. `:refusals=\"false\"` leaves that to the app; `rejected` fires either way. Try a file over 8 MB, or a non-image.",
  components: { LpDropzone, LpSelect },
  state: () => reactive({ taken: [] as string[], refused: [] as string[], link: "", tone: "sunken" }),
  template: `<div class="flex w-full max-w-md flex-col gap-3">
  <LpSelect
    v-model="tone"
    :options="[
      { value: 'sunken', label: 'sunken — darker than the card' },
      { value: 'flush', label: 'flush — same as the card' },
      { value: 'soft', label: 'soft — lighter than the card' },
    ]"
  />
  <LpDropzone
    accept="image/*"
    multiple
    paste-target
    :tone="tone"
    :max-bytes="8 * 1024 * 1024"
    links
    title="Drop photographs here"
    hint="or click to browse · Ctrl+V pastes a screenshot · 8 MB each"
    @files="(f) => ((taken = f.map((x) => x.name + ' — ' + (x.size / 1024).toFixed(0) + ' KB')), (link = ''))"
    @rejected="(r) => (refused = r.map((x) => x.file.name + ' (' + x.cause + ')'))"
    @link="(url) => ((link = url), (taken = []))"
  />
  <p v-if="taken.length" class="text-xs text-muted">Taken: {{ taken.join(', ') }}</p>
  <div class="flex items-start gap-3">
    <LpDropzone ref="narrow" accept="image/*" links class="aspect-video !w-36 shrink-0 !p-0" title="" @link="(url) => (link = url)" @files="(f) => (taken = f.map((x) => x.name))" />
    <p class="text-xs text-muted">A zone too narrow for the field (a cover thumbnail) opens it in a popover under itself: <button type="button" class="text-brand hover:underline" @click="$refs.narrow.link()">open it</button>.</p>
  </div>
  <div v-if="link" class="flex items-center gap-2 text-xs text-muted">
    <img :src="link" alt="" class="size-10 shrink-0 rounded-control bg-surface-soft object-cover" />
    <span class="min-w-0 truncate">Link: {{ link }}</span>
  </div>
  <p v-if="refused.length" class="text-xs text-danger">Refused: {{ refused.join(', ') }}</p>
</div>`,
  thumb: `<div class="w-72">
  <LpDropzone accept="image/*" title="Drop photographs here" hint="or click to browse" links :drag-over="tOver" :linking="tLink" />
</div>`,
  thumbLoop: {
    every: 1800,
    frames: [
      { tOver: false, tLink: false },
      { tOver: true, tLink: false },
      { tOver: false, tLink: false },
      { tOver: false, tLink: true },
    ],
  },
} satisfies EntryDef

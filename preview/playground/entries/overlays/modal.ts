import { reactive } from "vue"
import { LpButton, LpIcon, LpModal } from "../../../../src"
import { CustomSheet, LayerKeys } from "../../demos"
import type { EntryDef } from "../shared"

export default {
  name: "Modal",
  description: "Dialog with an overlay, a title and a footer; long content scrolls inside.\n\n- Size: `size`=sm…xl|2xl|3xl|full, or `width`=\"…\".\n- A body that arrives late resizes the panel smoothly instead of snapping (the second example).\n- Guard: `guard` asks before closing when something would be lost (`:guard=\"form.dirty\"`, or a function for the app's own question), and also warns on leaving the page. The footer and body slots get a `close` that goes through the guard, for the app's own Cancel button (Drawer has the same).\n- `:dismissible=\"false\"` keeps Escape and the scrim from closing a step the user must finish on purpose.\n- Glass: `glass` trades the solid panel for frosted glass over a lighter scrim (also on Drawer, CommandPalette and the dialogs built on Modal; the third example). Unset, it follows `provideGlass()` from an ancestor, so an app that wants every overlay frosted says it once at its root; an explicit `:glass=\"false\"` still wins.\n- Without a title, `aria-label` names the dialog (Drawer and Popover take it too).\n- Stack: a custom overlay joins the same stack with `useModalLayer()`, and page-level hotkeys stay quiet while a modal covers them unless they set `overLayers` (the bottom of the example).",
  components: { LpModal, LpButton, CustomSheet, LayerKeys, LpIcon },
  state: () => {
    const s = reactive({
      open: false,
      nested: false,
      frosted: false,
      frostedNested: false,
      bare: false,
      sheet: false,
      fromSheet: false,
      lazy: false,
      guarded: false,
      draft: "",
      loading: true,
      openLazy() {
        s.loading = true
        s.lazy = true
        setTimeout(() => {
          s.loading = false
        }, 900)
      },
    })
    return s
  },
  template: `<div class="flex flex-wrap gap-2">
  <LpButton variant="solid" @click="open = true">Open modal</LpButton>
  <LpButton variant="outline" @click="openLazy()">Open with late content</LpButton>
  <LpButton variant="outline" @click="frosted = true">Open glass</LpButton>
  <LpButton variant="outline" @click="draft = ''; guarded = true">Open with a guard</LpButton>

  <LpModal v-model:open="guarded" title="Edit note" :guard="draft.trim() !== ''">
    <textarea v-model="draft" rows="3" class="w-full rounded-control border border-line bg-surface px-3 py-2 text-sm text-ink outline-none" placeholder="Type something, then press Escape" />
    <template #footer="{ close }">
      <LpButton variant="ghost" @click="close">Cancel</LpButton>
      <LpButton variant="solid" @click="draft = ''; guarded = false">Save</LpButton>
    </template>
  </LpModal>

  <LpModal v-model:open="open" size="lg" title="Confirm action" description="A token-driven modal on reka Dialog.">
    <p>Body content. Escape or overlay-click closes it.</p>
    <template #footer>
      <LpButton variant="outline" @click="nested = true">Open nested</LpButton>
      <LpButton variant="ghost" @click="open = false">Cancel</LpButton>
      <LpButton variant="solid" @click="open = false">Confirm</LpButton>
    </template>
  </LpModal>

  <LpModal v-model:open="nested" size="sm" title="Nested modal">
    <p>Only this layer dims the first modal; the page keeps its original blur.</p>
  </LpModal>

  <LpModal v-model:open="frosted" size="lg" title="Glass" description="The page shows through, blurred." glass>
    <p>Same modal, frosted. A look rather than a behaviour, so it stays opt-in.</p>
    <template #footer>
      <LpButton variant="outline" @click="frostedNested = true">Open nested</LpButton>
      <LpButton variant="solid" @click="frosted = false">Close</LpButton>
    </template>
  </LpModal>

  <LpModal v-model:open="frostedNested" size="sm" title="Nested glass" glass>
    <p>Frosted too, a little denser: the text of the dialog below blurs instead of reading through.</p>
  </LpModal>

  <!-- Opens around a placeholder, then grows into the loaded body. -->
  <LpModal v-model:open="lazy" size="lg" title="Server details">
    <p v-if="loading" class="text-muted">Loading…</p>
    <div v-else class="flex flex-col gap-3">
      <p>The panel eased to this height instead of jumping to it.</p>
      <p class="text-muted">Region eu-central · 8 vCPU · 32 GB RAM · 2 TB NVMe</p>
      <p class="text-muted">Uptime 71 days. Last backup 4 hours ago, verified.</p>
      <p class="text-muted">Reopen it to watch the transition again.</p>
    </div>
    <template #footer>
      <LpButton variant="ghost" @click="lazy = false">Close</LpButton>
    </template>
  </LpModal>

  <LpButton variant="outline" @click="bare = true">No title (aria-label)</LpButton>
  <LpModal v-model:open="bare" size="sm" aria-label="Image preview">
    <p class="text-muted">No visible title: aria-label names the dialog instead.</p>
  </LpModal>

  <!-- Not a kit component: it joins the shared stack through useModalLayer. -->
  <LpButton variant="outline" @click="sheet = true">Custom overlay</LpButton>
  <CustomSheet v-model:open="sheet">
    <p class="font-semibold text-ink">A sheet of your own</p>
    <p class="text-sm text-muted">It claims a layer with useModalLayer. The kit modal opened from here lands above it, scrim included, and Escape closes the top one first.</p>
    <div class="flex gap-2">
      <LpButton variant="solid" @click="fromSheet = true">Open a kit modal</LpButton>
      <LpButton variant="ghost" @click="sheet = false">Close</LpButton>
    </div>
  </CustomSheet>
  <LpModal v-model:open="fromSheet" size="sm" title="Above the custom sheet">
    <p class="text-muted">Opened from a non-kit overlay, stacked on top of it.</p>
  </LpModal>

  <div class="mt-4 w-full border-t border-line pt-4">
    <LayerKeys />
  </div>
</div>`,
  thumb: `<div class="w-72 rounded-card border border-line bg-surface-raised shadow-panel transition duration-300 ease-out" :class="tOpen ? '' : 'translate-y-2 scale-95 opacity-0'">
  <div class="flex items-start justify-between gap-4 p-4 pb-2">
    <div class="flex flex-col gap-0.5"><span class="text-base font-semibold text-ink">Confirm action</span><span class="text-xs text-muted">A token-driven modal.</span></div>
    <LpIcon name="lucide:x" :size="16" class="text-muted" />
  </div>
  <p class="m-0 px-4 text-sm text-ink/90">Escape or a click outside closes it.</p>
  <div class="flex justify-end gap-2 p-4 pt-3">
    <LpButton size="sm" variant="ghost">Cancel</LpButton>
    <LpButton size="sm" variant="solid">Confirm</LpButton>
  </div>
</div>`,
  thumbLoop: { every: 1500, frames: [{ tOpen: true }, { tOpen: true }, { tOpen: false }] },
} satisfies EntryDef

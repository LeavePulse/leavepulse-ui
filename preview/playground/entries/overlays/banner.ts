import { reactive } from "vue"
import { LpBanner, LpButton } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Banner",
  description:
    "A strip across the top of the app for what everyone on it should know: maintenance tonight, a new version ready, a failed payment. LpAlert is a message inside a page; a toast leaves by itself.\n\n- Its place is LpAppShell's `#banner` slot: across the content region under the header, outside the page's scroll (sticky under the header when the window scrolls). Inside a page column use LpAlert.\n- `title`, a description (prop or slot), `#actions`, and `tone` (brand, success, warning, danger, neutral) with its icon.\n- `dismissible` with an `id` remembers the dismissal, so the same banner stays gone across reloads; a new id shows again. `v-model:open` drives it from the app.\n- A status region, so one that appears while the page is open is read out.",
  components: { LpBanner, LpButton },
  state: () => {
    const s = reactive({ key: 0, reset: () => { try { Object.keys(localStorage).filter((k) => k.includes("lp-banner:demo")).forEach((k) => localStorage.removeItem(k)) } catch { /* storage off */ } s.key++ } })
    return s
  },
  template: `<div :key="key" class="flex w-[40rem] max-w-full flex-col gap-3">
  <LpBanner id="demo-maint" tone="warning" title="Maintenance tonight" description="02:00–03:00 UTC, servers stay up." dismissible>
    <template #actions><LpButton size="xs" variant="soft">Details</LpButton></template>
  </LpBanner>
  <LpBanner id="demo-update" title="A new launcher version is ready" dismissible>
    <template #actions><LpButton size="xs">Restart to update</LpButton></template>
  </LpBanner>
  <LpBanner tone="danger" title="Payment failed" description="Update the card to keep the server running after Friday." />
  <LpButton size="sm" variant="ghost" class="self-start" @click="reset">Show dismissed again</LpButton>
</div>`,
  thumbState: false,
  thumb: `<div class="flex w-64 flex-col gap-2 text-[11px]">
  <div class="flex items-center gap-2 border-b border-accent/30 bg-accent/10 px-3 py-1.5"><span class="text-accent">▲</span><span class="flex-1 font-medium">Maintenance tonight</span><span class="text-muted">✕</span></div>
  <div class="flex items-center gap-2 border-b border-brand/30 bg-brand/10 px-3 py-1.5"><span class="text-brand">●</span><span class="flex-1 font-medium">Update ready</span><span class="rounded bg-brand px-1.5 text-ink-inverse">Restart</span></div>
</div>`,
} satisfies EntryDef

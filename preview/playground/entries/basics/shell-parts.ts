import { reactive } from "vue"
import { LpSegmented, LpShell, LpShellAside, LpShellBottom, LpShellHeader, LpShellMain, LpShellSidebar, LpSwitch } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Shell parts",
  description:
    "An application frame of the app's own, from parts on the same grid LpAppShell stands on: LpShell with LpShellHeader, LpShellSidebar, LpShellMain, LpShellAside and LpShellBottom.\n\n- `layout` (sidebar, header-first, topbar), `side` and `inset` arrange the areas; the parts' order in the markup does not matter, and a part left out takes no room.\n- `scroll=\"document\"` (default): the window scrolls the page and the header, sidebar, aside and bottom bar stay in view; `\"region\"`: the frame is the viewport and LpShellMain scrolls (as here, in a box).\n- `--lp-shell-header` is the header's height, for the page's own sticky parts.\n- Every part merges its class with its own, so `class=\"h-12\"` on the header or `w-96` on the aside just works.\n\nLpAppShell is the ready-made frame on the same map (kit navigation, title, actions, phone drawer and bottom bar); these parts are for a frame it does not cover.",
  components: { LpShell, LpShellHeader, LpShellSidebar, LpShellMain, LpShellAside, LpShellBottom, LpSegmented, LpSwitch },
  state: () =>
    reactive({
      layout: "header-first",
      side: "left",
      inset: true,
      layouts: [
        { value: "sidebar", label: "Sidebar" },
        { value: "header-first", label: "Header first" },
        { value: "topbar", label: "Top bar" },
      ],
      sides: [
        { value: "left", label: "Left" },
        { value: "right", label: "Right" },
      ],
    }),
  template: `<div class="flex w-[44rem] max-w-full flex-col gap-3">
  <div class="flex flex-wrap items-center gap-3">
    <LpSegmented v-model="layout" :options="layouts" size="sm" aria-label="Layout" />
    <LpSegmented v-model="side" :options="sides" size="sm" aria-label="Side" />
    <LpSwitch v-model="inset" label="Inset" />
  </div>
  <div class="h-96 overflow-hidden rounded-card border border-line">
    <LpShell :layout="layout" :side="side" :inset="inset" scroll="region" class="h-full">
      <LpShellHeader class="h-12">
        <span class="font-semibold">Brand</span>
        <span class="ms-auto text-xs text-muted">search · account</span>
      </LpShellHeader>
      <LpShellSidebar v-if="layout !== 'topbar'">
        <nav class="flex w-44 flex-col gap-1 p-3 text-sm">
          <a v-for="n in ['Overview', 'Servers', 'Deploys', 'Billing']" :key="n" class="rounded-control px-2 py-1.5 text-muted hover:bg-ink/[0.05] hover:text-ink">{{ n }}</a>
        </nav>
      </LpShellSidebar>
      <LpShellMain>
        <div class="flex flex-col gap-3 p-5">
          <p v-for="n in 12" :key="n" class="rounded-card border border-line p-3 text-sm text-muted">Row {{ n }}</p>
        </div>
      </LpShellMain>
      <LpShellAside class="w-48 p-3 text-sm text-muted">Details</LpShellAside>
      <LpShellBottom class="px-4 py-1.5 text-xs text-muted">Connected · eu-central</LpShellBottom>
    </LpShell>
  </div>
</div>`,
  thumb: `<div class="grid h-28 w-56 grid-cols-[3rem_1fr] grid-rows-[1.25rem_1fr] gap-1 rounded-card border border-line p-1">
  <div class="col-span-2 rounded bg-surface-raised" />
  <div class="rounded bg-surface-raised" />
  <div class="rounded border border-line bg-surface-soft" />
</div>`,
  thumbState: false,
} satisfies EntryDef

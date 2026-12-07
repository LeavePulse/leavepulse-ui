import { reactive } from "vue"
import { LpButton, LpIcon, LpContextMenu, LpHints, LpHintExample, contextMenuTip, createHintSystem, HINT_SIGNALS, localHintStorage, paletteTip, hints } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  thumbState: false,
  name: "Hints",
  description:
    "The whole onboarding in one component: hand <LpHints> a system made by createHintSystem (features tied to `v-hint` elements, the current page, a storage) and it offers a first-visit tour, shows quiet \"new\" dots, announces what changed and nudges toward unused features, spending one attention budget: at most one interruption per session, never over a dialog, while typing or right after navigation. State only climbs (seen, explained, used), so what someone uses is never explained again. A page met for the first time is baselined, so existing users do not get every control lit at rollout. Errors inside switch the layer off instead of breaking the page. Storage defaults to localStorage; pass your own to keep it per person on a server. Tips cover habits rather than features: contextMenuTip() speaks up for someone who keeps opening \"…\" menus marked `rightClickToo` but never right-clicks, paletteTip() for someone who walks the menu and never opens the palette; kit components report that usage themselves (HINT_SIGNALS). The command palette also lights up its Tab key for a user who never opened an item's actions. A feature that is absent right now (nothing flagged, nobody left) gets a sample the way LpSkeleton gets a layout: wrap the app's own markup with made-up data in <LpHintExample hint=\"id\">; it shows only while a tour step or \"what changed\" reaches that id with the real thing absent, eases in, is inert and tagged \"Example\", and leaves with the step. Nothing to add to the registry. One sample can cover several steps of one block (a list and its detail): pass the ids as an array; the real component inside keeps its v-hint marks, and inside a sample they mark its parts. A news item opened from a feed elsewhere (a notification bell) goes through showNews(id): it is marked read and shown once the app is on its page and the feature, or its sample, is there, as a step titled \"What's new\" (`labels.newsStep`) carrying the news text on that feature. It returns a promise of what came of it: \"tour\", or \"text\" for an item without a feature and \"timeout\" for one whose feature never appeared, which the app shows in place (newsItem(id).text as a notification's body, which the feed opens with Show more). The \"what changed\" offer's Show me tells each item's text the same way. Data components need no wrapper at all: an LpChart or LpSparkline inside a `v-hint` element with nothing to draw shows made-up data on its own while a step is on that hint, tagged \"Example\"; `:sample=\"false\"` turns that off.",
  components: { LpHints, LpButton, LpContextMenu, LpHintExample, LpIcon },
  state: () => {
    const storage = localHintStorage("lp-preview-hints")
    const features = {
      "demo.inbox": { page: "demo", order: 1, title: "Inbox", text: "Everything waiting for you." },
      "demo.compose": { page: "demo", order: 2, title: "Compose", text: "Start a new message.", try: true },
      "demo.archive": { page: "demo", order: 3, title: "Archive", text: "Done items live here.", rev: 1 },
      "demo.flagged": {
        page: "demo", order: 4, conditional: true, title: "Flagged", text: "A message someone marked for you shows up here.",
      },
    }
    return reactive({
      system: createHintSystem({
        features,
        pages: { demo: { title: "this demo" } },
        news: [{ id: "archive-v2", date: "2026-10-25", page: "demo", feature: "demo.archive", text: "Archive now keeps a year." }],
        storage,
        page: () => "demo",
        sessionKey: "lp-preview-hints:session",
        timing: { settle: 600, offerAgain: 0 },
        tips: [contextMenuTip(), paletteTip()],
      }),
      reset() {
        localStorage.removeItem("lp-preview-hints")
        sessionStorage.removeItem("lp-preview-hints:session")
        location.reload()
      },
      habit(signal: string, times: number) {
        for (let i = 0; i < times; i++) hints.use(signal)
        sessionStorage.removeItem("lp-preview-hints:session")
      },
      signals: HINT_SIGNALS,
    })
  },
  template: `<div class="flex flex-col items-start gap-3">
  <div class="flex flex-wrap gap-2">
    <LpButton v-hint="'demo.inbox'" variant="outline" size="sm">Inbox</LpButton>
    <LpButton v-hint="'demo.compose'" variant="outline" size="sm">Compose</LpButton>
    <LpButton v-hint="'demo.archive'" variant="outline" size="sm">Archive</LpButton>
  </div>
  <LpHintExample hint="demo.flagged">
    <div class="w-72 rounded-control border border-line px-3 py-2 text-sm">Flagged: "Can you check the invoice?"</div>
  </LpHintExample>
  <LpContextMenu :items="[{ label: 'Reply', icon: 'lucide:reply' }, { label: 'Archive', icon: 'lucide:archive' }]">
    <div class="w-72 rounded-control border border-line px-3 py-2 text-sm">A message row: it has a right-click menu</div>
  </LpContextMenu>
  <div class="flex gap-2">
    <LpButton size="sm" @click="system.startTour('demo')">Take the tour</LpButton>
    <LpButton size="sm" variant="ghost" @click="reset">Reset as a new user</LpButton>
  </div>
  <p class="text-xs text-muted">Habit tips appear on their own after the usage below; these buttons fake it so you can see one now (dismiss the tour offer first, one interruption per session).</p>
  <div class="flex flex-wrap gap-2">
    <LpButton size="sm" variant="outline" @click="habit(signals.menuButton, 5)">Pretend I keep using "…" and never right-click</LpButton>
    <LpButton size="sm" variant="outline" @click="habit(signals.navigate, 15)">Pretend I walk the menu and never open the palette</LpButton>
  </div>
  <LpHints :system="system" />
</div>`,
  thumb: `<div class="flex flex-col items-center gap-3">
  <div class="flex gap-2">
    <LpButton variant="outline" size="sm">Inbox</LpButton>
    <span class="relative inline-flex">
      <LpButton variant="outline" size="sm">Archive</LpButton>
      <span class="absolute -right-1 -top-1 size-2 rounded-full bg-brand ring-2 ring-surface" />
    </span>
  </div>
  <div class="flex w-64 items-center gap-3 rounded-card border border-line bg-surface-overlay p-3 text-sm text-ink shadow-panel">
    <LpIcon name="lucide:sparkles" :size="16" class="shrink-0 text-brand" />
    <span class="min-w-0 flex-1 text-xs">New here? A quick tour of this page.</span>
    <LpButton size="xs">Start</LpButton>
  </div>
</div>`,
} satisfies EntryDef

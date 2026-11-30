import { reactive } from "vue"
import { LpButton, LpCommandPalette, pushRecent, type RecentEntry, type RecentItem, LpKeys, LpPaletteFacts, LpPaletteHeader, LpPalettePreview, LpPaletteStats, LpIcon } from "../../../../src"
import avatarSample from "../../../assets/avatar-sample.png"
import type { EntryDef } from "../shared"

export default {
  name: "CommandPalette",
  description:
    "⌘K command palette (reka Dialog and Listbox): grouped, searchable commands with icons, shortcut hints and keyboard navigation.\n\n- Commands: an `icon`, or an `image` (a picture in the icon's slot that falls back to initials or the icon when it fails); matches label and keywords; binds a global ⌘K/Ctrl-K toggle by default.\n- Modes: a command with `children` opens a nested list, static or fetched from the query typed inside it (Backspace or the chip leaves it), or typed straight into with its `prefix` (try \"> web\").\n- Search: `search` adds results from an API alongside the static ones. It is sent the positive words only; the parsed `-word` and `in:group` operators come as a third argument, and the palette still drops fetched rows they rule out (try \"deploy -secrets\").\n- Batches: a fetcher may yield batches (an async generator) so quick sources show before slow ones; here people land first, docs a moment later, and a bar runs along the box until the last batch. End the query with \"!\" for a source that fails after the first: what came stays, with a retry line.\n- Hits: a hit can carry an `excerpt` (the matched passage, wrapped over `excerptLines` lines) plus `highlight` (word forms the server matched, marked alongside the typed query).\n- Preview: `previewPane` shows the highlighted hit's `preview` in full beside the list, and folds away for rows that `hasPreview` (or the row's own `noPreview`) turns down.\n- Rows: `href` makes a row a real link; Tab lists a row's `actions`; `groupLimit` folds long groups.\n- Fallback: a `fallback` row (\"Search the catalogue for ...\") shows only while something is typed, labelled with the typed words; with `carryQuery` its mode opens already searching them.\n- Matching: words match in any order, with a typo or the other keyboard layout.\n- Recent: `recent` floats what this person actually runs to the top, including picks made inside a mode or among search results (`remember` hands over what to store, `resolveRecent` rebuilds a fetched result from its `recentData`).",
  components: { LpCommandPalette, LpButton, LpPalettePreview, LpPaletteHeader, LpPaletteFacts, LpPaletteStats, LpKeys, LpIcon },
  state: () => {
    const s: any = reactive({
      open: false,
      recent: ["metrics"],
      commands: [
        { id: "new", label: "New server", description: "Provision a fresh node", icon: "lucide:plus", shortcut: "⌘N", group: "Actions", keywords: ["create", "add"] },
        { id: "deploy", label: "Deploy current branch", description: "Roll out to production", icon: "lucide:rocket", group: "Actions", keywords: ["ship", "release"] },
        {
          id: "restart",
          label: "Restart service…",
          description: "Pick one of the running services",
          icon: "lucide:refresh-cw",
          group: "Actions",
          childPlaceholder: "Which service?",
          // Typing ">" at the start of the box opens this list directly,
          // and "> wor" lands in it already filtered to worker.
          prefix: ">",
          children: [
            { id: "restart:api", label: "api", icon: "lucide:server" },
            { id: "restart:worker", label: "worker", icon: "lucide:server" },
            { id: "restart:web", label: "web", icon: "lucide:server" },
          ],
        },
        // Listed only while something is typed, for any words, at the end
        // of the list: Enter opens the catalogue already searching them.
        {
          id: "catalogue",
          label: 'Search the package catalogue for "{query}"',
          modeLabel: "Packages",
          icon: "lucide:package-search",
          group: "Elsewhere",
          fallback: true,
          carryQuery: true,
          childPlaceholder: "Search packages…",
          children: async (q: string, signal: AbortSignal) => {
            await new Promise((r) => setTimeout(r, 300))
            if (signal.aborted) return []
            const all = ["vue-router", "vitest", "vite-plugin-pwa", "pinia", "date-fns", "zod", "valibot", "unocss", "nuxt", "tanstack-query"]
            const text = q.toLowerCase()
            return all.filter((name) => name.includes(text)).map((name) => s.pkg(name))
          },
        },
        { id: "logs", label: "View logs", description: "Tail the live log stream", icon: "lucide:scroll-text", shortcut: "⌘L", group: "Navigate" },
        { id: "metrics", label: "Open metrics", icon: "lucide:activity", group: "Navigate" },
        { id: "theme", label: "Toggle theme", icon: "lucide:palette", group: "Preferences", keywords: ["dark", "light", "appearance"], keepOpen: true },
      ],
      // Stands in for an API: everything remote behaves like this from the
      // palette's side — a query in, commands out, late answers discarded.
      // It ignores its abort signal, as a Tauri invoke must: the palette
      // drops an answer that lands after the query moved on regardless.
      people: async (q: string) => {
        await new Promise((r) => setTimeout(r, 250))
        return ["Ada Lovelace", "Grace Hopper", "Alan Turing", "Katherine Johnson", "Edsger Dijkstra", "Barbara Liskov", "Donald Knuth"]
          .filter((n) => n.toLowerCase().includes(q.toLowerCase()))
          .map((n) => s.person(n))
      },
      // One builder for a fetched person, used by the search and again by
      // resolveRecent, which gets back the `recentData` stored with a pick.
      person: (n: string) => ({
        id: `user:${n}`,
        recentData: { name: n },
        label: n,
        description: "Open profile",
        icon: "lucide:user",
        // A picture in the icon's place. Some point nowhere, to show the
        // initials holding the slot when a picture fails.
        image: { src: n.length % 3 === 2 ? "/missing-avatar.png" : avatarSample, fallback: n.split(" ").map((w) => w[0]).join(""), shape: "circle" },
        group: "People",
        // Tab on a person lists these instead of opening the profile.
        actions: [
          { id: `user:${n}:message`, label: "Send a message", icon: "lucide:message-circle" },
          { id: `user:${n}:mention`, label: "Copy @mention", icon: "lucide:at-sign" },
        ],
      }),
      // A package fetched by the catalogue mode. `recentData` comes back to
      // resolveRecent, which is how a picked package returns under Recent.
      pkg: (name: string) => ({
        id: `pkg:${name}`,
        label: name,
        description: `${name.length * 1170} weekly downloads`,
        icon: "lucide:package",
        recentData: { pkg: name },
      }),
      resolveFetched: (entry: RecentEntry) => {
        const data = entry.data as { name?: string; pkg?: string } | undefined
        if (data?.name) return s.person(data.name)
        if (data?.pkg) return s.pkg(data.pkg)
        return null
      },
      // A docs search answers with the passage it matched, not just a title:
      // `excerpt` wraps over a few lines, `highlight` marks the word forms the
      // server matched ("deploys", "deployed") next to the typed query. Each
      // hit is a link (`href`), so Ctrl-click or Ctrl+Enter opens a new tab.
      // It is an async generator: people come back quickly and show at
      // once, the slower docs index lands later, and the bar under the box
      // runs until both are in.
      docs: async function* (raw: string) {
        // Type "offline" to see a provider that throws, or end the query
        // with "!" ("ada!") for one that fails after the people came back.
        if (raw.toLowerCase() === "offline") throw new Error("offline")
        const q = raw.replace(/!$/, "")
        const found = await s.people(q)
        yield found
        await new Promise((r) => setTimeout(r, 900))
        if (raw.endsWith("!")) throw new Error("docs index down")
        const pages = [
          {
            id: "docs:rollback",
            href: "#rollback",
            label: "Rolling back a deploy",
            description: "Guides › Deploys",
            excerpt:
              "A rollback redeploys the previous release instead of reverting commits, so it takes seconds and needs no build. It is the first move when a deploy breaks production; fix forward once the incident is over. Rollbacks keep the database as it is: a release that ran a migration needs the migration's down step first.",
            highlight: ["deploy", "deploys", "deployed"],
            preview:
              "A rollback redeploys the previous release instead of reverting commits, so it takes seconds and needs no build. It is the first move when a deploy breaks production; fix forward once the incident is over.\n\nRollbacks keep the database as it is: a release that ran a migration needs the migration's down step first, or the old code meets a schema it does not know.\n\nTo roll back, open the service, pick the release under History and choose Redeploy. The previous build is kept for thirty days; older ones need a fresh build from their commit.",
          },
          {
            id: "docs:secrets",
            href: "#secrets",
            label: "Secrets",
            description: "Reference › Configuration",
            excerpt:
              "Secrets are injected at start, never baked into the image. Changing one restarts the services that read it; the rest keep running. A deployed secret is never shown again in the dashboard, only replaced.",
            highlight: ["deployed"],
            preview:
              "Secrets are injected at start, never baked into the image. Changing one restarts the services that read it; the rest keep running.\n\nA deployed secret is never shown again in the dashboard, only replaced. Keep the source of truth in your password manager, not in the dashboard.",
          },
        ]
        const text = q.toLowerCase()
        const docs = pages
          .filter((p) => [p.label, p.excerpt, ...p.highlight].some((t) => t.toLowerCase().includes(text)))
          .map((p) => ({ ...p, icon: "lucide:file-text", group: "Docs" }))
        yield [...found, ...docs]
      },
      // Recency is the app's to keep — here in memory, in a real app in
      // storage. The palette hands over what to store with `remember`: a
      // bare id for a root command, an entry for a service picked inside
      // "Restart service" or a person a search found, so those come back
      // under Recent too.
      onRemember: (item: RecentItem) => {
        s.recent = pushRecent(s.recent, item, 5)
      },
    })
    return s
  },
  template: `<div>
  <LpButton variant="outline" @click="open = true">Open palette ( ⌘K )</LpButton>
  <LpCommandPalette
    v-model:open="open"
    :commands="commands"
    :search="docs"
    :recent="recent"
    :group-limit="3"
    preview-pane
    :has-preview="(c) => c.id.startsWith('user:') || !!c.preview"
    glass
    :resolve-recent="resolveFetched"
    @remember="onRemember"
  >
    <!-- People get a pane built from the preview blocks. Docs hits render
         nothing here, so the pane falls back to their own preview text;
         every other row folds the pane away (hasPreview). -->
    <template #preview="{ command, highlight }">
      <LpPalettePreview v-if="command.id.startsWith('user:')">
        <LpPaletteHeader eyebrow="Person" :title="highlight(command.label)" :image="command.image" subtitle="Engineering" />
        <LpPaletteStats :items="[{ label: 'Commits', value: 1280, compact: true }, { label: 'Reviews', value: 342 }]" />
        <LpPaletteFacts
          title="Now"
          :items="[
            { icon: 'lucide:map-pin', label: 'Office', value: 'Remote' },
            { icon: 'lucide:at-sign', label: 'Handle', value: command.label.split(' ')[0].toLowerCase(), mono: true },
          ]"
        />
        <LpKeys combo="Tab" label="message or mention" />
      </LpPalettePreview>
    </template>
  </LpCommandPalette>
</div>`,
  thumb: `<div class="w-72 overflow-hidden rounded-card border border-line bg-surface-raised shadow-panel">
  <div class="flex items-center gap-2 border-b border-line px-3 py-2 text-sm">
    <LpIcon name="lucide:search" :size="15" class="text-muted" />
    <span class="flex-1 text-ink">{{ tQuery }}</span>
    <LpKeys combo="Esc" size="sm" />
  </div>
  <div class="p-1">
    <p class="px-2.5 pb-0.5 pt-1 text-[11px] font-medium text-muted">Actions</p>
    <div class="flex items-center gap-2 rounded-inner px-2.5 py-1.5 text-sm transition-colors duration-300" :class="tRow === 0 ? 'bg-brand-soft text-brand' : 'text-ink'"><LpIcon name="lucide:rocket" :size="15" /><span class="flex-1">Deploy current branch</span></div>
    <div class="flex items-center gap-2 rounded-inner px-2.5 py-1.5 text-sm transition-colors duration-300" :class="tRow === 1 ? 'bg-brand-soft text-brand' : 'text-ink'"><LpIcon name="lucide:plus" :size="15" /><span class="flex-1">New server</span><LpKeys combo="Ctrl+N" size="sm" /></div>
  </div>
</div>`,
  thumbLoop: { every: 1600, frames: [{ tQuery: "dep", tRow: 0 }, { tQuery: "de", tRow: 1 }, { tQuery: "d", tRow: 0 }] },
} satisfies EntryDef

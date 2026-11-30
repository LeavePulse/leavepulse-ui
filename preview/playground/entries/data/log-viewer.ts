import { reactive } from "vue"
import { LpButton, LpIcon, LpInput, LpLogViewer, LpSwitch } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Log Viewer",
  description:
    "Terminal-flavoured log stream with a tonal level rail, timestamps, source chips and search highlighting.\n\n- Tail: a sticky tail glides to the bottom as lines arrive, with a jump-to-latest pill when you scroll up; new rows fade in.\n- Search: the filter button (shown only while searching) collapses the view to matching lines.\n- `compact` folds consecutive identical lines into one, badged ×N.\n- Right-click a line for copy actions (message, line, timestamp), \"filter by\" source or level (emits @filter), and your own extraRowItems.",
  components: { LpLogViewer, LpInput, LpButton, LpSwitch, LpIcon },
  state: () => {
    const samples: { level: string; source: string; message: string }[] = [
      { level: "info", source: "api", message: "GET /v1/servers 200 in 14ms" },
      { level: "debug", source: "auth", message: "token verified for user 4821 (scope: read)" },
      { level: "success", source: "deploy", message: "ger-01-p rolled out — 3/3 replicas healthy" },
      { level: "warn", source: "db", message: "connection pool at 82% — consider raising max" },
      { level: "error", source: "api", message: "POST /v1/billing 502 upstream timeout after 30s" },
      { level: "info", source: "nats", message: "subscribed metrics.host.* (queue=ingest)" },
      { level: "trace", source: "cache", message: "miss key=profile:4821 ttl=300" },
      { level: "fatal", source: "core", message: "panic: nil pointer in scheduler.tick() — restarting" },
    ]
    const s = reactive({
      wrap: false,
      compact: false,
      query: "",
      onlyMatches: false,
      n: 0,
      lines: Array.from({ length: 18 }, (_, i) => {
        const base = Date.now() - (18 - i) * 1400
        const x = samples[i % samples.length]
        return { ...x, time: base }
      }) as { level: string; source: string; message: string; time: number }[],
      push() {
        const x = samples[s.n++ % samples.length]
        s.lines.push({ ...x, time: Date.now() })
      },
      // Repeat the last line — with compact on, watch the ×N badge climb.
      repeat() {
        const last = s.lines[s.lines.length - 1]
        if (last) s.lines.push({ ...last, time: Date.now() })
      },
      // Right-click → "Filter by …" emits this; here we just drive the search.
      onFilter(by: { source?: string; level?: string }) {
        s.query = by.source ?? by.level ?? ""
        s.onlyMatches = true
      },
      // Consumer-supplied extra row actions, appended below the built-ins.
      extraItems: (line: { source?: string }) => [
        { label: "Open trace", icon: "lucide:scan-search", onSelect: () => alert("trace for " + (line.source ?? "?")) },
      ],
    })
    return s
  },
  template: `<div class="flex w-[36rem] max-w-full flex-col gap-3">
  <div class="flex flex-wrap items-center gap-3">
    <LpInput v-model="query" icon="lucide:search" placeholder="Highlight…" class="min-w-48 flex-1" />
    <Transition
      enter-active-class="transition duration-150 ease-[var(--ease-emphasized)]"
      enter-from-class="-translate-x-1 scale-95 opacity-0"
      leave-active-class="transition duration-100 ease-in"
      leave-to-class="-translate-x-1 scale-95 opacity-0"
    >
      <label v-if="query.trim()" class="flex shrink-0 items-center gap-2 text-xs text-muted">
        <LpSwitch v-model="onlyMatches" />
        <LpIcon name="lucide:filter" :size="14" /> Only matches
      </label>
    </Transition>
    <label class="flex items-center gap-2 text-xs text-muted">
      <LpSwitch v-model="wrap" /> Wrap
    </label>
    <label class="flex items-center gap-2 text-xs text-muted">
      <LpSwitch v-model="compact" /> Compact
    </label>
    <LpButton size="sm" variant="soft" @click="push">Push line</LpButton>
    <LpButton size="sm" variant="ghost" @click="repeat">Repeat last</LpButton>
  </div>
  <LpLogViewer
    :lines="lines"
    :highlight="query"
    :filter-matches="onlyMatches"
    :wrap="wrap"
    :compact="compact"
    :extra-row-items="extraItems"
    height="18rem"
    @filter="onFilter"
  />
  <p class="text-xs text-muted">Right-click a line → copy / filter by source·level / Open trace.</p>
  <p class="text-xs text-muted">With <code>toolbar</code> and <code>max-lines="12"</code>: search (Enter / Shift+Enter / F3), level chips, newest 12 lines.</p>
  <LpLogViewer :lines="lines" toolbar persist="preview-logs" :max-lines="12" line-numbers height="14rem" />
</div>`,
  thumb: `<div class="w-72">
  <LpLogViewer :lines="lines.slice(tStart, tStart + 6)" height="8.5rem" :row-menu="false" />
</div>`,
  thumbLoop: { every: 1500, frames: [{ tStart: 0 }, { tStart: 1 }, { tStart: 2 }, { tStart: 3 }] },
} satisfies EntryDef

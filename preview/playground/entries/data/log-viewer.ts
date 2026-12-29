import { reactive } from "vue"
import { LpButton, LpIcon, LpInput, LpLogViewer, LpSwitch } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Log Viewer",
  description:
    "Terminal-flavoured log stream with a tonal level rail, timestamps, source chips and search highlighting.\n\n- Tail: a sticky tail glides to the bottom as lines arrive, with a jump-to-latest pill when you scroll up; new rows fade in.\n- Search: the filter button (shown only while searching) collapses the view to matching lines.\n- `toolbar` puts the search, level chips and, with `tools`, the pattern toggle, folding, copy and download above the log. Where the viewer is too narrow for one line, the search takes its own and the icons go to the next together; buttons of your own in `#actions` go with them.\n- `compact` folds consecutive identical lines into one, badged ×N.\n- Stack traces fold (`joinTraces`, on by default): Java `at` frames and `Caused by:`, Node frames, and Python tracebacks whole, chains included, are one entry with a +N lines toggle, one search hit and one error in the counts. A Python traceback on its own shows its exception line while shut.\n- Colour: a raw line with ANSI codes shows in colour, the codes taken out of the text (search and copy see plain text); a line with its own `runs` keeps them.\n- `parse` lifts the time, level and source out of the text: ISO and `[YYYY-MM-DD HH:MM:SS]` stamps, a leading level word, a `[source]` tag, and Log4j as Minecraft servers print it (`[12:34:56 WARN]: `, `[12:34:56] [Server thread/ERROR]: `, the thread as the source).\n- `height=\"fill\"` takes the parent's height (a flex child with `min-h-0`, scrolling inside) instead of a fixed one: a console tab fills the window.\n- `group` folds repeats and is a model (`v-model:group`); `persist` remembers it beside the level chips.\n- Right-click a line for copy actions (message, line, timestamp), \"filter by\" source or level (emits @filter), and your own extraRowItems.",
  components: { LpLogViewer, LpInput, LpButton, LpSwitch, LpIcon },
  state: () => {
    // A stream the way docker logs hand it over: one line per row, traces and all.
    const javaTrace = [
      "12:04:11 ERROR [billing] charge failed for order 9921",
      "java.lang.IllegalStateException: no open session for tenant 42",
      "\tat com.leave.billing.Session.require(Session.java:88)",
      "\tat com.leave.billing.Charges.run(Charges.java:141)",
      "\tat com.leave.billing.Worker.lambda$loop$0(Worker.java:57)",
      "Caused by: java.net.SocketTimeoutException: Read timed out",
      "\tat java.base/java.net.SocketInputStream.read(SocketInputStream.java:183)",
      "\t... 9 more",
    ]
    const pythonTrace = [
      '{"event": "nats_bus_ready", "level": "info"}',
      "Traceback (most recent call last):",
      '  File "/app/resolver.py", line 47, in resolve',
      "    infos = await self._loop.getaddrinfo(",
      "            ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^",
      "    ...<5 lines>...",
      "    )",
      '  File "/usr/lib/python3.14/socket.py", line 989, in getaddrinfo',
      "    for res in _socket.getaddrinfo(host, port, family, type, proto, flags):",
      "               ~~~~~~~~~~~~~~~~~~~^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^",
      "socket.gaierror: [Errno -2] Name or service not known",
      "",
      "The above exception was the direct cause of the following exception:",
      "",
      "Traceback (most recent call last):",
      '  File "/app/bot.py", line 19, in run',
      "    await run_bot(SERVICE_NAME, COGS)",
      "aiohttp.client_exceptions.ClientConnectorDNSError: Cannot connect to host discord.com:443",
    ]
    // A game server's console as it prints, ANSI codes and all: the viewer reads them itself.
    const E = "\x1b"
    // A true-colour gradient across the hues, as plugins print a server name.
    const hue = (h: number) => [0, 8, 4].map((k) => Math.round(255 * (0.5 - 0.5 * Math.max(-1, Math.min((k + h / 30) % 12 - 3, 9 - ((k + h / 30) % 12), 1)))))
    const rainbow = (text: string) =>
      [...text].map((ch, i) => `${E}[38;2;${hue((i * 300) / text.length).join(";")}m${ch}`).join("") + `${E}[0m`
    const colourful = [
      `${E}[32m[12:03:58 INFO]${E}[0m: Starting minecraft server version 1.21.4`,
      `${E}[32m[12:03:59 INFO]${E}[0m: Loading properties`,
      `${E}[33m[12:04:00 WARN]${E}[0m: ${E}[33mUsing ${E}[1mlegacy${E}[22m world format for ${E}[4mworld_nether${E}[24m${E}[0m`,
      `${E}[32m[12:04:02 INFO]${E}[0m: Preparing spawn area: ${E}[36m83%${E}[0m`,
      `${E}[32m[12:04:03 INFO]${E}[0m: ${rainbow("Welcome to Survival!")}`,
      `${E}[32m[12:04:03 INFO]${E}[0m: ${E}[1m${E}[92mDone${E}[0m (4.812s)! For help, type ${E}[96m"help"${E}[0m`,
      `${E}[32m[12:04:07 INFO]${E}[0m: ${E}[93mSteve${E}[0m joined the game`,
      `${E}[31m[12:04:08 ERROR]${E}[0m: ${E}[91mCould not pass event PlayerJoinEvent to ${E}[1mEssentials${E}[0m`,
    ]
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
      traced: [
        ...colourful,
        "12:04:09 INFO  [api] server listening on :8080",
        ...javaTrace,
        "12:04:12 INFO  [api] GET /v1/servers 200 in 14ms",
        ...pythonTrace,
        "logging in using static token",
      ].map((message) => ({ message })) as { message: string }[],
      joined: true,
      // Feeds a trace in line by line, as a live stream does.
      feed(lines: string[]) {
        lines.forEach((message, i) => setTimeout(() => s.traced.push({ message }), i * 60))
      },
      pushJava() {
        s.feed(javaTrace)
      },
      pushPython() {
        s.feed(pythonTrace)
      },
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
      // A stream with holes: one the app can still read, one it cannot (gone from the ring).
      gapLines: [
        { seq: 0, level: "info", source: "server", message: "Starting minecraft server version 1.21.4" },
        { seq: 1, gap: { lines: 3 }, message: "" },
        { seq: 5, level: "info", source: "server", message: "Preparing level \"world\"" },
        { seq: 6, gap: { bytes: 48_000, unavailable: "No longer in the server's buffer" }, message: "" },
        { seq: 90, level: "info", source: "server", message: "Done (4.2s)! For help, type \"help\"" },
      ] as Record<string, unknown>[],
      // gap-load: show the spinner, then put the read lines where the gap row was.
      loadGap({ index }: { index: number }) {
        const gap = s.gapLines[index]
        if (!gap) return
        s.gapLines[index] = { ...gap, gap: { ...(gap.gap as object), loading: true } }
        setTimeout(() => {
          const at = s.gapLines.findIndex((line) => line.seq === gap.seq && line.gap)
          if (at < 0) return
          s.gapLines.splice(
            at,
            1,
            { seq: 2, level: "info", source: "server", message: "Loading properties" },
            { seq: 3, level: "info", source: "server", message: "Default game type: SURVIVAL" },
            { seq: 4, level: "warn", source: "server", message: "Can't keep up! Is the server overloaded?" },
          )
        }, 700)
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
  <LpLogViewer :lines="lines" :tools="{ bar: ['copy', 'download'], more: ['regex', 'group', 'input', 'sources'] }" toolbar persist="preview-logs" :max-lines="12" line-numbers height="14rem">
    <template #actions><LpButton size="xs" variant="ghost" icon="lucide:share-2" aria-label="Share the log" /></template>
  </LpLogViewer>
  <div class="mt-4 flex flex-wrap items-center gap-3">
    <p class="text-sm font-medium text-ink">Stack traces and colour</p>
    <label class="flex items-center gap-2 text-xs text-muted"><LpSwitch v-model="joined" /> Fold traces</label>
    <LpButton size="sm" variant="soft" @click="pushJava">Push Java trace</LpButton>
    <LpButton size="sm" variant="soft" @click="pushPython">Push Python trace</LpButton>
  </div>
  <p class="text-xs text-muted">The game server's lines come in raw, ANSI codes and all, and show in colour (named colours follow the theme, 256-colour and true-colour keep theirs). Each trace arrives one line at a time and folds into one entry: press <b>+N lines</b> to open it. Search for <code>socket</code> and the trace opens on its own; the level chips count one error per trace.</p>
  <LpLogViewer :lines="traced" toolbar :join-traces="joined" :show-time="false" height="20rem" />
  <p class="text-xs text-muted">Gaps: <code>gap: { lines }</code> offers Load (emits <code>gap-load</code>); <code>gap: { unavailable: "why" }</code> says why instead and cannot be loaded.</p>
  <LpLogViewer :lines="gapLines" :tail="false" height="9rem" @gap-load="loadGap" />
</div>`,
  thumb: `<div class="w-72">
  <LpLogViewer :lines="lines.slice(tStart, tStart + 6)" height="8.5rem" :row-menu="false" />
</div>`,
  thumbLoop: { every: 1500, frames: [{ tStart: 0 }, { tStart: 1 }, { tStart: 2 }, { tStart: 3 }] },
} satisfies EntryDef

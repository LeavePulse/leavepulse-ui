import { reactive } from "vue"
import { LpConsoleInput, LpLogViewer } from "../../../../src"
import type { EntryDef } from "../shared"

const COMMANDS = ["say", "list", "tps", "time set day", "time set night", "weather clear", "weather rain", "gamemode creative", "gamemode survival", "whitelist add", "whitelist remove", "kick", "ban", "op", "stop"]

export default {
  name: "Console input",
  description:
    "The line under a server console where commands are typed: RCON, a bot's shell. Sits under LpLogViewer.\n\n- Enter sends (`submit` with the trimmed line) and clears.\n- ↑ / ↓ walk back through what was sent, the draft coming back at the bottom; `history-key` remembers it across reloads.\n- Tab completes from `complete(line)` (sync or async): one match fills in, several are listed above the line and Tab / Shift+Tab cycle through them, Escape closes the list.\n- `prompt` is the symbol before the line.\n- Right-click: copy the line, paste at the caret, clear it, pick a recent command back into the line, or clear the history.",
  components: { LpConsoleInput, LpLogViewer },
  state: () => {
    const s = reactive({
      lines: [
        { message: "Done (3.214s)! For help, type \"help\"", level: "info" as const, time: Date.now() - 60_000 },
        { message: "Mia joined the game", level: "info" as const, time: Date.now() - 30_000 },
      ],
      complete: (line: string) => COMMANDS.filter((c) => c.startsWith(line.toLowerCase())),
      run: (cmd: string) => {
        s.lines.push({ message: `> ${cmd}`, level: "debug" as never, time: Date.now() })
        const reply = cmd === "list" ? "There are 1 of a max of 20 players online: Mia" : cmd === "tps" ? "TPS from last 1m, 5m, 15m: 20.0, 20.0, 19.98" : `Ran "${cmd}"`
        setTimeout(() => s.lines.push({ message: reply, level: "info" as const, time: Date.now() }), 150)
      },
    })
    return s
  },
  template: `<div class="flex w-[36rem] max-w-full flex-col gap-2">
  <LpLogViewer :lines="lines" class="h-56" />
  <LpConsoleInput history-key="preview-console" :complete="complete" @submit="run" />
  <p class="text-xs text-muted">Try "list", "tps", or "wea" then Tab.</p>
</div>`,
  thumbState: false,
  thumb: `<div class="flex w-60 flex-col gap-1.5 font-mono text-[10px]">
  <div class="rounded-control border border-line bg-surface-soft p-2 text-muted"><p>[INFO] Mia joined the game</p><p class="text-ink">&gt; tps</p><p>TPS: 20.0, 20.0, 19.98</p></div>
  <div class="flex items-center gap-2 rounded-control border border-brand px-2 py-1.5"><span class="text-brand">›</span><span>weather cl<span class="text-muted">ear</span></span></div>
</div>`,
} satisfies EntryDef

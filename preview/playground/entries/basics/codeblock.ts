import { reactive } from "vue"
import { LpCodeBlock, type CodeCompletion, type CodeCursor, type CodeHoverAt } from "../../../../src"
import type { EntryDef } from "../shared"

/* A tiny schema for the config example: keys with docs, and values per key. */
const KEYS: Record<string, { doc: string; values?: string[]; deprecated?: boolean }> = {
  "server-port": { doc: "TCP port the server listens on.\nDefault: 25565." },
  "online-mode": { doc: "Check every player against the account service.", values: ["true", "false"] },
  "max-players": { doc: "How many players may be online at once." },
  gamemode: { doc: "The mode new players start in.", values: ["survival", "creative", "adventure", "spectator"] },
  motd: { doc: "The message shown in the server list." },
  "snooper-enabled": { doc: "Sent usage statistics. Removed upstream.", deprecated: true },
}

function suggest(at: CodeCursor): CodeCompletion[] {
  const eq = at.before.indexOf("=")
  if (eq < 0) {
    return Object.entries(KEYS).map(([key, info]) => ({
      label: key,
      insert: key + "=",
      kind: "key",
      detail: info.values ? info.values.join(" | ") : undefined,
      documentation: info.doc,
      deprecated: info.deprecated,
      path: [key],
    }))
  }
  const key = at.before.slice(0, eq).trim()
  return (KEYS[key]?.values ?? []).map((value) => ({ label: value, kind: "value", path: [key] }))
}

function explain(at: CodeHoverAt) {
  const info = KEYS[at.word]
  return info ? { title: at.word, body: info.doc, href: "https://example.com/docs#" + at.word, hrefLabel: "Docs" } : null
}

export default {
  name: "CodeBlock",
  description:
    "Code with lightweight, theme-aware highlighting (zero-dep tokenizer; ts, js, json, bash, python, rust, yaml, toml, properties). Line numbers, wrap, copy, language label. Token colours can be given apart from the theme: --lp-code-string, -number, -boolean, -keyword, -func, -property, -comment, -punct. locked=true is read-only; lockToggle adds an editable mode (v-model writes back, highlighting stays live). Editing aids for config editors: completions(at) feeds a caret-anchored suggestion list (typing a word or Ctrl+Space; arrows, Enter/Tab, a docs pane beside it; emits complete with the item and its path); hover(at) shows documentation for the word under the pointer or, on Alt+F1, under the caret; lockedLines (0-based inclusive, recomputed by you when the text changes) tints and locks lines, refusing typing, deletes, paste, drop, IME and undo there, with the reason, an optional action and a locked-edit event. Try the last block: type in the first two lines, or type a key name.",
  components: { LpCodeBlock },
  state: () =>
    reactive({
      rust: 'fn main() {\n    let count = 42; // answer\n    println!("hello, {}", count);\n}',
      py: 'def greet(name: str) -> str:\n    # build the greeting\n    return f"hello, {name}"',
      editable: '{\n  "service": "api",\n  "replicas": 3,\n  "healthy": true\n}',
      properties: [
        "#Minecraft server properties",
        "! an old-style comment",
        "motd=\\u00A7aWelcome\\: be nice",
        "server-port=25565",
        "online-mode=true",
        "level-seed=",
        "gamemode : survival",
        "resource-pack-prompt=Grab the pack, \\",
        "    it is small",
      ].join("\n"),
      locked: true,
      config: ["# managed by the panel", "server-port=25565", "online-mode=true", "", "gam"].join("\n"),
      completed: "",
      refused: "",
      suggest,
      explain,
      /* The first two lines belong to the panel. Recomputed from the text, as the prop asks. */
      get locks() {
        const managed = this.config.split("\n").findIndex((line: string) => line.startsWith("server-port"))
        return managed < 0 ? [] : [{ from: 0, to: managed, reason: "The port is set by the hosting panel.", action: { label: "Open panel", onSelect: () => (this.refused = "action") } }]
      },
    }),
  template: `<div class="flex flex-col gap-4">
  <LpCodeBlock :model-value="rust" lang="rust" line-numbers title="main.rs" />
  <LpCodeBlock :model-value="py" lang="python" />
  <LpCodeBlock :model-value="properties" lang="properties" line-numbers title="server.properties" />
  <LpCodeBlock v-model="editable" lang="json" lock-toggle v-model:locked="locked" title="config.json" />
  <LpCodeBlock
    v-model="config"
    :locked="false"
    lang="properties"
    line-numbers
    title="server.properties"
    :completions="suggest"
    :hover="explain"
    :locked-lines="locks"
    @complete="(item) => (completed = item.path.join('.'))"
    @locked-edit="(e) => (refused = e.reason)"
  />
  <p class="text-xs text-muted">Last completion: {{ completed || "none" }} · last refusal: {{ refused || "none" }}</p>
</div>`,
  thumb: `<div class="w-72">
  <LpCodeBlock :model-value="py" lang="python" />
</div>`,
} satisfies EntryDef

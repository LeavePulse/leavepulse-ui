import { reactive } from "vue"
import { LpCodeBlock } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "CodeBlock",
  description:
    "Code with lightweight, theme-aware highlighting (zero-dep tokenizer; ts/js/json/bash/python/rust). Line numbers, wrap, copy, language label. locked=true is read-only; lockToggle adds an editable mode (v-model writes back, highlighting stays live).",
  components: { LpCodeBlock },
  state: () =>
    reactive({
      rust: 'fn main() {\\n    let count = 42; // answer\\n    println!("hello, {}", count);\\n}',
      py: 'def greet(name: str) -> str:\\n    # build the greeting\\n    return f"hello, {name}"',
      editable: '{\\n  "service": "api",\\n  "replicas": 3,\\n  "healthy": true\\n}',
      locked: true,
    }),
  template: `<div class="flex flex-col gap-4">
  <LpCodeBlock :model-value="rust" lang="rust" line-numbers title="main.rs" />
  <LpCodeBlock :model-value="py" lang="python" />
  <LpCodeBlock v-model="editable" lang="json" lock-toggle v-model:locked="locked" title="config.json" />
</div>`,
  thumb: `<div class="w-72">
  <LpCodeBlock :model-value="py" lang="python" />
</div>`,
} satisfies EntryDef

<script setup lang="ts">
import { computed, ref } from "vue"
import { LpCodeBlock, type CodeCompletion, type CodeCursor, type CodeHoverAt, type CodeLockedEdit } from "../../src"

const KEYS = ["port", "pvp", "players", "motd", "difficulty", "deprecated-key"]
const text = ref("# managed\nlocked: yes\nport: 1\n")
const completed = ref("")
const refused = ref("")
const asked = ref(0)
const actions = ref(0)
// Slow answers: the first query waits long, later ones answer at once, so a stale answer would land last.
const slow = ref(false)

async function completions(at: CodeCursor): Promise<CodeCompletion[]> {
  asked.value++
  const n = asked.value
  if (slow.value && n === 1) await new Promise((r) => setTimeout(r, 400))
  if (at.before.includes(":")) return [{ label: "true", kind: "value" }, { label: "false", kind: "value" }]
  return KEYS.map((key) => ({
    label: key,
    insert: `${key}: `,
    kind: "key",
    detail: key === "port" ? "number" : undefined,
    documentation: `Docs for ${key}.`,
    deprecated: key === "deprecated-key",
    path: ["server", key],
  }))
}

function hover(at: CodeHoverAt) {
  return at.word === "port" ? { title: "port", body: "The port to listen on.", href: "https://example.com/port", hrefLabel: "Port docs" } : null
}

const lockedLines = computed(() => {
  const at = text.value.split("\n").findIndex((line) => line.startsWith("locked:"))
  return at < 0 ? [] : [{ from: 0, to: at, reason: "Managed by the panel.", action: { label: "Open panel", onSelect: () => actions.value++ } }]
})

function onLocked(e: CodeLockedEdit) {
  refused.value = `${e.range.from}-${e.range.to}: ${e.reason}`
}
</script>

<template>
  <div class="flex flex-col gap-3 p-6" style="width: 720px">
    <label class="text-xs"><input v-model="slow" type="checkbox" data-testid="slow" /> slow first answer</label>
    <LpCodeBlock
      v-model="text"
      data-testid="editor"
      :locked="false"
      lang="yaml"
      line-numbers
      :copyable="false"
      :completions="completions"
      :hover="hover"
      :locked-lines="lockedLines"
      @complete="(item) => (completed = (item.path ?? []).join('.'))"
      @locked-edit="onLocked"
    />
    <LpCodeBlock data-testid="reader" :model-value="'port: 1\npvp: true'" lang="yaml" :hover="hover" :locked-lines="[{ from: 1, to: 1, reason: 'Read-only row.' }]" />
    <p data-testid="text">{{ JSON.stringify(text) }}</p>
    <p data-testid="completed">{{ completed }}</p>
    <p data-testid="refused">{{ refused }}</p>
    <p data-testid="actions">{{ actions }}</p>
  </div>
</template>

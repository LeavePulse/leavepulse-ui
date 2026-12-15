<script setup lang="ts">
import { ref } from "vue"
import { LpChatMessage, LpChatThread, LpPersonRow, LpTooltip, LpIcon, LpDiff, LpFileChips, LpInput, LpMarkdown, LpSelectionActions, LpSidebar, LpTextarea, LpThinkingTrace, createHintSystem, type SelectionActionEvent, type SelectionReplaceEvent } from "../../src"

const rowOpened = ref(0)
const rowMenu = ref("")

/* Selection actions inside fields. */
const note = ref("Pistachio holds the top slot all weekend. Churn it first thing Saturday.")
const title = ref("Weekend flavour plan")
const actions = [
  { id: "shorten", label: "Shorten", icon: "lucide:scissors", run: async () => "Churn early." },
  { id: "upper", label: "Upper", run: (t: string) => t.toUpperCase() },
]
const picked = ref("")
const replaced = ref("")
function onAction(e: SelectionActionEvent) {
  picked.value = `${e.action.id}:${e.text}:${e.from}-${e.to}:${e.field?.tagName ?? "none"}`
}
function onReplace(e: SelectionReplaceEvent) {
  replaced.value = `${e.before}->${e.after}@${e.from}-${e.to}`
}

/* Markdown fed piece by piece. */
const SOURCE = "## Plan\n\nChurn **pistachio** first, then `vanilla`.\n\n- one\n- two\n\n```ts\nconst batch = 3\n```\n\nSee [the doc](https://example.com) @mira"
const streamed = ref("")
const streaming = ref(false)
function feed(upTo: number) {
  streaming.value = upTo < SOURCE.length
  streamed.value = SOURCE.slice(0, upTo)
}

/* A thread that grows. */
const turns = ref(Array.from({ length: 12 }, (_, i) => ({ id: i, side: i % 2 ? "assistant" : "mine", text: `Turn ${i + 1}: ${"words ".repeat(12)}` })))
const growing = ref("")
const olderLoads = ref(0)
const hasOlder = ref(true)
let next = 100
async function loadOlder() {
  olderLoads.value++
  await new Promise((r) => setTimeout(r, 50))
  turns.value = [...Array.from({ length: 5 }, () => ({ id: next++, side: "mine", text: `Older ${next}` })), ...turns.value]
  if (olderLoads.value >= 2) hasOlder.value = false
}
function grow() {
  growing.value += "More streamed words arrive here. ".repeat(4) + "\n\n"
}

/* News for some people only. */
const owner = ref(false)
const hints = createHintSystem({
  features: {},
  news: [
    { id: "n.owner", date: "2000-01-01", page: "owner-page", text: "Owner page news.", when: () => owner.value },
    { id: "n.all", date: "2000-01-01", page: "all-page", text: "Everyone." },
  ],
  page: () => "",
  storage: { load: () => ({ "t:all-page": { state: "seen", dismissed: false, count: 0, updatedAt: "1999-01-01T00:00:00Z" } }), save: () => {} },
})
void hints.load()
const navItems = [
  { id: "owner", label: "Owner page", hintPage: "owner-page" },
  { id: "all", label: "All page", hintPage: "all-page" },
]
const sentFiles = [
  { name: "plan.pdf", size: 120_000, url: "data:application/pdf;base64,AA==" },
  { name: "shot.png", type: "image/png", url: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='8'/%3E" },
]
</script>

<template>
  <div class="flex w-[52rem] flex-col gap-8 p-6">
    <section data-testid="fields">
      <LpSelectionActions :actions="actions" :visible="2" @action="onAction" @replace="onReplace">
        <LpTextarea v-model="note" label="Note" data-testid="note" />
        <LpInput v-model="title" label="Title" data-testid="title" />
      </LpSelectionActions>
      <p data-testid="note-value">{{ note }}</p>
      <p data-testid="title-value">{{ title }}</p>
      <p data-testid="picked">{{ picked }}</p>
      <p data-testid="replaced">{{ replaced }}</p>
    </section>

    <section data-testid="markdown">
      <button type="button" @click="feed(14)">feed-a</button>
      <button type="button" @click="feed(35)">feed-b</button>
      <button type="button" @click="feed(80)">feed-c</button>
      <button type="button" @click="feed(SOURCE.length)">feed-all</button>
      <LpMarkdown :text="streamed" :streaming="streaming" data-testid="md" />
      <LpMarkdown text="[bad](javascript:alert(1)) and <b>not html</b>" data-testid="md-safe" />
    </section>

    <section data-testid="rows">
      <LpPersonRow name="Row person" handle="@row" identicon="7" interactive :menu="[{ label: 'Open card', onSelect: () => (rowMenu = 'card') }]" @select="rowOpened++">
        <template #meta>
          <LpTooltip content="Possible double staff"><LpIcon name="lucide:triangle-alert" data-testid="row-mark" /></LpTooltip>
        </template>
      </LpPersonRow>
      <p data-testid="row-opened">{{ rowOpened }}</p>
      <p data-testid="row-menu">{{ rowMenu }}</p>
    </section>

    <section>
      <button type="button" data-testid="grow" @click="grow">grow</button>
      <LpChatThread class="h-72 border border-line" :has-older="hasOlder" :load-older="loadOlder" data-testid="thread">
        <LpChatMessage v-for="t in turns" :key="t.id" :side="t.side as 'mine' | 'assistant'" :text="t.text" :author="{ name: 'Helper' }" :data-turn="t.id" />
        <LpChatMessage side="assistant" :text="growing" streaming data-testid="growing" />
      </LpChatThread>
      <p data-testid="older-loads">{{ olderLoads }}</p>
    </section>

    <section class="flex flex-col gap-3" data-testid="misc">
      <LpChatMessage side="mine" text="With files" :files="sentFiles" time="2026-12-15T10:05:00Z" data-testid="with-files" />
      <LpFileChips :files="sentFiles" data-testid="chips" />
      <LpThinkingTrace :steps="['Read', 'Checked', 'Wrote']" done :seconds="null" data-testid="restored" />
      <LpDiff before="short" :after="'a long sentence '.repeat(30)" prose class="w-80" data-testid="prose-diff" />
      <LpDiff before="short" :after="'a_long_code_line_'.repeat(30)" class="w-80" data-testid="code-diff" />
    </section>

    <section data-testid="news" class="w-64">
      <label><input v-model="owner" type="checkbox" data-testid="owner" /> owner</label>
      <LpSidebar :items="navItems" :hints="hints" />
    </section>
  </div>
</template>

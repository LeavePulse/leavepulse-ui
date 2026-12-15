<script setup lang="ts">
import { ref, watch } from "vue"
import type { RouteLocationRaw } from "vue-router"
import {
  LpBadge,
  LpButton,
  LpCard,
  LpCheckboxGroup,
  LpEventCalendar,
  LpInput,
  LpModal,
  LpObjectRow,
  LpProgress,
  LpRadioGroup,
  LpSelect,
  LpStat,
  LpTextarea,
  pickFiles,
  type CalendarEvent,
  type CalendarMove,
  type LinkTarget,
  type MentionPick,
  type MentionSuggestion,
} from "../../src"

/* A router-typed location goes straight into a kit link target. */
const route: RouteLocationRaw = { name: "case", params: { id: 7 }, query: { tab: "notes" } }
const target: LinkTarget = route
void target

const rowPresses = ref(0)
const rowActions = ref(0)
const statOn = ref(false)
const nestedPresses = ref(0)
const nestedActions = ref(0)
const selectOpen = ref(false)
const modalOpen = ref(false)
const modalSelectOpen = ref(false)
watch(modalOpen, (on) => on && setTimeout(() => (modalSelectOpen.value = true), 400))
const fruit = ref<string>()
const cardPresses = ref(0)
const cardActions = ref(0)

const PEOPLE: MentionSuggestion[] = [
  { id: "1", label: "mira", description: "Mira Lane" },
  { id: "2", label: "max", description: "Max Rowe" },
  { id: "3", label: "lex", description: "Lex Hart" },
]
const mentions = [
  { char: "@", search: async (q: string) => (await new Promise((r) => setTimeout(r, 30)), PEOPLE.filter((p) => p.label.startsWith(q.toLowerCase()))), insert: (p: MentionSuggestion) => `<@${p.id}> ` },
  { char: "#", search: (q: string) => ["general", "rules", "news"].filter((c) => c.startsWith(q)).map((c) => ({ id: c, label: c, icon: "lucide:hash" })) },
]
const message = ref("")
const short = ref("")
const sent = ref(0)
const lastMention = ref("")
function onMention(pick: MentionPick) {
  lastMention.value = `${pick.source.char}${pick.item.id}@${pick.from}-${pick.to}`
}
function onEnter(event: KeyboardEvent) {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault()
    sent.value++
  }
}

const picked = ref("")
async function importFile() {
  const files = await pickFiles({ accept: ".txt", multiple: true })
  picked.value = files.map((f) => f.name).join(",") || "none"
}

const anchor = ref(new Date(2026, 11, 15))
const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m)
const events = ref<CalendarEvent[]>([
  { id: "standup", title: "Standup", start: at(15, 9), end: at(15, 10), tone: "brand" },
  { id: "review", title: "Review", start: at(15, 9, 30), end: at(15, 11), tone: "warning" },
  { id: "wipe", title: "Wipe", start: "2026-12-16", tone: "danger" },
  { id: "raid", title: "Raid night", start: at(17, 20), lane: "events", tone: "success" },
  { id: "patrol", title: "Patrol", start: "2026-12-18", lane: "mods" },
])
const lanes = [
  { id: "events", label: "Events team", icon: "lucide:party-popper" },
  { id: "mods", label: "Moderators" },
]
const moved = ref("")
function onMove(move: CalendarMove) {
  moved.value = `${move.event.id}:${move.start.getDate()}:${move.start.getHours()}:${move.start.getMinutes()}:${move.lane ?? "-"}`
  events.value = events.value.map((e) =>
    e.id === move.event.id ? { ...e, start: move.allDay ? move.start : move.start, end: move.end, lane: move.lane ?? e.lane, allDay: move.allDay ?? e.allDay } : e,
  )
}

const answer = ref<string>()
const answers = ref<string[]>([])
const QUIZ = [
  { value: "paris", label: "Paris" },
  { value: "rome", label: "Rome" },
  { value: "oslo", label: "Oslo" },
]

const linkPresses = ref(0)
const roleOn = ref(false)
const tagPresses = ref(0)
const tagRemoved = ref(0)
</script>

<template>
  <div class="flex flex-col gap-6 p-6">
    <section data-testid="rows" class="w-[28rem]">
      <LpObjectRow icon="lucide:gavel" title="Warning" sub="by Lex" data-testid="row" @select="rowPresses++">
        Spamming invites in #general after two notices, and again the next morning in #news with a different link.
        <template #actions><LpButton size="sm" variant="ghost" data-testid="row-action" @click="rowActions++">Revoke</LpButton></template>
      </LpObjectRow>
      <span data-testid="row-presses">{{ rowPresses }}:{{ rowActions }}</span>
    </section>

    <section class="w-72">
      <LpCard label="Summer poster" data-testid="card" @select="cardPresses++">
        <h3 class="text-sm font-semibold">Summer poster</h3>
        <p class="text-xs text-muted">Three days left</p>
        <LpButton size="sm" variant="outline" data-testid="card-action" @click="cardActions++">Duplicate</LpButton>
      </LpCard>
      <span data-testid="card-presses">{{ cardPresses }}:{{ cardActions }}</span>
    </section>

    <section class="flex w-[28rem] flex-col gap-2">
      <LpTextarea v-model="message" aria-label="Message" :mentions="mentions" data-testid="composer" @keydown="onEnter" @mention="onMention" />
      <span data-testid="message">{{ message }}</span>
      <span data-testid="sent">{{ sent }}</span>
      <span data-testid="mention">{{ lastMention }}</span>
      <LpInput v-model="short" aria-label="Channel" :mentions="mentions" />
      <span data-testid="short">{{ short }}</span>
    </section>

    <section>
      <LpButton data-testid="import" @click="importFile">Import…</LpButton>
      <span data-testid="picked">{{ picked }}</span>
    </section>

    <section class="w-[56rem]">
      <LpEventCalendar v-model:month="anchor" view="week" :events="events" :hours="[8, 22]" movable data-testid="week" @move="onMove" />
      <span data-testid="moved">{{ moved }}</span>
      <LpEventCalendar v-model:month="anchor" view="week" :lanes="lanes" :events="events" movable data-testid="lanes" @move="onMove" />
    </section>

    <section class="flex w-[36rem] flex-col gap-4">
      <LpRadioGroup v-model="answer" variant="cards" marker="letter" :options="QUIZ" aria-label="Capital of France" data-testid="quiz" />
      <LpCheckboxGroup v-model="answers" marker="letter" :options="QUIZ" aria-label="Capitals" data-testid="quiz-many" />
      <LpProgress
        gapped
        :max="4"
        caption
        title="Quiz"
        :segments="[
          { value: 1, tone: 'success', label: 'Right' },
          { value: 1, tone: 'danger', label: 'Wrong' },
          { value: 1, tone: 'brand', current: true },
          { value: 1, tone: 'track' },
        ]"
        data-testid="segments"
      />
      <p class="text-sm">
        It did not load. <LpButton variant="link" data-testid="link-button" @click="linkPresses++">Retry</LpButton> or come back later.
        <span data-testid="link-presses">{{ linkPresses }}</span>
      </p>
      <div class="flex items-center gap-2">
        <LpBadge interactive :pressed="roleOn" tone="brand" data-testid="role-chip" @click="roleOn = !roleOn">Event Organiser</LpBadge>
        <LpBadge interactive removable data-testid="tag-chip" @press="tagPresses++" @remove="tagRemoved++">alpha</LpBadge>
        <span data-testid="chips">{{ roleOn }}:{{ tagPresses }}:{{ tagRemoved }}</span>
      </div>
      <LpBadge wrap class="w-40" data-testid="wrap-chip">A role name long enough to need a second line</LpBadge>
    </section>
    <section class="flex w-96 flex-col gap-2">
      <LpCard href="https://example.com/" external label="Example" data-testid="card-external">Example</LpCard>
      <LpCard label="Linked poster" data-testid="card-nested" @select="nestedPresses++">
        <div class="flex items-center gap-2">
          <span>Linked poster</span>
          <LpButton size="sm" variant="outline" data-testid="card-nested-action" @click="nestedActions++">Copy</LpButton>
        </div>
      </LpCard>
      <span data-testid="card-nested-presses">{{ nestedPresses }}:{{ nestedActions }}</span>
      <LpButton size="sm" data-testid="open-select" @click="selectOpen = true">Pick a fruit</LpButton>
      <LpSelect v-model="fruit" v-model:open="selectOpen" :options="[{ value: 'a', label: 'Apple' }, { value: 'p', label: 'Pear' }]" data-testid="select" />
      <span data-testid="select-open">{{ selectOpen }}</span>
      <LpButton size="sm" data-testid="open-modal-select" @click="modalOpen = true">Pick in a window</LpButton>
      <LpModal v-model:open="modalOpen" title="Fruit">
        <LpSelect v-model="fruit" v-model:open="modalSelectOpen" searchable :options="[{ value: 'a', label: 'Apple' }, { value: 'p', label: 'Pear' }]" />
      </LpModal>
      <LpStat label="On vacation" :value="3" variant="tile" :pressed="statOn" data-testid="stat" @select="statOn = !statOn" />
    </section>
  </div>
</template>

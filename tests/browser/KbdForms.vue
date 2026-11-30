<script setup lang="ts">
/*
 * Keyboard audit of the forms group: every control sits between a plain
 * "before-…" and "after-…" button (the known neighbours a test starts from and
 * must be able to Tab out to), with its value printed under it.
 */
import { ref } from "vue"
import {
  LpAccordion,
  LpButton,
  LpButtonGroup,
  LpChatComposer,
  LpCheckboxGroup,
  LpConsoleInput,
  LpDateRangePicker,
  LpFormField,
  LpGhostInput,
  LpInput,
  LpLiquidToggle,
  LpLocaleSelect,
  LpPasswordInput,
  LpPasswordStrength,
  LpRadioGroup,
  LpRating,
  LpSegmented,
  LpSelect,
  LpSignaturePad,
  LpSlideConfirm,
  LpSplitButton,
  LpTreeSelect,
  LpWheelPicker,
  type SelectOption,
  type TreeSelectNode,
} from "../../src"

const part = new URLSearchParams(location.search).get("part") ?? ""
const show = (name: string) => !part || part === name

const acc = ref<string | string[] | null>(null)
const accItems = [
  { value: "a", title: "Alpha" },
  { value: "b", title: "Beta" },
  { value: "c", title: "Gamma", disabled: true },
  { value: "d", title: "Delta" },
]
const perms = ref<string[]>([])
const permOpts = [
  { value: "read", label: "Read" },
  { value: "write", label: "Write" },
  { value: "admin", label: "Admin", disabled: true },
  { value: "owner", label: "Owner" },
]
const cards = ref<string[]>([])
const cardOpts = [
  { value: "discord", label: "Discord", description: "Post to a channel" },
  { value: "email", label: "Email", description: "Send a mail" },
  { value: "push", label: "Push", description: "Phone notification" },
]
const plan = ref("free")
const planOpts = [
  { value: "free", label: "Free", description: "Small" },
  { value: "pro", label: "Pro", description: "Medium" },
  { value: "team", label: "Team", description: "Large" },
]
const view = ref("list")
const viewOpts = [
  { value: "list", label: "List" },
  { value: "grid", label: "Grid" },
  { value: "board", label: "Board" },
]
const levels = ref<string[]>(["warn"])
const levelOpts = [
  { value: "info", label: "Info" },
  { value: "warn", label: "Warn" },
  { value: "error", label: "Error" },
]
const motd = ref("hello")
const pressed = ref("")
const split = ref("")

const region = ref<string>()
const regions: SelectOption[] = [
  { value: "fra", label: "Frankfurt", group: "Europe" },
  { value: "ams", label: "Amsterdam", group: "Europe" },
  { value: "nyc", label: "New York", group: "Americas" },
  { value: "waw", label: "Warsaw", group: "Europe" },
]
const player = ref<string>()
async function findPlayers(query: string, signal: AbortSignal): Promise<SelectOption[]> {
  await new Promise((r, reject) => {
    const t = setTimeout(r, 80)
    signal.addEventListener("abort", () => (clearTimeout(t), reject(new DOMException("aborted", "AbortError"))))
  })
  const all = ["Notch", "Jeb", "Dinnerbone", "Grumm", "Mia", "Kai"]
  return all.filter((n) => n.toLowerCase().includes(query.toLowerCase())).map((n) => ({ value: n.toLowerCase(), label: n }))
}
const tag = ref<string>()
const tags = ref<SelectOption[]>([{ value: "pvp", label: "PvP" }])
function addTag(text: string) {
  const value = text.toLowerCase()
  tags.value = [...tags.value, { value, label: text }]
  tag.value = value
}
const item = ref<number>()
const items: SelectOption<number>[] = Array.from({ length: 5000 }, (_, i) => ({ value: i, label: `Item ${i}` }))

const tree: TreeSelectNode[] = [
  { value: "eu", label: "Europe", children: [{ value: "fra", label: "Frankfurt" }, { value: "waw", label: "Warsaw" }] },
  { value: "us", label: "Americas", children: [{ value: "nyc", label: "New York" }, { value: "dal", label: "Dallas", disabled: true }] },
]
const node = ref<string>()
const nodes = ref<string[]>([])

const lang = ref("en")

const sent = ref<string[]>([])
const complete = (line: string) => ["time set day", "time set night", "tps"].filter((c) => c.startsWith(line))

const range = ref<{ start: string; end: string }>()

const score = ref(0)
const half = ref(0)
const live = ref(false)
const hours = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"))
const hour = ref("08")
const signature = ref("")
const slid = ref<string[]>([])
const password = ref("")
const query = ref("")
const suggest = (text: string) => ["restart server", "restore backup", "reload config"].find((s) => s.startsWith(text)) ?? null
const draft = ref("")
const messages = ref<string[]>([])
const files = ref<File[]>([])
</script>

<template>
  <div class="flex w-[40rem] flex-col items-start gap-5 p-6">
    <section v-if="show('accordion')" class="w-80">
      <button data-testid="before-accordion">before</button>
      <LpAccordion v-model="acc" :items="accItems">
        <template #default="{ item: it }">Body of {{ it.title }} <a href="#x">link in {{ it.title }}</a></template>
      </LpAccordion>
      <button data-testid="after-accordion">after</button>
      <output data-testid="acc">{{ JSON.stringify(acc) }}</output>
    </section>

    <section v-if="show('checkbox')">
      <button data-testid="before-checkbox">before</button>
      <LpCheckboxGroup v-model="perms" :options="permOpts" aria-label="Perms" />
      <LpCheckboxGroup v-model="cards" :options="cardOpts" variant="cards" aria-label="Channels" class="w-[36rem]" />
      <button data-testid="after-checkbox">after</button>
      <output data-testid="perms">{{ perms.join(",") }}</output>
      <output data-testid="cards">{{ cards.join(",") }}</output>
    </section>

    <section v-if="show('radio')">
      <button data-testid="before-radio">before</button>
      <LpRadioGroup v-model="plan" :options="planOpts" variant="cards" aria-label="Plan" class="w-[36rem]" />
      <button data-testid="after-radio">after</button>
      <output data-testid="plan">{{ plan }}</output>
    </section>

    <section v-if="show('segmented')">
      <button data-testid="before-segmented">before</button>
      <LpSegmented v-model="view" :options="viewOpts" aria-label="View" />
      <LpSegmented v-model="levels" :options="levelOpts" multiple aria-label="Levels" />
      <button data-testid="after-segmented">after</button>
      <output data-testid="view">{{ view }}</output>
      <output data-testid="levels">{{ levels.join(",") }}</output>
    </section>

    <section v-if="show('input')">
      <button data-testid="before-input">before</button>
      <LpInput v-model="motd" aria-label="MOTD" counter maxlength="10" prefix="https://" suffix=".net" />
      <button data-testid="after-input">after</button>
      <output data-testid="motd">{{ motd }}</output>
    </section>

    <section v-if="show('buttons')">
      <button data-testid="before-buttons">before</button>
      <LpButtonGroup aria-label="Power">
        <LpButton variant="outline" @click="pressed = 'start'">Start</LpButton>
        <LpButton variant="outline" @click="pressed = 'stop'">Stop</LpButton>
        <LpButton variant="outline" @click="pressed = 'restart'">Restart</LpButton>
      </LpButtonGroup>
      <LpSplitButton label="Run" :items="[{ label: 'Run safely', onSelect: () => (split = 'safe') }, { label: 'Run with console', onSelect: () => (split = 'console') }]" @click="split = 'main'" />
      <button data-testid="after-buttons">after</button>
      <output data-testid="pressed">{{ pressed }}</output>
      <output data-testid="split">{{ split }}</output>
    </section>

    <section v-if="show('select')" class="flex w-72 flex-col gap-2">
      <button data-testid="before-select">before</button>
      <LpSelect v-model="region" :options="regions" aria-label="Region" />
      <LpSelect v-model="player" :options="[]" :load="findPlayers" :load-delay="40" aria-label="Player" />
      <LpSelect v-model="tag" :options="tags" searchable creatable aria-label="Tag" @create="addTag" />
      <LpSelect v-model="item" :options="items" searchable aria-label="Item" />
      <button data-testid="after-select">after</button>
      <output data-testid="region">{{ region }}</output>
      <output data-testid="player">{{ player }}</output>
      <output data-testid="tag">{{ tag }}</output>
      <output data-testid="item">{{ item }}</output>
    </section>

    <section v-if="show('tree')" class="flex w-72 flex-col gap-2">
      <button data-testid="before-tree">before</button>
      <LpTreeSelect v-model="node" :items="tree" aria-label="Node" />
      <LpTreeSelect v-model="nodes" :items="tree" multiple aria-label="Nodes" />
      <button data-testid="after-tree">after</button>
      <output data-testid="node">{{ node }}</output>
      <output data-testid="nodes">{{ nodes.join(",") }}</output>
    </section>

    <section v-if="show('locale')" class="w-72">
      <button data-testid="before-locale">before</button>
      <LpLocaleSelect v-model="lang" aria-label="Language" />
      <button data-testid="after-locale">after</button>
      <output data-testid="lang">{{ lang }}</output>
    </section>

    <section v-if="show('console')" class="w-96 pt-40">
      <button data-testid="before-console">before</button>
      <LpConsoleInput :complete="complete" @submit="(c) => sent.push(c)" />
      <button data-testid="after-console">after</button>
      <output data-testid="sent">{{ sent.join("|") }}</output>
    </section>

    <section v-if="show('range')">
      <button data-testid="before-range">before</button>
      <LpFormField label="Window"><LpDateRangePicker v-model="range" time /></LpFormField>
      <button data-testid="after-range">after</button>
      <output data-testid="range">{{ range ? `${range.start}|${range.end}` : "" }}</output>
    </section>

    <section v-if="show('rating')">
      <button data-testid="before-rating">before</button>
      <LpRating v-model="score" label="Score" />
      <LpRating v-model="half" half label="Half" />
      <button data-testid="after-rating">after</button>
      <output data-testid="score">{{ score }}</output>
      <output data-testid="half">{{ half }}</output>
    </section>

    <section v-if="show('liquid')">
      <button data-testid="before-liquid">before</button>
      <LpLiquidToggle v-model="live" label="Go live" />
      <button data-testid="after-liquid">after</button>
      <output data-testid="live">{{ live }}</output>
    </section>

    <section v-if="show('wheel')" class="w-24">
      <button data-testid="before-wheel">before</button>
      <LpWheelPicker v-model="hour" :options="hours" label="Hour" />
      <button data-testid="after-wheel">after</button>
      <output data-testid="hour">{{ hour }}</output>
    </section>

    <section v-if="show('signature')" class="w-96">
      <button data-testid="before-signature">before</button>
      <LpSignaturePad v-model="signature" />
      <button data-testid="after-signature">after</button>
      <output data-testid="signature">{{ signature ? "signed" : "empty" }}</output>
    </section>

    <section v-if="show('slide')">
      <button data-testid="before-slide">before</button>
      <LpSlideConfirm :reset-after="0" @confirm="slid.push('confirm')">Slide to wipe</LpSlideConfirm>
      <button data-testid="after-slide">after</button>
      <output data-testid="slid">{{ slid.join(",") }}</output>
    </section>

    <section v-if="show('password')" class="w-72">
      <button data-testid="before-password">before</button>
      <LpPasswordInput v-model="password" aria-label="Password" />
      <LpPasswordStrength :value="password" checklist />
      <button data-testid="after-password">after</button>
    </section>

    <section v-if="show('ghost')" class="w-72">
      <button data-testid="before-ghost">before</button>
      <LpGhostInput v-model="query" :suggest="suggest" :debounce="20" aria-label="Query" />
      <button data-testid="after-ghost">after</button>
      <output data-testid="query">{{ query }}</output>
    </section>

    <section v-if="show('chat')" class="w-96">
      <button data-testid="before-chat">before</button>
      <LpChatComposer v-model="draft" v-model:files="files" @send="(d) => messages.push(`${d.text}#${d.files.length}`)" />
      <button data-testid="after-chat">after</button>
      <output data-testid="messages">{{ messages.join("|") }}</output>
      <output data-testid="files">{{ files.map((f) => f.name).join(",") }}</output>
    </section>
  </div>
</template>

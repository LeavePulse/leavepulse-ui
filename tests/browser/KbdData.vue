<script setup lang="ts">
/*
 * Keyboard audit, data & overlays group: every component with its right-click
 * menu wired, each between a "pre-" and a "post-" button so a test can Tab in
 * from a known place and prove it can Tab out again. Whatever a component
 * reports lands in the `log` line.
 */
import { ref } from "vue"
import {
  LpAccordion,
  LpApp,
  LpAvatarGroup,
  LpBanner,
  LpBarList,
  LpButton,
  LpCarousel,
  LpCategoryBar,
  LpChecklist,
  LpDiff,
  LpEventCalendar,
  LpHeatmap,
  LpImageCompare,
  LpJsonView,
  LpMorphCard,
  LpPullToRefresh,
  LpReactions,
  LpSortableList,
  LpSplitPane,
  LpSwipeDeck,
  LpTimeline,
  LpUploadList,
  useOverlay,
  useToast,
  useUploadQueue,
  type CalendarEvent,
  type Reaction,
} from "../../src"
import OverlayRename from "./OverlayRename.vue"

const log = ref("")
const say = (s: string) => () => (log.value = s)

/* Timeline */
const timeline = [
  { id: 1, title: "Deployed", time: "March 4", tone: "success" },
  { id: 2, title: "Created", time: "March 3" },
]

/* Bar list */
const bars = [{ name: "Small", value: 1 }, { name: "Big", value: 10 }, { name: "Mid", value: 5 }]

/* Event calendar */
const month = ref(new Date(2026, 10, 1))
const events: CalendarEvent[] = [
  { id: 1, title: "Restart", start: new Date(2026, 10, 3), tone: "brand" },
  { id: 2, title: "Wipe", start: new Date(2026, 10, 3), tone: "danger" },
  { id: 3, title: "Backup", start: new Date(2026, 10, 3) },
  { id: 4, title: "Extra", start: new Date(2026, 10, 3) },
  { id: 5, title: "Maintenance", start: new Date(2026, 10, 10), tone: "warning" },
]

/* Diff */
const before = Array.from({ length: 20 }, (_, i) => `line ${i}`).join("\n")
const after = before.replace("line 2\n", "line 2 changed\n").replace("line 17", "line 17 changed")

/* Uploads: "slow…" never ends, "bad…" fails at once. */
const queue = useUploadQueue({
  concurrency: 2,
  upload: (file, { signal, progress }) =>
    new Promise((resolve, reject) => {
      if (file.name.startsWith("bad")) return setTimeout(() => reject(new Error("Disk full")), 30)
      if (!file.name.startsWith("slow")) {
        progress(file.size)
        return setTimeout(() => resolve("ok"), 30)
      }
      signal.addEventListener("abort", () => reject(new Error("aborted")))
    }),
})
const addFiles = () => queue.add([new File(["x".repeat(1000)], "slow.dat"), new File(["x".repeat(1000)], "bad.jar")])

/* Carousel */
const slide = ref(0)

/* Checklist */
const steps = [
  { id: "a", label: "Create a server" },
  { id: "b", label: "Connect a domain" },
  { id: "c", label: "First deploy", auto: true },
]
const doneSteps = ref<string[]>([])

/* Swipe deck */
const cards = ["Alpha", "Beta", "Gamma"]
const decided = ref<string[]>([])

/* Pull to refresh */
const refreshed = ref(0)
const reload = () => new Promise<void>((done) => setTimeout(() => { refreshed.value++; done() }, 300))

/* Sortable + split */
const order = ref(["Build", "Test", "Deploy", "Notify"])
const split = ref(40)

/* Image compare */
const compare = ref(0.5)

/* Avatars */
const people = ["Ada Lovelace", "Alan Turing", "Grace Hopper", "Linus T", "Margaret H", "Ken T"].map((name) => ({ name, menu: [{ label: `Message ${name}`, onSelect: () => (log.value = `message ${name}`) }] }))

/* Reactions */
const reactions = ref<Reaction[]>([{ emoji: "👍", count: 2, people: ["Ada", "Alan"] }, { emoji: "🎉", count: 1, mine: true }])
function react(emoji: string, on: boolean) {
  const found = reactions.value.find((r) => r.emoji === emoji)
  if (found) {
    found.count += on ? 1 : -1
    found.mine = on
    reactions.value = reactions.value.filter((r) => r.count > 0)
  } else reactions.value = [...reactions.value, { emoji, count: 1, mine: true }]
}

/* Banner */
const bannerOpen = ref(true)

/* Overlay */
const rename = useOverlay().create<{ name: string }, string>(OverlayRename)
const renamed = ref("")
async function ask() {
  const answer = await rename.open({ name: "survival" })
  renamed.value = answer === undefined ? "(dismissed)" : answer
}

/* Toasts */
const toast = useToast()
function showToast() {
  toast.success("Saved", { title: "Done", duration: 60_000, actions: [{ label: "Undo", onClick: () => { log.value = "undo" } }] })
}

/* Accordion */
const accOpen = ref<string[]>([])
const accItems = [
  { value: "a", title: "Alpha" },
  { value: "b", title: "Beta" },
  { value: "c", title: "Gamma" },
]
</script>

<template>
  <LpApp>
    <div class="flex w-[44rem] flex-col items-start gap-4 p-6">
      <p data-testid="log">{{ log }}</p>

      <button data-testid="pre-timeline">pre timeline</button>
      <LpTimeline :items="timeline" :item-menu="(it) => [{ label: `Open ${it.title}`, onSelect: say(`open ${it.title}`) }]" data-testid="timeline" />
      <button data-testid="post-timeline">post timeline</button>

      <button data-testid="pre-bars">pre bars</button>
      <LpBarList :items="bars" :limit="2" class="w-96" :item-menu="(it) => [{ label: `Inspect ${it.name}`, onSelect: say(`inspect ${it.name}`) }]" @select="(i) => (log = `bar ${i.name}`)" />
      <button data-testid="post-bars">post bars</button>

      <button data-testid="pre-category">pre category</button>
      <LpCategoryBar :value="17" :bands="[{ to: 12, tone: 'danger', label: 'lagging' }, { to: 18, tone: 'warning', label: 'strained' }, { to: 20, tone: 'success', label: 'healthy' }]" label="TPS" class="w-80" />
      <button data-testid="post-category">post category</button>

      <button data-testid="pre-heatmap">pre heatmap</button>
      <LpHeatmap :rows="['Mon', 'Tue']" :columns="['00', '01', '02']" :values="[[0, 5, 10], [null, 2, 8]]" caption="Players by hour" data-testid="heatmap" />
      <button data-testid="post-heatmap">post heatmap</button>

      <button data-testid="pre-calendar">pre calendar</button>
      <LpEventCalendar
        v-model:month="month"
        :events="events"
        :max-per-day="3"
        :event-menu="(e) => [{ label: `Edit ${e.title}`, onSelect: say(`edit ${e.title}`) }]"
        :day-menu="(d) => [{ label: `Add on ${d.getDate()}`, onSelect: say(`add ${d.getDate()}`) }]"
        @select="(e) => (log = `event ${e.title}`)"
        @select-day="(d) => (log = `day ${d.getDate()}`)"
      />
      <p data-testid="month">{{ month.getMonth() }}</p>
      <button data-testid="post-calendar">post calendar</button>

      <button data-testid="pre-json">pre json</button>
      <LpJsonView :value="{ a: 1, list: [{ name: 'x' }], b: true }" :expand-depth="1" class="w-96" @copy="(p) => (log = `copy ${p}`)" />
      <button data-testid="post-json">post json</button>

      <button data-testid="pre-diff">pre diff</button>
      <LpDiff :before="before" :after="after" title="cfg" toggle :context="1" class="w-[36rem]" />
      <button data-testid="post-diff">post diff</button>

      <button data-testid="pre-upload" @click="addFiles">pre upload (adds files)</button>
      <LpUploadList :items="queue.items" class="w-96" @cancel="queue.cancel" @retry="queue.retry" @remove="queue.remove" />
      <button data-testid="post-upload">post upload</button>

      <button data-testid="pre-carousel">pre carousel</button>
      <LpCarousel v-model="slide" :items="['One', 'Two', 'Three', 'Four', 'Five']" :per-view="2" label="Numbers" class="w-[32rem]">
        <template #default="{ item }"><div class="grid h-24 place-items-center rounded-card bg-surface-raised">{{ item }}</div></template>
      </LpCarousel>
      <p data-testid="slide">{{ slide }}</p>
      <button data-testid="post-carousel">post carousel</button>

      <button data-testid="pre-checklist">pre checklist</button>
      <LpChecklist v-model="doneSteps" :items="steps" title="Get started" class="w-80" />
      <p data-testid="done-steps">{{ doneSteps.join(",") }}</p>
      <button data-testid="post-checklist">post checklist</button>

      <button data-testid="pre-deck">pre deck</button>
      <LpSwipeDeck :items="cards" :item-label="(c) => c" class="w-72" @swipe="(c, d) => decided.push(`${c}:${d}`)">
        <template #default="{ item }"><div class="grid h-40 place-items-center text-lg">{{ item }}</div></template>
      </LpSwipeDeck>
      <p data-testid="decided">{{ decided.join(",") }}</p>
      <button data-testid="post-deck">post deck</button>

      <button data-testid="pre-ptr">pre ptr</button>
      <LpPullToRefresh :refresh="reload" :button="true" class="h-48 w-72 rounded-card border border-line" data-testid="ptr">
        <p v-for="n in 20" :key="n" class="px-3 py-1 text-sm">Row {{ n }}</p>
      </LpPullToRefresh>
      <p data-testid="refreshed">{{ refreshed }}</p>
      <button data-testid="post-ptr">post ptr</button>

      <button data-testid="pre-sortable">pre sortable</button>
      <div class="w-72">
        <LpSortableList v-model="order" :item-label="(s) => s">
          <template #default="{ item }"><span>{{ item }}</span></template>
        </LpSortableList>
      </div>
      <p data-testid="order">{{ order.join(",") }}</p>
      <button data-testid="post-sortable">post sortable</button>

      <button data-testid="pre-split">pre split</button>
      <LpSplitPane v-model="split" :min="20" :max="80" collapsible class="h-40 w-[600px] border border-line">
        <template #start><div class="p-2">Left</div></template>
        <template #end><div class="p-2">Right</div></template>
      </LpSplitPane>
      <p data-testid="split">{{ split }}</p>
      <button data-testid="post-split">post split</button>

      <button data-testid="pre-compare">pre compare</button>
      <LpImageCompare v-model="compare" class="h-40 w-80">
        <template #before><div class="size-full bg-danger" /></template>
        <template #after><div class="size-full bg-brand" /></template>
      </LpImageCompare>
      <p data-testid="compare">{{ compare.toFixed(2) }}</p>
      <button data-testid="post-compare">post compare</button>

      <button data-testid="pre-avatars">pre avatars</button>
      <LpAvatarGroup :items="people" :max="3" />
      <button data-testid="post-avatars">post avatars</button>

      <button data-testid="pre-reactions">pre reactions</button>
      <LpReactions :items="reactions" @toggle="react" />
      <p data-testid="reactions">{{ reactions.map((r) => `${r.emoji}${r.count}${r.mine ? '*' : ''}`).join(" ") }}</p>
      <button data-testid="post-reactions">post reactions</button>

      <button data-testid="pre-banner">pre banner</button>
      <LpBanner title="Maintenance" dismissible class="w-96" @dismiss="bannerOpen = false" />
      <p data-testid="banner">{{ bannerOpen }}</p>
      <button data-testid="post-banner">post banner</button>

      <button data-testid="pre-overlay">pre overlay</button>
      <LpButton :feedback="false" data-testid="overlay-open" @click="ask">Rename server</LpButton>
      <p data-testid="renamed">{{ renamed }}</p>

      <button data-testid="pre-morph">pre morph</button>
      <LpMorphCard title="Server details" class="w-80"><template #card>Open server</template><p>Details body</p><button data-testid="morph-inner">Inner action</button></LpMorphCard>
      <button data-testid="post-morph">post morph</button>

      <button data-testid="toast-show" @click="showToast">Show toast</button>

      <button data-testid="pre-accordion">pre accordion</button>
      <LpAccordion v-model="accOpen" :items="accItems" multiple class="w-80">
        <template #default="{ item }">Body of {{ item.title }}</template>
      </LpAccordion>
      <p data-testid="acc-open">{{ accOpen.join(",") }}</p>
      <button data-testid="post-accordion">post accordion</button>
    </div>
  </LpApp>
</template>

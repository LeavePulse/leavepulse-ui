<script setup lang="ts">
import Prose from "../Prose.vue"
import { afterLeadText, lead as firstSentence, plain } from "../prose"
import { computed, ref, watch } from "vue"
import { LpButton, LpCodeBlock, LpDisclosure, LpIcon, LpSegmented, LpTableOfContents } from "../../src"
import ApiTables from "./ApiTables.vue"
import CodeEditor from "./CodeEditor.vue"
import LivePreview from "./LivePreview.vue"
import { meta } from "./meta"
import PropsPlayground from "./PropsPlayground.vue"
import { registry, sectionOf, type ComponentEntry } from "./registry"
import { href, navigate } from "./router"

const props = defineProps<{ entry: ComponentEntry }>()

const code = ref(props.entry.template)
const scopeState = ref(props.entry.state?.() ?? {})

const section = computed(() => sectionOf.get(props.entry.id))
const related = computed(() => props.entry.related
  ? props.entry.related.map(link => ({ ...link, entry: registry.find(entry => entry.id === link.id) }))
  : registry.filter(entry => entry.related?.some(link => link.id === props.entry.id))
    .map(entry => ({ id: entry.id, entry, description: entry.description })))

// The kit components this entry is about: the ones in its scope that have API
// data. The one whose name matches the entry leads; the rest follow.
const documented = computed(() => {
  const key = props.entry.id.replace(/-/g, "").toLowerCase()
  const names = Object.keys(props.entry.components).filter((n) => n in meta)
  const lead = names.find((n) => n.slice(2).toLowerCase() === key) ?? names.find((n) => n.slice(2).toLowerCase().startsWith(key))
  return lead ? [lead, ...names.filter((n) => n !== lead)] : names
})
const apiOf = ref("")

watch(
  () => props.entry.id,
  () => {
    code.value = props.entry.template
    scopeState.value = props.entry.state?.() ?? {}
    apiOf.value = documented.value[0] ?? ""
  },
  { immediate: true },
)

const lead = computed(() => documented.value[0])
const importLine = computed(() => {
  const byModule = new Map<string, string[]>()
  for (const name of documented.value.slice(0, 4)) {
    const module = meta[name]?.module ?? "@leavepulse/ui"
    byModule.set(module, [...(byModule.get(module) ?? []), name])
  }
  return [...byModule.entries()].map(([module, names]) => `import { ${names.join(", ")} } from "${module}"`).join("\n")
})

/*
 * The stage is the knobs playground when the page is about one component; a
 * comparison page leads with its example. A page with only its own component
 * in scope is about that one, even when it links others (Textarea pointing to
 * RichEditor for pictures in the text): it keeps its knobs.
 */
const staged = computed(() => !!lead.value && props.entry.stage !== "none" && (!props.entry.related || props.entry.stage === "context" || documented.value.length === 1))
const leadLine = computed(() => firstSentence(props.entry.description))
const restOfDescription = computed(() => afterLeadText(props.entry.description))

const neighbours = computed(() => {
  const list = section.value?.entries ?? []
  const i = list.findIndex((e) => e.id === props.entry.id)
  return { prev: list[i - 1], next: list[i + 1] }
})

/*
 * The page in reading order: the real example first, then what it does, the
 * knobs to try it with, the API, and its neighbours. The rail beside it on a
 * wide screen follows these.
 */
const toc = computed(() => [
  { id: "example", text: "Example" },
  ...(restOfDescription.value ? [{ id: "behaviour", text: "How it behaves" }] : []),
  ...(staged.value ? [{ id: "try", text: "Try the props" }] : []),
  ...(documented.value.length ? [{ id: "api", text: "API" }] : []),
  ...(related.value.length ? [{ id: "related", text: props.entry.related ? "When to use each" : "Goes well with" }] : []),
])

function go(e: MouseEvent, id: string) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
  e.preventDefault()
  navigate({ kind: "component", id })
}
</script>

<template>
  <div class="mx-auto grid w-full max-w-7xl min-w-0 gap-10 px-4 py-8 sm:px-8 sm:py-12 xl:grid-cols-[minmax(0,1fr)_11rem]">
    <article class="flex min-w-0 flex-col gap-12">
      <!-- What it is in a line, and how to bring it in. -->
      <header class="flex max-w-3xl flex-col gap-3">
        <h1 class="text-4xl font-semibold tracking-[-0.03em] text-ink sm:text-5xl">{{ entry.name }}</h1>
        <p class="text-lg leading-relaxed text-muted-strong">{{ leadLine }}</p>
        <LpCodeBlock v-if="importLine" :model-value="importLine" lang="ts" copyable class="mt-1 max-w-full self-start" />
      </header>

      <!-- The example as an app would use it leads: it shows the most at once. Its code folds under it. -->
      <section id="example" aria-labelledby="example-title" class="flex scroll-mt-24 flex-col gap-3">
        <h2 id="example-title" class="sr-only">Example</h2>
        <LivePreview :key="entry.id" :template="code" :components="entry.components" :state="scopeState" />
        <LpDisclosure label="Code" icon="lucide:code" :ui="{ body: 'p-0' }">
          <CodeEditor v-model="code" />
        </LpDisclosure>
      </section>

      <section v-if="restOfDescription" id="behaviour" class="flex scroll-mt-24 flex-col gap-3">
        <h2 class="text-xl font-semibold tracking-tight text-ink">How it behaves</h2>
        <Prose :text="restOfDescription" class="max-w-3xl" />
      </section>

      <!-- One component on its own, every switch it has beside it. -->
      <section v-if="staged" id="try" class="flex scroll-mt-24 flex-col gap-3">
        <h2 class="text-xl font-semibold tracking-tight text-ink">Try the props</h2>
        <PropsPlayground
          :key="lead"
          :name="lead!"
          :component="entry.components[lead!]!"
          :meta="meta[lead!]!.props"
          :slots="meta[lead!]!.slots.map((s) => s.name)"
          :entry="entry"
        />
      </section>

      <section v-if="documented.length" id="api" class="flex scroll-mt-24 flex-col gap-3">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="text-xl font-semibold tracking-tight text-ink">API</h2>
          <LpSegmented
            v-if="documented.length > 1"
            v-model="apiOf"
            size="sm"
            :options="documented.map((n) => ({ value: n, label: n }))"
          />
        </div>
        <ApiTables :name="apiOf || documented[0]!" />
      </section>

      <nav v-if="related.length" id="related" :aria-label="entry.related ? 'When to use each component' : 'Compare and compose'" class="flex scroll-mt-24 flex-col gap-3">
        <h2 class="text-xl font-semibold tracking-tight text-ink">{{ entry.related ? 'When to use each' : 'Goes well with' }}</h2>
        <div class="grid gap-2 sm:grid-cols-2">
          <a v-for="link in related" :key="link.id" :href="href({ kind: 'component', id: link.id })"
            class="flex min-w-0 flex-col gap-0.5 rounded-control bg-surface-soft px-4 py-3 outline-none transition-colors duration-[var(--duration-fast)] hover:bg-ink/[0.06] focus-visible:ring-2 focus-visible:ring-ring"
            @click="go($event, link.id)">
            <span class="text-sm font-medium text-ink">{{ link.entry?.name ?? link.id }}</span>
            <span class="line-clamp-2 text-xs leading-relaxed text-muted">{{ plain(link.description ?? "") }}</span>
          </a>
        </div>
      </nav>

      <nav v-if="neighbours.prev || neighbours.next" class="grid grid-cols-2 gap-3 border-t border-line pt-8">
        <a
          v-if="neighbours.prev"
          :href="href({ kind: 'component', id: neighbours.prev.id })"
          class="group flex flex-col gap-1 rounded-card bg-surface-soft p-4 outline-none transition-colors duration-[var(--duration-fast)] hover:bg-ink/[0.06] focus-visible:ring-2 focus-visible:ring-ring"
          @click="go($event, neighbours.prev.id)"
        >
          <span class="flex items-center gap-1 text-xs text-muted"><LpIcon name="lucide:arrow-left" :size="12" />Previous</span>
          <span class="font-medium text-ink">{{ neighbours.prev.name }}</span>
        </a>
        <span v-else />
        <a
          v-if="neighbours.next"
          :href="href({ kind: 'component', id: neighbours.next.id })"
          class="group flex flex-col items-end gap-1 rounded-card bg-surface-soft p-4 text-right outline-none transition-colors duration-[var(--duration-fast)] hover:bg-ink/[0.06] focus-visible:ring-2 focus-visible:ring-ring"
          @click="go($event, neighbours.next.id)"
        >
          <span class="flex items-center gap-1 text-xs text-muted">Next<LpIcon name="lucide:arrow-right" :size="12" /></span>
          <span class="font-medium text-ink">{{ neighbours.next.name }}</span>
        </a>
      </nav>
      <LpButton v-else variant="ghost" class="self-start" @click="navigate({ kind: 'home' })">Back to the overview</LpButton>
    </article>

    <!-- On a wide screen, where the reader is on a long page. -->
    <aside class="hidden xl:block">
      <LpTableOfContents :key="entry.id" :links="toc" title="On this page" :hover-follow="false" class="sticky top-24" />
    </aside>
  </div>
</template>

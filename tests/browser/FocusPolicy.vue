<script setup lang="ts">
import { defineComponent, h, onMounted, ref } from "vue"
import { LpButton, LpCommandPalette, LpDisclosure, LpConfirmHost, LpDrawer, LpInput, LpModal, LpSelect, LpTextarea, confirm, provideLpConfig, softLook } from "../../src"
import { pixelLook } from "../../src/look-pixel"

const params = new URLSearchParams(location.search)
const look = params.get("look")
if (look === "soft") provideLpConfig({ look: softLook })
if (look === "pixel") provideLpConfig({ look: pixelLook })

const log = ref<string[]>([])
const say = (line: string) => log.value.push(line)

async function ask(options: Parameters<typeof confirm>[0], name: string) {
  say(`${name}:${await confirm(options)}`)
}

const create = ref(false)
const createName = ref("")
const createNote = ref("")
const edit = ref(false)
const editName = ref("Alpha")
const sheet = ref(false)
const sheetName = ref("")

type Task = { id: number; title: string; text: string }
const task = ref<Task | null>(null)
const openTask = () => (task.value = { id: 7, title: "Write the report", text: "What was done, with screenshots." })

const palette = ref(false)
const commands = [{ id: "one", label: "First command", run: () => say("ran") }]

/* Content that swaps its placeholder for something taller a moment after it mounts, like a lazy code block. */
const LateBody = defineComponent({
  setup() {
    const loaded = ref(false)
    onMounted(() => setTimeout(() => (loaded.value = true), 120))
    return () => h("div", { "data-test-late": "" }, loaded.value ? h("div", { style: "height: 320px" }, "Loaded code") : h("div", { style: "height: 40px" }, "Loading…"))
  },
})

const pick = ref<string>()
const options = [
  { value: "a", label: "Alpha" },
  { value: "b", label: "Beta" },
  { value: "c", label: "Gamma" },
]
</script>

<template>
  <main class="flex flex-col items-start gap-3 p-6">
    <LpConfirmHost />
    <LpButton data-test="ask" @click="ask({ title: 'Archive the board?' }, 'plain')">Ask</LpButton>
    <LpButton data-test="ask-typed" @click="ask({ title: 'Delete the repo?', danger: true, requireText: 'delete me' }, 'typed')">Ask typed</LpButton>
    <LpButton data-test="ask-hold" @click="ask({ title: 'Wipe everything?', danger: true, hold: true }, 'hold')">Ask hold</LpButton>
    <LpButton data-test="create" @click="create = true">Create</LpButton>
    <LpButton data-test="edit" @click="edit = true">Edit</LpButton>
    <LpButton data-test="view" @click="openTask">View</LpButton>
    <LpButton data-test="sheet" @click="sheet = true">Sheet</LpButton>
    <LpButton data-test="palette" @click="palette = true">Palette</LpButton>
    <div class="w-72" data-test-select>
      <LpSelect v-model="pick" :options="options" searchable aria-label="Letter" />
    </div>
    <div class="w-96" data-test-disclosure>
      <LpDisclosure label="Code">
        <LateBody />
      </LpDisclosure>
    </div>
    <output data-testid="log">{{ log.join(",") }}</output>

    <LpModal v-model:open="create" title="New board" :drawer-below="params.has('drawer') ? 4000 : undefined">
      <div class="flex flex-col gap-3">
        <LpInput v-model="createName" label="Name" />
        <LpTextarea v-model="createNote" label="Note" />
      </div>
      <template #footer="{ close }">
        <LpButton variant="ghost" @click="close">Cancel</LpButton>
        <LpButton @click="say(`created:${createName}|${createNote}`); create = false">Create board</LpButton>
      </template>
    </LpModal>

    <LpModal v-model:open="edit" title="Board settings">
      <LpInput v-model="editName" label="Name" />
      <template #footer="{ close }">
        <LpButton variant="ghost" @click="close">Cancel</LpButton>
        <LpButton @click="say(`saved:${editName}`); edit = false">Save</LpButton>
      </template>
    </LpModal>

    <!-- A view whose data the app clears in the same tick it closes it. -->
    <LpModal
      :open="!!task"
      :title="task ? `#${task.id} · ${task.title}` : ''"
      size="2xl"
      :drawer-below="params.has('drawer') ? 4000 : undefined"
      data-test-view
      @update:open="(v: boolean) => { if (!v) task = null }"
    >
      <div v-if="task" class="flex flex-col gap-3">
        <p>{{ task.text }}</p>
        <button type="button" data-test-thumb class="h-24 w-40 rounded-control bg-surface-soft">Screenshot</button>
      </div>
      <template #footer>
        <LpButton variant="ghost" data-test-close-footer @click="task = null">Close</LpButton>
        <LpButton v-if="task" @click="say('taken')">Take</LpButton>
      </template>
    </LpModal>

    <LpDrawer v-model:open="sheet" title="New sheet">
      <LpInput v-model="sheetName" label="Sheet name" />
      <template #footer>
        <LpButton variant="ghost" @click="sheet = false">Cancel</LpButton>
        <LpButton @click="say(`sheet:${sheetName}`); sheet = false">Add sheet</LpButton>
      </template>
    </LpDrawer>
    <LpCommandPalette v-model:open="palette" :commands="commands" />
  </main>
</template>

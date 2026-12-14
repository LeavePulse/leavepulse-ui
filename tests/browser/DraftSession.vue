<script setup lang="ts">
import { reactive, ref } from "vue"
import { LpButton, LpDrawer, LpInput, LpModal, useDraftPeek, useFormDraft } from "../../src"

const record = reactive({ version: 1, name: "Ada" })
const form = ref({ name: record.name, secret: "" })
const open = ref(false)
const draft = useFormDraft({ key: () => open.value && "draft-session:profile", source: form, omit: ["secret"] })
const peek = useDraftPeek("draft-session:profile")

function edit() {
  form.value = { name: record.name, secret: "" }
  open.value = true
  draft.start(record.version)
}
function save() {
  record.name = form.value.name
  record.version++
  draft.clear(record.version)
  open.value = false
}

const sheet = ref(false)
const note = ref({ text: "" })
const noteDraft = useFormDraft({ key: () => sheet.value && "draft-session:note", source: note, auto: true })
</script>

<template>
  <main class="flex flex-col items-start gap-3 p-6">
    <button type="button" @click="edit">Edit</button>
    <button type="button" @click="record.version++">Bump</button>
    <button type="button" @click="sheet = true">Note</button>
    <p data-testid="record">{{ record.name }} v{{ record.version }}</p>
    <p data-testid="peek">{{ peek.exists.value ? "waiting" : "none" }}</p>
    <LpModal v-model:open="open" title="Profile" :draft="draft">
      <LpInput v-model="form.name" aria-label="Name" />
      <LpInput v-model="form.secret" aria-label="Secret" />
      <template #footer="{ close }">
        <LpButton variant="ghost" @click="close">Cancel</LpButton>
        <LpButton @click="save">Save</LpButton>
      </template>
    </LpModal>
    <LpDrawer v-model:open="sheet" title="Note" :draft="noteDraft">
      <LpInput v-model="note.text" aria-label="Note text" />
    </LpDrawer>
  </main>
</template>

import { reactive, ref } from "vue"
import { LpBadge, LpButton, LpDraftNotice, LpInput, LpModal, LpPasswordInput, useDraftPeek, useFormDraft } from "../../../../src"
import type { EntryDef } from "../shared"

const KEY = "lp.preview.draft:profile"

export default {
  name: "DraftNotice",
  description:
    "Unfinished forms that come back. `useFormDraft({ key, source })` runs the session: `start(version)` when the form holds its starting values, and a draft begun from the same version is put back by itself (a quiet line with \"Reset draft\"), one from another version is offered (Restore / Discard) and nothing is written over it until answered. `drop()` undoes a restore back to the snapshot from `start()`, `clear()` after a save takes the saved form as the new start, and a form edited back to where it started leaves no draft. `omit` keeps secrets out of storage. LpModal and LpDrawer draw the notice themselves with `:draft`. `useDraftPeek(key)` sees a waiting draft without mounting the form, and `lpConfig({ drafts: { storage } })` keeps drafts in the app's own store too (debounced, local first, retried when offline, the fresher copy wins, a copy changed on another device is offered). Type in the dialog, close it, open it again; then press \"Someone else saved\" and open it once more.",
  related: [{ id: "use-form", description: "Form state; its `dirty` is what the bare `useFormDraft({ value, dirty })` asks for." }],
  components: { LpBadge, LpButton, LpDraftNotice, LpInput, LpModal, LpPasswordInput },
  state: () => {
    const record = reactive({ version: 1, name: "Ada Lovelace", role: "Editor" })
    const form = ref({ name: record.name, role: record.role, password: "" })
    const open = ref(false)
    const draft = useFormDraft({
      key: () => open.value && KEY,
      source: form,
      omit: ["password"],
      label: () => `Profile of ${record.name}`,
    })
    const s: any = reactive({ open, form, draft, record, peek: useDraftPeek(KEY) })
    s.edit = () => {
      form.value = { name: record.name, role: record.role, password: "" }
      open.value = true
      draft.start(record.version)
    }
    s.save = () => {
      record.name = form.value.name
      record.role = form.value.role
      record.version++
      draft.clear(record.version)
      open.value = false
    }
    s.elsewhere = () => {
      record.role = record.role === "Editor" ? "Owner" : "Editor"
      record.version++
    }
    return s
  },
  template: `<div class="flex min-h-[32rem] flex-col items-start justify-center gap-3">
  <div class="flex items-center gap-2">
    <LpButton icon="lucide:pencil" @click="edit">Edit profile</LpButton>
    <LpButton variant="ghost" @click="elsewhere">Someone else saved</LpButton>
    <LpBadge v-if="peek.exists" tone="info">Draft waiting</LpBadge>
  </div>
  <p class="text-xs text-muted">{{ record.name }} · {{ record.role }} · version {{ record.version }}</p>
  <LpModal v-model:open="open" title="Edit profile" :draft="draft">
    <div class="flex flex-col gap-3">
      <LpInput v-model="form.name" label="Name" />
      <LpInput v-model="form.role" label="Role" />
      <LpPasswordInput v-model="form.password" label="New password" hint="Never kept in a draft." />
    </div>
    <template #footer="{ close }">
      <LpButton variant="ghost" @click="close">Cancel</LpButton>
      <LpButton @click="save">Save</LpButton>
    </template>
  </LpModal>
</div>`,
  thumbState: false,
  thumb: `<div class="flex w-72 flex-col gap-2">
  <LpDraftNotice :draft="{ state: 'offered', savedAt: new Date(Date.now() - 300000).toISOString(), restore() {}, drop() {} }" />
  <LpDraftNotice :draft="{ state: 'restored', savedAt: new Date(Date.now() - 3600000).toISOString(), restore() {}, drop() {} }" />
</div>`,
} satisfies EntryDef

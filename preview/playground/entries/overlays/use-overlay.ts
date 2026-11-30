import { defineComponent, reactive, ref } from "vue"
import { LpButton, LpInput, LpModal, useOverlay } from "../../../../src"
import type { EntryDef } from "../shared"

/* The app's own dialog: an LpModal that answers with `close`. */
const RenameModal = defineComponent({
  components: { LpButton, LpInput, LpModal },
  props: { open: Boolean, name: { type: String, default: "" } },
  emits: ["update:open", "close"],
  setup(props) {
    return { draft: ref(props.name) }
  },
  template: `<LpModal :open="open" title="Rename server" @update:open="$emit('update:open', $event)">
  <LpInput v-model="draft" label="Name" />
  <template #footer>
    <LpButton variant="ghost" :feedback="false" @click="$emit('update:open', false)">Cancel</LpButton>
    <LpButton :feedback="false" @click="$emit('close', draft)">Save</LpButton>
  </template>
</LpModal>`,
})

export default {
  name: "useOverlay",
  description:
    "Open a modal, a drawer or any overlay component from code and await its answer, the way `confirm()` works for a yes/no.\n\n```ts\nconst rename = useOverlay().create(RenameModal)\nconst name = await rename.open({ name: server.name })   // undefined when dismissed\n```\n\n- The component is the app's own (an LpModal or LpDrawer inside). It gets an `open` prop and emits `update:open` when it closes itself; emitting `close` with a value resolves `open()` with it.\n- `patch(props)` while open, `close(value)` from outside, `isOpen`; `useOverlay().closeAll()`. `destroyOnClose: false` keeps its state between opens.\n- Rendered by one `<LpOverlayHost />` near the root; `<LpApp>` mounts it along with the toaster, confirm host and tooltip provider.",
  components: { LpButton },
  state: () => {
    const rename = useOverlay().create<{ name: string }, string>(RenameModal)
    const s = reactive({
      name: "survival-01",
      ask: async () => {
        const answer = await rename.open({ name: s.name })
        if (answer) s.name = answer
      },
    })
    return s
  },
  template: `<div class="flex items-center gap-3">
  <span class="font-mono text-sm">{{ name }}</span>
  <LpButton size="sm" variant="outline" :feedback="false" @click="ask">Rename…</LpButton>
</div>`,
  thumbState: false,
  thumb: `<div class="w-56 rounded-card border border-line bg-surface-raised p-3 text-xs shadow-panel">
  <p class="font-semibold">Rename server</p>
  <div class="mt-2 rounded-control border border-line px-2 py-1.5">survival-01</div>
  <p class="mt-2 font-mono text-[10px] text-muted">await rename.open()</p>
</div>`,
} satisfies EntryDef

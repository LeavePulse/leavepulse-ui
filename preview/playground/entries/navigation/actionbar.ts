import { reactive } from "vue"
import { LpActionBar, LpButton, LpIcon } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "ActionBar",
  description:
    "A bar that rises from the bottom of the viewport to ask for ONE decision and stays until something resolves it: unsaved changes, a cookie notice, a bulk action on a selection.\n\n- Not a dialog (the page stays usable behind it, no focus trap) and not a toast (it does not leave on a timer).\n- Teleported to the body, so it pins to the viewport wherever it is declared.\n- The last action is the primary one automatically, and several open at once stack instead of covering each other.\n- Actions take LpButton's `action` (the button spins while it runs and a failure becomes an error toast) and `hotkey`: \"Save changes\" below is Ctrl+S while the bar is open.",
  components: { LpActionBar, LpButton, LpIcon },
  state: () => reactive({ dirty: false, cookies: false, selection: false }),
  template: `<div class="flex flex-wrap gap-2">
  <LpButton variant="outline" size="sm" @click="dirty = true">Unsaved changes</LpButton>
  <LpButton variant="outline" size="sm" @click="cookies = true">Cookie notice (full width)</LpButton>
  <LpButton variant="outline" size="sm" @click="selection = true">Bulk action (danger)</LpButton>

  <LpActionBar
    v-model:open="dirty"
    icon="lucide:pencil-line"
    title="You have unsaved changes"
    description="Leaving this page will discard them."
    :actions="[
      { label: 'Discard', onClick: () => { dirty = false } },
      { label: 'Save changes', icon: 'lucide:check', hotkey: 'Ctrl+S', action: async () => {
          await new Promise(r => setTimeout(r, 900))
          dirty = false
        } },
    ]"
  />

  <LpActionBar
    v-model:open="cookies"
    width="full"
    icon="lucide:cookie"
    title="We use cookies"
    description="Only what the site needs to work, plus analytics if you allow them."
    dismissible
    :actions="[
      { label: 'Essential only', onClick: () => { cookies = false } },
      { label: 'Allow all', onClick: () => { cookies = false } },
    ]"
  />

  <LpActionBar
    v-model:open="selection"
    variant="danger"
    icon="lucide:trash-2"
    title="3 rows selected"
    :actions="[
      { label: 'Cancel', onClick: () => { selection = false } },
      { label: 'Delete rows', icon: 'lucide:trash-2', onClick: () => { selection = false } },
    ]"
  />
</div>`,
  thumb: `<div class="flex w-72 items-center gap-3 rounded-card border border-line bg-surface-overlay px-3 py-2.5 shadow-panel">
  <LpIcon name="lucide:pencil-line" :size="18" class="shrink-0 text-brand" />
  <div class="min-w-0 flex-1">
    <p class="truncate text-sm font-medium text-ink">Unsaved changes</p>
    <p class="truncate text-xs text-muted">Leaving discards them.</p>
  </div>
  <LpButton size="sm" variant="ghost">Discard</LpButton>
  <LpButton size="sm">Save</LpButton>
</div>`,
} satisfies EntryDef

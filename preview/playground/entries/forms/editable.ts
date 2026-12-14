import { reactive } from "vue"
import { LpBadge, LpButton, LpDropdownMenu, LpEditable } from "../../../../src"
import { wait } from "../../support/fields"
import type { EntryDef } from "../shared"

export default {
  name: "Editable",
  description:
    "Text edited where it stands: click, Enter or F2 to edit, Enter or leaving commits, Escape cancels. Saving is optimistic; a failed save reopens the field with what was typed and the error under it. `size=\"inherit\"` takes the font around it, for a page title. A ref's `edit()` opens it from a \"Rename\" menu item or a button (it waits for a closing menu to hand focus back), `cancel()` closes it.",
  components: { LpEditable, LpBadge, LpButton, LpDropdownMenu },
  state: () => {
    let calls = 0
    return reactive({
      name: "Survival — Frankfurt",
      page: "Moderator handbook",
      motd: "Welcome! Be nice.\nNo griefing.",
      tag: "",
      save: async (value: string) => {
        await wait(600)
        calls++
        if (calls % 3 === 0) throw new Error("The server didn't answer, try again")
        return value
      },
      validate: (value: string) => (value.length > 32 ? "Up to 32 characters" : true),
    })
  },
  template: `<div class="flex w-96 flex-col gap-4">
  <div class="flex items-center gap-2">
    <h2 class="min-w-0 flex-1 text-2xl font-semibold tracking-tight"><LpEditable ref="title" v-model="page" label="Page title" size="inherit" :save="save" /></h2>
    <LpDropdownMenu :items="[{ label: 'Rename', icon: 'lucide:pencil', onSelect: () => $refs.title.edit() }]">
      <template #trigger><LpButton size="sm" variant="ghost" icon="lucide:ellipsis" aria-label="Page actions" /></template>
    </LpDropdownMenu>
  </div>
  <div class="flex items-center gap-2">
    <LpEditable v-model="name" label="Server name" :save="save" :validate="validate" size="lg" class="font-semibold" required />
    <LpBadge tone="success" size="sm" dot>Online</LpBadge>
  </div>
  <LpEditable v-model="motd" label="Message of the day" multiline :save="save" class="text-muted" />
  <LpEditable v-model="tag" label="Tag" placeholder="Add a tag" size="sm" />
  <LpEditable model-value="Read-only text" readonly />
  <p class="text-xs text-muted">Every third save fails. Name: {{ name }}</p>
</div>`,
  thumb: `<div class="flex w-64 flex-col gap-2">
  <div class="flex items-center gap-2">
    <LpEditable :model-value="tName" label="Server name" size="lg" class="font-semibold" />
    <LpBadge tone="success" size="sm" dot>Online</LpBadge>
  </div>
  <LpEditable model-value="Welcome! Be nice." class="text-muted" />
  <LpEditable model-value="" placeholder="Add a tag" size="sm" />
</div>`,
  thumbLoop: { every: 1800, frames: [{ tName: "Survival" }, { tName: "Creative" }, { tName: "Skyblock" }] },
} satisfies EntryDef

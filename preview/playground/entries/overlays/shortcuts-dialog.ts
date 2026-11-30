import { reactive } from "vue"
import { LpButton, LpShortcutsDialog, LpKeys, LpSwitch } from "../../../../src"
import { EditorKeys, SequenceKeys, PendingKeys, SaveKeys } from "../shared"
import type { EntryDef } from "../shared"

export default {
  name: "ShortcutsDialog",
  description:
    "Keyboard reference, conventionally on F1: `hotkey=\"F1\"` binds it (and lists it).\n\n- `groups` is the written list: keys that are not bindings (arrows in a list) and the ones worth knowing before their screen opens.\n- `live` adds every mounted useHotkeys binding that carries `help`, so a screen documents its own keys while it is open: mount the editor below and its section appears.\n- Same-titled groups merge and a combo is listed once.\n- Combos split on \"+\" into one <kbd> each, and Ctrl/Alt print as ⌘/⌥ on Apple keyboards.",
  components: { LpShortcutsDialog, LpButton, LpSwitch, EditorKeys, SequenceKeys, SaveKeys, PendingKeys, LpKeys },
  state: () =>
    reactive({
      open: false,
      editor: false,
      sequences: false,
      clash: false,
      fired: "",
      groups: [
        {
          title: "Navigation",
          entries: [
            { combo: "Ctrl+K", label: "Command palette" },
            { combo: "Ctrl+F", label: "Search" },
            { combo: "Alt+←", label: "Back" },
            { combo: "Alt+→", label: "Forward" },
          ],
        },
        {
          title: "View",
          entries: [
            { combo: "Ctrl++", label: "Zoom in" },
            { combo: "Ctrl+-", label: "Zoom out" },
            { combo: "←→↑↓", label: "Move selection" },
          ],
        },
      ],
    }),
  template: `<div>
  <div class="flex flex-wrap items-center gap-4">
    <LpButton variant="outline" @click="open = true">Show shortcuts</LpButton>
    <LpSwitch v-model="editor" label="Editor mounted" />
    <LpSwitch v-model="sequences" label="Sequences (g i, g s)" />
    <LpSwitch v-model="clash" label="Second Ctrl+S" />
  </div>
  <p class="mt-3 text-sm text-muted">Pending: <PendingKeys /> · Last: {{ fired || "none" }}</p>
  <EditorKeys v-if="editor" />
  <SequenceKeys v-if="sequences" @fired="(v) => (fired = v)" />
  <SaveKeys v-if="clash" @fired="(v) => (fired = v)" />
  <LpShortcutsDialog v-model:open="open" :groups="groups" live hotkey="F1" description="Everything the keyboard can do here." />
</div>`,
  thumb: `<div class="w-64 rounded-card border border-line bg-surface-raised shadow-panel p-4">
  <p class="m-0 text-sm font-semibold text-ink">Keyboard shortcuts</p>
  <p class="m-0 mt-2 text-[11px] font-medium uppercase tracking-wide text-muted">Navigation</p>
  <div class="mt-1.5 flex flex-col gap-1.5 text-sm text-ink">
    <div class="flex items-center justify-between"><span>Command palette</span><LpKeys combo="Ctrl+K" size="sm" /></div>
    <div class="flex items-center justify-between"><span>Search</span><LpKeys combo="Ctrl+F" size="sm" /></div>
    <div class="flex items-center justify-between"><span>Back</span><LpKeys combo="Alt+←" size="sm" /></div>
  </div>
</div>`,
} satisfies EntryDef

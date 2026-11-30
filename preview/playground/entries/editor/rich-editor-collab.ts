import { LpTypewriter } from "../../../../src"
import CollabDemo from "../../editor/CollabDemo.vue"
import type { EntryDef } from "../shared"

export default {
  name: "RichEditor · together",
  description:
    "Two editors on one shared Yjs document, relayed in the page as a websocket room would. Type in either: the text merges, the other caret and selection show with a name, and the toolbar lists who is here.\n\nIn an app: `useCollaboration({ url, room, user })` joins a y-websocket or pycrdt-websocket room, keeps unsent edits in IndexedDB and reports the link state; pass the result as `collaboration`.",
  components: { CollabDemo, LpTypewriter },
  thumb: `<div class="w-64 overflow-hidden rounded-card border border-line bg-surface px-3 py-2 text-left">
  <div class="mb-1.5 flex items-center gap-1"><span class="size-3 rounded-full bg-brand"></span><span class="size-3 rounded-full bg-accent"></span><span class="ml-auto text-[10px] text-muted">● Saved</span></div>
  <p class="text-[11px] text-ink">Ann writes here.<LpTypewriter :text="[' Ben adds a line.', ' And a second one.']" :speed="70" :hold="1400" loop :caret="false" :reserve="false" /><span class="relative mx-px inline-block h-3 border-l border-accent align-middle"><span class="absolute -top-3.5 left-0 rounded-sm bg-accent px-1 text-[8px] font-medium leading-tight text-[#0b1210]">Ben</span></span></p>
</div>`,
  template: `<CollabDemo class="w-full" />`,
} satisfies EntryDef

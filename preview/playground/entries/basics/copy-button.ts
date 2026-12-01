import { reactive } from "vue"
import { LpCopyButton, LpTruncate } from "../../../../src"
import { wait } from "../../support/fields"
import type { EntryDef } from "../shared"

export default {
  name: "CopyButton",
  description:
    "The kit's one copy button: the two pages of its icon slide together and fold away as a tick draws itself in, and come apart again after; the tip says Copy then Copied, and a refused clipboard is a state, not an exception. Copies a string or what a (possibly async) function returns.\n\n- `sheen`: a soft band of light crosses the copied text as the copy lands. `true` runs it over the element holding the button (the field beside its text), or pass an element. A host that copies another way (Ctrl+C on a row, a menu item) calls `sheenOnce(el)` for the same pass.",
  components: { LpCopyButton, LpTruncate },
  state: () => reactive({
    address: "play.leavepulse.net:25565",
    fetched: "",
    failures: 0,
    token: async () => {
      await wait(600)
      return "lp_live_9f2c41aa07be"
    },
    broken: () => {
      throw new Error("No token yet")
    },
  }),
  template: `<div class="flex w-96 flex-col gap-4">
  <div class="flex items-center gap-2 rounded-control border border-line bg-surface-soft px-3 py-2 text-sm">
    <span class="min-w-0 flex-1 truncate font-mono">{{ address }}</span>
    <LpCopyButton :value="address" sheen />
  </div>
  <div class="flex flex-wrap items-center gap-2">
    <LpCopyButton :value="address" variant="soft" size="md" label="Copy address" />
    <LpCopyButton :value="token" variant="outline" label="Fetch and copy" @copied="fetched = $event" />
    <LpCopyButton :value="broken" variant="muted" @error="failures++" />
  </div>
  <p class="text-xs text-muted">Fetched: {{ fetched || "—" }} · failures: {{ failures }}</p>
</div>`,
  thumb: `<div class="flex items-center gap-3">
  <div class="flex w-44 items-center gap-2 rounded-control border border-line bg-surface-soft px-3 py-2 text-sm">
    <span class="min-w-0 flex-1 truncate font-mono">play.leavepulse.net</span>
    <LpCopyButton value="play.leavepulse.net" :copied="tCopied" sheen />
  </div>
  <LpCopyButton value="x" variant="soft" size="md" :copied="!tCopied" label="Copy" />
</div>`,
  thumbLoop: { every: 1600, frames: [{ tCopied: false }, { tCopied: true }] },
} satisfies EntryDef

import { reactive } from "vue"
import { confirm, LpButton, LpConfirmDialog } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "ConfirmDialog",
  description:
    "Confirm/cancel dialog over Modal. Pass `action` and the dialog runs it: the button shows a loading state, a rejection keeps the dialog open with the error's message, and it closes only on success. `require-text` asks the person to type a name before confirming, for what cannot be undone: the button stays off until it matches, and Enter in the field confirms. `hold` makes the confirm button a held press (Enter held too). Focus: the dialog opens on its confirm button so Enter confirms (on the field with `require-text`), never on Cancel or the close button, and goes back to the button that asked on close. For a one-off question there is `confirm()`: `if (await confirm({ title }))` with one LpConfirmHost mounted next to LpToaster.",
  components: { LpConfirmDialog, LpButton },
  state: () => {
    const s = reactive({
      open: false,
      withAction: false,
      answer: "not asked yet",
      fail: true,
      restart() {
        return new Promise<void>((resolve, reject) =>
          setTimeout(() => {
            const failing = s.fail
            s.fail = !s.fail
            failing ? reject(new Error("The host did not answer. Try again.")) : resolve()
          }, 1200),
        )
      },
      async ask() {
        const ok = await confirm({
          title: "Discard changes?",
          description: "Your edits to this server will be lost.",
          confirmLabel: "Discard",
          danger: true,
        })
        s.answer = ok ? "discarded" : "kept"
      },
      async askHold() {
        const ok = await confirm({ title: "Wipe the world?", description: "Hold the button (or Enter) until it fills.", confirmLabel: "Wipe", danger: true, hold: true })
        s.answer = ok ? "wiped" : "kept"
      },
      async askWithAction() {
        const ok = await confirm({ title: "Rotate the API key?", confirmLabel: "Rotate", action: () => s.restart() })
        s.answer = ok ? "rotated" : "cancelled"
      },
    })
    return s
  },
  template: `<div class="flex flex-col items-start gap-3">
  <div class="flex flex-wrap gap-2">
    <LpButton variant="danger" @click="open = true">Delete server</LpButton>
    <LpButton variant="outline" @click="withAction = true">Restart (with action)</LpButton>
    <LpButton variant="outline" @click="ask">await confirm()</LpButton>
    <LpButton variant="outline" @click="askWithAction">confirm() with action</LpButton>
    <LpButton variant="outline" @click="askHold">confirm() with hold</LpButton>
  </div>
  <p class="text-xs text-muted">Answer: {{ answer }} · the first run of an action fails, the next one succeeds</p>
  <LpConfirmDialog v-model:open="open" danger title="Delete server?" description="This cannot be undone." confirmLabel="Delete" require-text="web-01">
    The server and its data will be permanently removed.
  </LpConfirmDialog>
  <LpConfirmDialog v-model:open="withAction" title="Restart ger-01-p?" confirmLabel="Restart" :action="restart">
    Players are disconnected for about a minute.
  </LpConfirmDialog>
</div>`,
  thumb: `<div class="w-64 rounded-card border border-line bg-surface-raised shadow-panel p-4 transition duration-300 ease-out" :class="tOpen ? '' : 'translate-y-2 scale-95 opacity-0'">
  <p class="m-0 text-base font-semibold text-ink">Delete server?</p>
  <p class="m-0 mt-1 text-sm text-muted">This cannot be undone.</p>
  <div class="mt-4 flex justify-end gap-2">
    <LpButton size="sm" variant="ghost">Cancel</LpButton>
    <LpButton size="sm" variant="danger">Delete</LpButton>
  </div>
</div>`,
  thumbLoop: { every: 1500, frames: [{ tOpen: true }, { tOpen: true }, { tOpen: false }] },
} satisfies EntryDef

import { reactive } from "vue"
import { LpButton, pickFiles } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Button",
  description:
    "Variants, sizes (xs–lg), block, square (icon-only), `iconEnd` (an icon after the label: Next →, a link out), glow, and `as` (render as a link). `action` runs the work the click starts: the button shows its spinner until it settles and a failure becomes an error toast (or the `error` event, if the app listens). `hotkey` binds a key that presses the button: it shows in the tooltip and the key reference (F1), works on non-Latin layouts, and feeds `hotkeyTip()` for people who keep clicking instead. `confirm` asks on the button itself instead of a dialog: `again` turns the label into \"Confirm?\" for a second press (it disarms after `confirmTimeout`, on Escape or when focus leaves), `hold` wants the press held for `holdMs` while a fill crosses the button (Space/Enter held work too, a plain click nudges). Only the confirmed press reaches `@click`, `action`, a link or a form. After an `action` the button says how it went for a moment: a tick when it worked, a cross and a shake when it failed (the error toast still comes); `:feedback=\"false\"` turns it off for an action whose result shows elsewhere at once. `tone=\"danger\"` paints a quiet variant (`ghost`, `muted`, `outline`, `soft`) in the danger colour for a delete that need not shout; `solid` with it is the danger button. `pressed` makes a toggle: it sets `aria-pressed` and draws the on state for each variant, easing between the two. `variant=\"link\"` draws a button as a text link for an action inside a sentence (\"Retry\"), still a button to the keyboard and screen readers. `pickFiles({ accept, multiple })` opens the file picker from any press and resolves with the files (an \"Import…\" item needs no hidden input).",
  components: { LpButton },
  state: () => {
    const state = reactive({
      saved: 0,
      retries: 0,
      imported: "",
      importFiles: async () => {
        const files = await pickFiles({ accept: ".txt,.md,.docx", multiple: true })
        state.imported = files.map((f) => f.name).join(", ") || "nothing picked"
      },
      removed: 0,
      meetings: true,
      bold: false,
      pinned: false,
      live: false,
      muted: true,
      save: () => new Promise((resolve) => setTimeout(resolve, 1200)),
      fail: () =>
        new Promise((_, reject) =>
          setTimeout(() => reject(Object.assign(new Error("Server said no"), { details: "PUT /api/demo -> 500\nrequest_id: 9c1d" })), 900),
        ),
    })
    return state
  },
  template: `<div class="flex flex-col gap-3">
  <p class="text-sm text-muted">The list did not load. <LpButton variant="link" @click="retries++">Retry</LpButton> or <LpButton variant="link" tone="danger" @click="retries = 0">reset</LpButton> (retried {{ retries }} times).</p>
  <div class="flex flex-wrap items-center gap-2">
    <LpButton variant="outline" icon="lucide:file-up" @click="importFiles">Import…</LpButton>
    <span class="text-xs text-muted">{{ imported }}</span>
  </div>
  <div class="flex flex-wrap items-center gap-2">
    <LpButton variant="solid">Solid</LpButton>
    <LpButton variant="action">Action</LpButton>
    <LpButton variant="outline">Outline</LpButton>
    <LpButton variant="soft">Soft</LpButton>
    <LpButton variant="ghost">Ghost</LpButton>
    <LpButton variant="muted">Muted</LpButton>
    <LpButton variant="light">Light</LpButton>
    <LpButton variant="danger">Danger</LpButton>
  </div>
  <div class="flex flex-wrap items-center gap-2">
    <LpButton variant="ghost" tone="danger" icon="lucide:trash-2">Remove</LpButton>
    <LpButton variant="muted" tone="danger" icon="lucide:x">Dismiss</LpButton>
    <LpButton variant="outline" tone="danger">Revoke</LpButton>
    <LpButton variant="soft" tone="danger" icon="lucide:ban">Ban</LpButton>
    <LpButton variant="ghost" tone="danger" icon="lucide:trash-2" aria-label="Delete row" />
  </div>
  <div class="flex flex-wrap items-center gap-2">
    <LpButton variant="ghost" icon="lucide:calendar" :pressed="meetings" @click="meetings = !meetings">Meetings</LpButton>
    <LpButton variant="outline" :pressed="bold" @click="bold = !bold">Bold</LpButton>
    <LpButton variant="soft" icon="lucide:pin" :pressed="pinned" aria-label="Pin" @click="pinned = !pinned" />
    <LpButton variant="solid" :pressed="live" @click="live = !live">Live</LpButton>
    <LpButton variant="ghost" tone="danger" icon="lucide:mic-off" :pressed="muted" @click="muted = !muted">Mute</LpButton>
  </div>
  <div class="flex flex-wrap items-center gap-2">
    <LpButton glow variant="solid">Glow</LpButton>
    <LpButton glow variant="danger">Glow danger</LpButton>
    <LpButton glow variant="light">Glow light</LpButton>
  </div>
  <div class="flex flex-wrap items-center gap-2">
    <LpButton size="xs">xs</LpButton>
    <LpButton size="sm">sm</LpButton>
    <LpButton size="md">md</LpButton>
    <LpButton size="lg">lg</LpButton>
    <LpButton square variant="outline">+</LpButton>
  </div>
  <div class="flex flex-wrap items-center gap-2">
    <LpButton as="a" href="#" variant="outline">As link (a)</LpButton>
    <LpButton variant="ghost" icon="lucide:arrow-left">Back</LpButton>
    <LpButton icon-end="lucide:arrow-right">Next</LpButton>
    <LpButton as="a" href="#" variant="outline" icon-end="lucide:external-link">Docs</LpButton>
  </div>
  <div class="flex flex-wrap items-center gap-2">
    <LpButton :action="save" hotkey="Ctrl+S" @done="saved++">Save</LpButton>
    <LpButton variant="danger" :action="fail">Fails</LpButton>
    <span class="text-xs text-muted">Saved {{ saved }} times · Ctrl+S presses Save</span>
  </div>
  <div class="flex flex-wrap items-center gap-2">
    <LpButton variant="danger" confirm="again" @click="removed++">Delete</LpButton>
    <LpButton variant="outline" confirm="hold" @click="removed++">Hold to reset</LpButton>
    <LpButton variant="danger" confirm="hold" :hold-ms="1600" :action="save" @done="removed++">Hold to wipe</LpButton>
    <span class="text-xs text-muted">Confirmed {{ removed }} times</span>
  </div>
</div>`,
  thumb: `<div class="flex flex-col items-center gap-2">
  <div class="flex items-center gap-2">
    <LpButton variant="solid">Solid</LpButton>
    <LpButton variant="outline">Outline</LpButton>
    <LpButton variant="danger">Danger</LpButton>
  </div>
  <div class="flex items-center gap-2">
    <LpButton variant="soft" size="sm">Soft</LpButton>
    <LpButton variant="ghost" size="sm">Ghost</LpButton>
    <LpButton glow variant="solid" size="sm">Glow</LpButton>
  </div>
</div>`,
} satisfies EntryDef

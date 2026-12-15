import { LpDiff } from "../../../../src"
import type { EntryDef } from "../shared"

const before = `#Minecraft server properties
allow-flight=false
difficulty=easy
enable-command-block=false
gamemode=survival
level-name=world
max-players=20
motd=A Minecraft Server
online-mode=true
pvp=true
server-port=25565
spawn-protection=16
view-distance=10
white-list=false`
const after = before
  .replace("difficulty=easy", "difficulty=hard")
  .replace("max-players=20", "max-players=40")
  .replace("motd=A Minecraft Server", "motd=Survival · season 4")
  .replace("white-list=false", "white-list=true\nenforce-whitelist=true")

export default {
  name: "Diff",
  description:
    "What changed between two texts, line by line: a config before and after an edit, an entry in the audit log, a migration's preview before Apply.\n\n- `mode=\"unified\"` (one column of − and + lines) or `\"split\"` (before | after side by side); `toggle` puts a switch between them in the header. `sideLabels` names the sides apart from the title (\"Before\" / \"After\" from the labels, or `beforeLabel` / `afterLabel`): over each column in split view, a − / + legend in unified.\n- Long unchanged runs fold to a button that unfolds them, keeping `context` lines around each change.\n- Line numbers on both sides; a screen reader hears \"Added\" / \"Removed\" before each changed line. `diffLines` and `foldUnchanged` are exported for a view of the app's own.\n- `prose` is for text people wrote (a form field, a task's description): the body font, and long lines wrap at words instead of scrolling sideways. `wrap` sets the wrapping alone; code keeps one line per row.",
  components: { LpDiff },
  state: () => ({
    before,
    after,
    proseBefore: "Restock the freezer before the weekend and check the pistachio batch.",
    proseAfter: "Restock the freezer on Friday morning before the weekend rush, check the pistachio batch, and write down how many tubs are left so Saturday's shift knows what to churn first.",
  }),
  template: `<div class="flex w-[40rem] max-w-full flex-col gap-4">
  <LpDiff :before="before" :after="after" title="server.properties" toggle :context="1" />
  <LpDiff :before="proseBefore" :after="proseAfter" title="Task description" prose side-labels before-label="Saved" after-label="Draft" />
</div>`,
  thumbState: false,
  thumb: `<div class="w-60 overflow-hidden rounded-card border border-line font-mono text-[10px] leading-5">
  <div class="bg-surface-raised px-2 text-muted">server.properties <span class="text-action">+3</span> <span class="text-danger">−2</span></div>
  <div class="bg-danger/10 px-2">− difficulty=easy</div><div class="bg-action/10 px-2">+ difficulty=hard</div>
  <div class="px-2 text-muted">  gamemode=survival</div><div class="bg-action/10 px-2">+ max-players=40</div>
</div>`,
} satisfies EntryDef

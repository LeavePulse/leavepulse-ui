import { LpJsonView } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "JSON view",
  description:
    "A JSON value as a tree to read: an API reply, a player's data, a webhook's body. Objects and arrays fold (`expand-depth` levels start open, folded ones say how many items or keys they hold); each value's path copies with one click (`players[3].inventory`).\n\n- `value` takes any value; `text` parses a string and says so when it is not JSON.\n- A tree to a screen reader; the copy buttons are named by the path they copy.",
  components: { LpJsonView },
  state: () => ({
    payload: {
      server: "survival-01",
      online: true,
      tps: 19.8,
      players: [
        { name: "Mia", op: true, position: { x: 120, y: 64, z: -40 } },
        { name: "Kai", op: false, position: { x: -8, y: 70, z: 12 } },
      ],
      plugins: { worldedit: "7.3.0", luckperms: "5.4.1" },
      motd: null,
    },
    broken: '{ "name": "survival", "port": 25565, }',
  }),
  template: `<div class="flex w-[30rem] max-w-full flex-col gap-3">
  <LpJsonView :value="payload" :expand-depth="2" class="max-h-80" />
  <LpJsonView :text="broken" />
</div>`,
  thumbState: false,
  thumb: `<div class="w-56 rounded-card border border-line bg-surface-soft p-2 font-mono text-[10px] leading-5">
  <div>▾ {</div><div class="ps-3">"server": <span class="text-action">"survival-01"</span></div><div class="ps-3">"tps": <span class="text-brand">19.8</span></div><div class="ps-3">▸ "players": [ … ] <span class="text-muted">2 items</span></div><div>}</div>
</div>`,
} satisfies EntryDef

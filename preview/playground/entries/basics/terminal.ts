import { LpTerminal } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Terminal",
  description:
    "A terminal that plays a short script: \"install in one command\" on a landing page, an onboarding demo, a console tab's empty state.\n\n- `lines`: commands type themselves out after the `prompt`, output lines (with a `tone`) follow; `delay` per line, `speed` per character, `loop`.\n- Starts when scrolled into view; the first command has a copy button. A screen reader gets the whole script as text; under reduced motion it is all there at once.",
  components: { LpTerminal },
  state: () => ({
    lines: [
      { type: "command", text: "curl -fsSL get.leavepulse.net | sh" },
      { type: "output", text: "→ Downloading agent v2.4.1…", tone: "muted" },
      { type: "output", text: "✓ Agent installed and running", tone: "success" },
      { type: "command", text: "leavepulse link --token ••••" },
      { type: "output", text: "✓ Linked to survival-01. Open panel.leavepulse.net", tone: "success" },
    ],
  }),
  template: `<LpTerminal :lines="lines" title="bash" loop class="w-[36rem] max-w-full" />`,
  thumbState: false,
  thumb: `<div class="w-60 rounded-card bg-[oklch(0.17_0_0)] p-3 font-mono text-[10px] leading-5 text-white/80"><p><span class="text-brand">$</span> curl -fsSL get.leavepulse.net | sh</p><p class="text-action">✓ Agent installed</p></div>`,
} satisfies EntryDef

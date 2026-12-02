import { reactive } from "vue"
import { LpMcText, LpMcTextInput } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "McTextInput",
  description:
    "A field for Minecraft formatted text (a server MOTD, a plugin message, a translation string) that writes the markup for the user, with the game's look in a preview below.\n\n- `markup`: `legacy` (§ codes, hex as §x§r§r§g§g§b§b), `ampersand` (& codes, &#rrggbb) or `minimessage` (tags). Only the selection is rewritten, in the markup the text already uses.\n- Toolbar: the 16 game colours and a custom hex, a gradient of 2–5 colours across the selection, bold, italic, underline, strikethrough, obfuscated, and clear. With nothing selected a button acts on all the text.\n- Keys: Ctrl+B, Ctrl+I, Ctrl+U, Ctrl+Shift+X, Ctrl+Shift+O, Ctrl+\\\\ (clear). Right-click: Format and Colour submenus, then `menuItems`.\n- Tags it does not draw (`<click>`, `<hover>`, `<papi:…>`) are kept as written and shown dimmed in the preview.\n- `LpMcText` is the preview alone: `<LpMcText :source markup surface />`; obfuscated text holds still under reduced motion.",
  components: { LpMcText, LpMcTextInput },
  state: () =>
    reactive({
      legacy: "§6§lLeave§eHosting §7— §x§5§5§f§f§5§5survival §kxx§r §fis open",
      amp: "&#ff5555W&#ff8855e&#ffbb55l&#ffee55c&#ccff55o&#99ff55m&#66ff55e &7to the server",
      mini: "<gradient:#5e4fa2:#f79459>Welcome</gradient>, <click:run_command:'/spawn'><green><u>click to spawn</u></green></click> <papi:player_name>",
    }),
  template: `<div class="flex w-full max-w-2xl flex-col gap-6">
  <LpMcTextInput v-model="legacy" markup="legacy" label="MOTD (server.properties, § codes)" />
  <LpMcTextInput v-model="amp" markup="ampersand" label="Join message (& codes)" />
  <LpMcTextInput v-model="mini" markup="minimessage" label="MiniMessage" :rows="2" />
  <LpMcTextInput model-value="Can't touch this" markup="legacy" label="Disabled" disabled />
</div>`,
  thumb: `<LpMcText class="w-80" source="§6§lLeave§eHosting §7— §aonline" markup="legacy" surface />`,
} satisfies EntryDef

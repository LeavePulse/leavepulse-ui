import { reactive } from "vue"
import { LpBadge, LpButton, LpObjectRow, LpObjectRowGroup, LpPersonRow } from "../../../../src"
import type { EntryDef } from "../shared"

const NAMES = ["Mira", "Oren", "Sana", "Ivo", "Lex", "Tamsin", "Juno", "Kai", "Noor", "Rafe", "Ilse", "Bo", "Cyra", "Dov", "Esme", "Finn", "Gaia", "Hugo", "Ines", "Joss"]

export default {
  name: "Object and person rows",
  description:
    "Rows for lists people read rather than sort: what it is on the left (a status chip, an avatar), its name and one line about it, a value on the right, actions at the end. No column rules and no header, a 56px line (`size` sm 44, lg 64), the hover a fill.\n\n- `LpObjectRow`: `icon` + `icon-tone` (or `#leading`), `title`, `sub`, `value` + `value-hint` + `value-tone` (or `#trailing`), `#meta` chips beside the title, `#actions`.\n- `LpPersonRow`: the same with an avatar (`avatar`, initials or `identicon` without one) and `handle` under the name.\n- A row with `to` / `href` is a link across its whole width, a row with `@select` (or `interactive`) a button; the actions sit above that surface. `chevron` draws an arrow at the end of a row that opens something, for a list where some rows do and some do not.\n- `selected` marks it with the selection fill, or with `selected-look=\"quiet\"` with its title and icon chip in the brand colour and no edge bar, for a list beside its detail where a fill would weigh as much as the page it opens; `you` marks the reader's own row (fill and a \"You\" chip).\n- The default slot is a free body under the title and `sub`: text that wraps over as many lines as it needs (a punishment with its reason, an entry with its detail). The row grows to fit and its chip, value and actions sit at the top; it stays under the row's link.\n- `pinned` keeps the row in view while its list scrolls, stuck to whichever edge it would leave by: in the ranking below, your row is at the bottom edge until you scroll past it, then at the top; in a page that scrolls with the window it sticks under LpAppShell's header (`--lp-shell-top`) and above its bottom bar.\n- `LpObjectRowGroup` (v-model) turns rows with an `option` into a single-choice picker: a radio group, one Tab stop, Up and Down (Home, End) move the choice (`activation-mode=\"manual\"`: only the focus, Space and Enter pick), the picked row wears `selected` in its own `selected-look` (the server picker below).",
  components: { LpObjectRow, LpObjectRowGroup, LpPersonRow, LpButton, LpBadge },
  state: () => reactive({ people: NAMES.map((name, i) => ({ name, hours: 40 - i * 1.7 })), picked: "", server: "fra-1" }),
  template: `<div class="grid w-full max-w-4xl gap-6 md:grid-cols-2">
  <div class="flex flex-col">
    <LpObjectRow icon="lucide:key-round" icon-tone="success" title="Keycard A-112" sub="Held by Mira · approved by Lex" value="12 d left" href="#" chevron />
    <LpObjectRow icon="lucide:hourglass" icon-tone="warning" title="Keycard request" sub="Oren · asked 2 h ago" interactive>
      <template #actions>
        <LpButton size="sm" variant="soft" icon="lucide:check">Approve</LpButton>
        <LpButton size="sm" variant="ghost" tone="danger">Decline</LpButton>
      </template>
    </LpObjectRow>
    <LpObjectRow icon="lucide:ban" icon-tone="danger" title="Keycard B-004" sub="Blocked by Ivo" value="Until Dec 30" value-hint="15 d" />
    <LpObjectRow icon="lucide:gavel" icon-tone="danger" title="Warning" sub="Given by Lex · 2 days ago" value="14 d" href="#">
      Spamming invites in #general after two notices, and again the next morning in #news with a different link.
      <template #actions><LpButton size="sm" variant="ghost">Revoke</LpButton></template>
    </LpObjectRow>
    <LpObjectRow loading />
    <LpObjectRowGroup v-model="server" label="Server" class="mt-4">
      <LpObjectRow option="fra-1" icon="lucide:server" title="fra-1" sub="Frankfurt · 12 ms" value="34 %" selected-look="quiet" />
      <LpObjectRow option="hel-2" icon="lucide:server" title="hel-2" sub="Helsinki · 28 ms" value="61 %" selected-look="quiet" />
      <LpObjectRow option="ams-3" icon="lucide:server" title="ams-3" sub="Amsterdam · full" value="99 %" selected-look="quiet" disabled />
      <LpObjectRow option="waw-1" icon="lucide:server" title="waw-1" sub="Warsaw · 19 ms" value="12 %" selected-look="quiet" />
    </LpObjectRowGroup>
  </div>
  <div class="h-80 overflow-y-auto rounded-card bg-surface-raised p-2" data-testid="ranking">
    <LpPersonRow
      v-for="(p, i) in people"
      :key="p.name"
      :name="p.name"
      :handle="'@' + p.name.toLowerCase()"
      :identicon="p.name"
      :value="p.hours.toFixed(1) + ' h'"
      value-hint="this week"
      :you="p.name === 'Rafe'"
      :pinned="p.name === 'Rafe'"
      :selected="picked === p.name"
      @select="picked = p.name"
    >
      <template v-if="i < 3" #meta><LpBadge size="sm" tone="neutral">#{{ i + 1 }}</LpBadge></template>
    </LpPersonRow>
  </div>
</div>`,
  thumb: `<div class="flex w-72 flex-col">
  <LpPersonRow name="Mira" handle="@mira" identicon="Mira" value="14 h" />
  <LpPersonRow name="Rafe" handle="@rafe" identicon="Rafe" value="9 h" you />
</div>`,
} satisfies EntryDef

import { reactive } from "vue"
import { LpBarList, LpCard } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Bar list",
  description:
    "A ranking as bars: top players by playtime, plugins by tick time, worlds by disk. Each bar is its share of the largest value, the name on the bar, the figure at the end.\n\n- Sorted largest first (`sort=\"asc\"` or `\"none\"`), `limit` cuts the tail with \"+N\"; `format` writes the figure; `tone` per list, `color` per item.\n- A list to a screen reader, each row \"name, value\". `href` makes a row a link; listening to `@select` makes rows buttons.\n- `look=\"line\"` reads row by row: an avatar or icon, the name and its figure, a `hint`, and a thin bar under them. `columns` uses as many columns as fit, `rank` numbers the rows.",
  components: { LpBarList, LpCard },
  state: () =>
    reactive({
      plugins: [
        { name: "WorldEdit", value: 4.2, icon: "lucide:pickaxe" },
        { name: "Dynmap", value: 11.8, icon: "lucide:map" },
        { name: "EssentialsX", value: 1.9, icon: "lucide:wrench" },
        { name: "LuckPerms", value: 0.6, icon: "lucide:key-round" },
        { name: "CoreProtect", value: 3.1, icon: "lucide:shield" },
        { name: "Vault", value: 0.2, icon: "lucide:landmark" },
      ],
      players: [
        { name: "Notch", value: 312 },
        { name: "Mia", value: 245 },
        { name: "Kai", value: 198 },
        { name: "Jeb", value: 120 },
      ],
      hosts: [
        { name: "Mira", value: 20, avatar: true, identicon: "mira", hint: "9 guests on average, 31 h" },
        { name: "Lex", value: 14, avatar: true, identicon: "lex", hint: "12 guests on average, 25 h" },
        { name: "Oren", value: 9, avatar: true, identicon: "oren", hint: "6 guests on average, 11 h" },
        { name: "Rafe", value: 7, avatar: true, identicon: "rafe", hint: "8 guests on average, 9 h" },
        { name: "Ivo", value: 4, avatar: true, identicon: "ivo", hint: "5 guests on average, 6 h" },
        { name: "Noor", value: 2, avatar: true, identicon: "noor", hint: "4 guests on average, 2 h" },
      ],
      picked: "",
    }),
  template: `<div class="grid w-[44rem] max-w-full gap-4 sm:grid-cols-2">
  <LpCard><p class="mb-3 text-sm font-semibold">Tick time by plugin</p><LpBarList :items="plugins" :format="(v) => v + ' ms'" :limit="5" tone="warning" @select="(i) => picked = i.name" /></LpCard>
  <LpCard><p class="mb-3 text-sm font-semibold">Playtime this week</p><LpBarList :items="players" :format="(v) => v + ' h'" /></LpCard>
  <LpCard class="sm:col-span-2"><p class="mb-3 text-sm font-semibold">Event hosts</p><LpBarList :items="hosts" look="line" rank :columns="2" @select="(i) => picked = i.name" /></LpCard>
  <p class="text-xs text-muted">{{ picked ? 'Picked ' + picked : 'Click a plugin or a host.' }}</p>
</div>`,
  thumbState: false,
  thumb: `<div class="flex w-52 flex-col gap-1.5 text-xs">
  <div v-for="(r, i) in [['Dynmap', 100, '11.8'], ['WorldEdit', 36, '4.2'], ['CoreProtect', 26, '3.1'], ['EssentialsX', 16, '1.9']]" :key="i" class="flex items-center gap-2">
    <div class="relative h-6 flex-1 overflow-hidden rounded-inner"><span class="absolute inset-y-0 left-0 bg-accent/25" :style="{ width: r[1] + '%' }" /><span class="relative px-2 leading-6">{{ r[0] }}</span></div><span class="w-8 text-right text-muted">{{ r[2] }}</span>
  </div>
</div>`,
} satisfies EntryDef

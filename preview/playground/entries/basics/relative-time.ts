import { reactive } from "vue"
import { LpRelativeTime, LpSegmented } from "../../../../src"
import { MIN, HOUR, DAY, loadedAt } from "../../support/status"
import type { EntryDef } from "../shared"

export default {
  name: "Relative Time",
  description:
    "A date said the way people say it (\"3 minutes ago\", \"in 2 hours\") that keeps itself true: every instance shares one clock, and each sleeps until its own text would change, so a page of two hundred timestamps costs one timer. Locale from the prop or the app's ConfigProvider (Intl.RelativeTimeFormat), text rolls when it changes, the exact date is in a tooltip and `<time datetime>`. `formatRelativeTime` is exported for non-Vue callers.",
  components: { LpRelativeTime, LpSegmented },
  state: () => reactive({ style: "long", locale: "en" }),
  template: `<div class="flex flex-col gap-5">
  <div class="flex flex-wrap gap-3">
    <LpSegmented v-model="style" :options="['long', 'short', 'narrow'].map((value) => ({ value, label: value }))" />
    <LpSegmented v-model="locale" :options="['en', 'fr', 'de'].map((value) => ({ value, label: value }))" />
  </div>
  <dl class="grid w-80 grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
    <dt class="text-muted">Opened</dt><dd class="text-ink"><LpRelativeTime :date="${loadedAt}" :format="style" :locale="locale" /></dd>
    <dt class="text-muted">Last deploy</dt><dd class="text-ink"><LpRelativeTime :date="${loadedAt - 3 * MIN - 20_000}" :format="style" :locale="locale" /></dd>
    <dt class="text-muted">Backup</dt><dd class="text-ink"><LpRelativeTime :date="${loadedAt - 26 * HOUR}" :format="style" :locale="locale" /></dd>
    <dt class="text-muted">Next restart</dt><dd class="text-ink"><LpRelativeTime :date="${loadedAt + 2 * HOUR + 5 * MIN}" :format="style" :locale="locale" /></dd>
    <dt class="text-muted">Season ends</dt><dd class="text-ink"><LpRelativeTime :date="${loadedAt + 40 * DAY}" :format="style" :locale="locale" /></dd>
    <dt class="text-muted">Account created</dt><dd class="text-ink"><LpRelativeTime :date="${loadedAt - 420 * DAY}" :format="style" :locale="locale" :tooltip="false" /></dd>
  </dl>
</div>`,
  thumb: `<div class="flex flex-col gap-2 text-sm">
  <div class="flex justify-between gap-6"><span class="text-muted">Deployed</span><LpRelativeTime class="text-ink" :date="tDeploy" :tooltip="false" /></div>
  <div class="flex justify-between gap-6"><span class="text-muted">Restart</span><LpRelativeTime class="text-ink" :date="tRestart" :tooltip="false" /></div>
  <div class="flex justify-between gap-6"><span class="text-muted">Backup</span><LpRelativeTime class="text-ink" :date="${loadedAt - 26 * HOUR}" :tooltip="false" /></div>
</div>`,
  thumbLoop: {
    every: 1600,
    frames: [
      { tDeploy: loadedAt - 3 * MIN, tRestart: loadedAt + 2 * HOUR },
      { tDeploy: loadedAt - 4 * MIN, tRestart: loadedAt + 90 * MIN },
      { tDeploy: loadedAt - 5 * MIN, tRestart: loadedAt + 40 * MIN },
      { tDeploy: loadedAt, tRestart: loadedAt + 10 * MIN },
    ],
  },
} satisfies EntryDef

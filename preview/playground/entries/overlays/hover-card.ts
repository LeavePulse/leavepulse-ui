import { reactive } from "vue"
import { LpAvatar, LpBadge, LpButton, LpHoverCard, LpIcon, LpSwitch, LpTooltipProvider } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "HoverCard",
  description:
    "A preview that opens when the pointer rests on a name or a link: a profile, a server's status, where a link goes.\n\n- Timing: waits longer than a tooltip (passing over a list flashes nothing), opens at once on keyboard focus, and stays open while the pointer crosses to it.\n- Touch: opens on press-and-hold without following the link (`touch=\"none\"` to leave touch alone).\n- Rows: under an LpTooltipProvider the cards travel. After the first opens, running along the faces switches person without closing: the next card opens with no delay and springs over from where the last one stood.\n- Not a place for the only way to do something: whatever it holds must be reachable without it.",
  components: { LpHoverCard, LpAvatar, LpBadge, LpButton, LpIcon, LpSwitch, LpTooltipProvider },
  state: () => reactive({ arrow: true, open: false, faces: [{ name: "Ada Lovelace", nick: "ada", role: "moderator" }, { name: "Grace Hopper", nick: "grace", role: "admin" }, { name: "Linus Torvalds", nick: "linus", role: "maintainer" }, { name: "Margaret Hamilton", nick: "margaret", role: "reviewer" }] }),
  template: `<div class="flex w-96 flex-col gap-4 text-sm text-muted">
  <label class="flex items-center gap-2"><LpSwitch v-model="arrow" /> Arrow</label>
  <p>
    Reviewed by
    <LpHoverCard v-model:open="open" :arrow="arrow">
      <template #trigger>
        <a href="#ada" class="font-medium text-brand underline-offset-2 hover:underline focus-visible:rounded-small focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" @click.prevent>@ada</a>
      </template>
      <div class="flex gap-3">
        <LpAvatar alt="Ada Lovelace" identicon size="lg" />
        <div class="flex min-w-0 flex-col gap-1">
          <div class="flex items-center gap-2 font-semibold text-ink">Ada Lovelace <LpBadge tone="action" size="sm">Online</LpBadge></div>
          <div class="text-xs text-muted">@ada · moderator since 2024</div>
          <p class="mt-1 text-muted">Writes the first program for an engine that does not exist yet.</p>
          <div class="mt-2 flex gap-4 text-xs text-muted"><span><b class="text-ink">412</b> reviews</span><span><b class="text-ink">38</b> servers</span></div>
        </div>
      </div>
    </LpHoverCard>
    and merged into
    <LpHoverCard side="top" :open-delay="300">
      <template #trigger>
        <a href="#main" class="font-mono text-ink underline decoration-line underline-offset-2" @click.prevent>main</a>
      </template>
      <div class="flex flex-col gap-2">
        <div class="flex items-center gap-2 font-semibold text-ink"><LpIcon name="lucide:git-branch" :size="14" /> main</div>
        <div class="text-xs text-muted">Protected · 1,204 commits · updated 2 hours ago</div>
      </div>
    </LpHoverCard>.
  </p>
  <p class="text-xs">Card is {{ open ? "open" : "closed" }}. Tab to the link to open it from the keyboard.</p>
  <LpTooltipProvider>
    <div class="flex items-center gap-2">
      <LpHoverCard v-for="f in faces" :key="f.nick" :open-delay="400" side="top">
        <template #trigger>
          <a :href="'#' + f.nick" class="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" @click.prevent><LpAvatar :alt="f.name" identicon /></a>
        </template>
        <div class="flex items-center gap-3">
          <LpAvatar :alt="f.name" identicon size="lg" />
          <div class="flex flex-col"><span class="font-semibold text-ink">{{ f.name }}</span><span class="text-xs text-muted">@{{ f.nick }} · {{ f.role }}</span></div>
        </div>
      </LpHoverCard>
      <span class="text-xs">← run along the faces</span>
    </div>
  </LpTooltipProvider>
</div>`,
  thumb: `<div class="flex flex-col items-start gap-2 text-sm text-muted">
  <span>Reviewed by <span class="font-medium text-brand underline underline-offset-2">@ada</span></span>
  <div class="flex w-64 gap-3 rounded-card border border-line bg-surface-overlay p-3 shadow-panel">
    <LpAvatar alt="Ada Lovelace" identicon size="lg" />
    <div class="flex min-w-0 flex-col gap-1">
      <div class="flex items-center gap-2 font-semibold text-ink">Ada Lovelace <LpBadge tone="action" size="sm">Online</LpBadge></div>
      <div class="text-xs text-muted">@ada · moderator</div>
    </div>
  </div>
</div>`,
} satisfies EntryDef

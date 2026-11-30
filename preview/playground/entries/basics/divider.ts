import { LpDivider, LpLink } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Divider · Link",
  description:
    "Separator rule and inline links. The `reveal` variant sweeps an underline in from the left. `revealOn: group` hands that trigger to an ancestor marked `group`, for a link inside a row or card that is itself the click target: the row lights up and the name sweeps with it, rather than waiting for the pointer to cross the text exactly.",
  components: { LpDivider, LpLink },
  template: `<div class="flex w-80 flex-col gap-3">
  <LpLink href="#">Default link</LpLink>
  <LpLink href="#" tone="ink">Ink link</LpLink>
  <LpLink href="#" tone="muted">Muted link</LpLink>
  <LpLink href="#" tone="soft">Soft link</LpLink>
  <LpDivider label="or" />
  <LpLink href="#" external>External link</LpLink>
  <LpLink href="#" variant="reveal">Reveal underline</LpLink>

  <LpDivider label="in a row" />
  <!-- Hover anywhere on either row: the bar sweeps from the row, not from the
       few characters of the name. -->
  <a
    v-for="r in ['app-vps-1', 'data-vps']"
    :key="r"
    href="#"
    class="group flex items-center justify-between gap-3 rounded-control px-3 py-2 transition-colors hover:bg-surface-soft"
  >
    <LpLink :as="'span'" variant="reveal" reveal-on="group" tone="ink">{{ r }}</LpLink>
    <span class="text-xs text-muted">running</span>
  </a>
</div>`,
  thumb: `<div class="flex w-60 flex-col gap-2">
  <LpLink href="#">Default link</LpLink>
  <LpDivider label="or" />
  <LpLink href="#" external>External link</LpLink>
  <LpLink href="#" tone="muted">Muted link</LpLink>
</div>`,
} satisfies EntryDef

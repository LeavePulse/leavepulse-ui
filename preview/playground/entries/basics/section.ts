import { LpBadge, LpButton, LpCard, LpInput, LpLink, LpSection } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Section",
  description:
    "A section heading: a title, an optional line under it, actions on the right. It draws NO container. The cards below are LpCard, and the heading is only the top line inside each. That is deliberate: these headings sit inside cards in one app, inside glass panels in another, and straight on the page in a third, so owning a border would fight two of the three. `level` is the visual size and is independent of `as`, the heading element. `level=\"eyebrow\"` is the small capitals label over a group (12px, wide tracking, a 14px icon), the one place capitals belong; `2xl` and `3xl` are for the sections of a site. `count` puts a muted number after any title. The content goes after the heading, or inside it in the default slot, full width, for a section kept as one element.",
  components: { LpSection, LpCard, LpButton, LpBadge, LpInput, LpLink },
  template: `<div class="flex w-[32rem] flex-col gap-4">
  <!-- Same container every time (LpCard), so what changes between these is
       the heading alone. -->
  <LpCard>
    <LpSection
      as="h2"
      level="lg"
      title="Billing"
      description="Invoices for app-vps-1.lp.internal.leavepulse.example.com, payment methods and your current plan."
    >
      <template #actions>
        <LpButton size="sm" variant="ghost">Export</LpButton>
        <LpButton size="sm" variant="outline">Add card</LpButton>
      </template>
    </LpSection>
  </LpCard>

  <LpCard>
    <LpSection as="h3" title="Recent invoices" class="mb-4">
      <template #meta><LpBadge tone="neutral">12</LpBadge></template>
      <template #actions>
        <LpInput size="sm" placeholder="Filter\u2026" class="w-40" />
      </template>
    </LpSection>
    <p class="m-0 text-sm text-muted">Twelve invoices, none overdue.</p>
  </LpCard>

  <!-- title and description as SLOTS, for what a plain string cannot carry:
       a name with its id after it, a description with a link in it. Same
       place, same typography as the prop form above. -->
  <LpCard>
    <LpSection icon="lucide:server" level="sm" as="h3">
      <template #title>
        ger-01-p <span class="font-mono text-xs text-muted">216879598879719424</span>
      </template>
      <template #description>
        Six hosts, five online. <LpLink href="#">See the fleet</LpLink>.
      </template>
    </LpSection>
  </LpCard>

  <!-- The eyebrow over a group of rows or tiles, with its count. -->
  <LpSection level="eyebrow" icon="lucide:users" title="Seniors" :count="12">
    <template #actions><LpButton size="xs" variant="ghost">See all</LpButton></template>
  </LpSection>

  <!-- And with no container at all, which is how a page-level heading is used. -->
  <LpSection as="h2" level="xl" title="On the page, unwrapped" />

  <!-- A section of a site, a size above a panel's. -->
  <LpSection as="h2" level="2xl" title="Everything in one place" description="A heading over a block of a landing page." />
</div>`,
  thumb: `<LpCard class="w-72">
  <LpSection as="h3" level="sm" title="Billing" description="Invoices and your plan.">
    <template #actions><LpButton size="sm" variant="outline">Add card</LpButton></template>
  </LpSection>
</LpCard>`,
} satisfies EntryDef

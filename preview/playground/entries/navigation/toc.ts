import { reactive } from "vue"
import { LpSwitch, LpTableOfContents } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "TableOfContents",
  description:
    "On-this-page rail with scroll-spy: nested heading links, an indicator that slides to the section in view, and smooth-scroll on click. The indicator follows the hovered link as in Tabs; `:hover-follow=\"false\"` pins it to the section in view (the toggle). A click writes the section into the address; `:hash=\"false\"` leaves it alone, for an app whose router lives in the hash.",
  components: { LpTableOfContents, LpSwitch },
  state: () =>
    reactive({
      follow: true,
      links: [
        { id: "toc-install", text: "Install" },
        {
          id: "toc-usage",
          text: "Usage",
          children: [
            { id: "toc-nuxt", text: "Nuxt module" },
            { id: "toc-vite", text: "Vite" },
          ],
        },
        { id: "toc-theming", text: "Theming" },
      ],
    }),
  template: `<div class="flex gap-8">
  <div class="flex w-52 shrink-0 flex-col gap-3">
    <label class="flex items-center gap-2 text-xs text-muted"><LpSwitch v-model="follow" /> Follow hover</label>
    <LpTableOfContents :links="links" :hover-follow="follow" />
  </div>
  <!-- Scrollable article so the spy has something to track. -->
  <div class="h-72 flex-1 overflow-y-auto rounded-card border border-line p-4">
    <section v-for="l in [links[0], links[1], links[1].children[0], links[1].children[1], links[2]]" :key="l.id" :id="l.id" class="mb-6">
      <h3 class="mb-2 font-semibold text-ink">{{ l.text }}</h3>
      <p class="text-sm text-muted">Scroll this panel — the rail tracks the heading in view.</p>
      <p class="mt-2 text-sm text-muted">Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore.</p>
    </section>
  </div>
</div>`,
  thumb: `<div class="w-48">
  <LpTableOfContents :links="links" />
</div>`,
} satisfies EntryDef

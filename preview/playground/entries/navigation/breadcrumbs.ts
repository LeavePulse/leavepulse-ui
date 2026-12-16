import { reactive } from "vue"
import { LpBreadcrumbs } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "Breadcrumbs",
  description:
    "Hierarchical navigation trail, an ordered list with the last crumb marked as the current page. A crumb with `to` (or an app-relative `href`) renders the link component from `provideLpConfig`, so it navigates client-side: here that is the preview's own router, standing in for RouterLink or NuxtLink. Short of room the parent crumbs fold first, down to an ellipsis each (their name in a tooltip), and only then is the current crumb cut; LpAppShell takes a trail as `breadcrumbs` and keeps the page's name whole on a phone.",
  components: { LpBreadcrumbs },
  state: () =>
    reactive({
      items: [{ label: "Home", href: "#" }, { label: "Servers", href: "#" }, { label: "ger-01-p" }],
      routed: [{ label: "Components", to: "/" }, { label: "Button", to: "/component/button" }, { label: "Breadcrumbs" }],
    }),
  template: `<div class="flex flex-col gap-3">
  <LpBreadcrumbs :items="items" />
  <LpBreadcrumbs :items="routed" />
</div>`,
  thumb: `<LpBreadcrumbs :items="tTrail" />`,
  thumbLoop: {
    every: 1800,
    frames: [
      { tTrail: [{ label: "Home", href: "#" }, { label: "Servers", href: "#" }, { label: "ger-01-p" }] },
      { tTrail: [{ label: "Home", href: "#" }, { label: "Servers", href: "#" }, { label: "ger-01-p", href: "#" }, { label: "Logs" }] },
      { tTrail: [{ label: "Home", href: "#" }, { label: "Servers" }] },
    ],
  },
} satisfies EntryDef

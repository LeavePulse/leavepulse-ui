import CommandContextDemo from "../../CommandContextDemo.vue"
import type { EntryDef } from "../shared"

export default { name: "Contextual palette",
  description: "A palette built from the current page: fields keep their original bindings, tabs and table actions register themselves, and Theme opens a draft editor. Page commands add a validated input step and an action with Undo. Try CPU, Theme, dtnrb, @, #, &, >, ?; Alt+P pins the highlighted result. See README for the provider and registration API.",
  components: { CommandContextDemo }, template: `<CommandContextDemo />`,
} satisfies EntryDef

// Shared by the preview entries that came from looks.ts.
import { defineComponent, h } from "vue"
import { provideLpConfig, SHADER_PRESETS } from "../../../src"

// Overlays and look: components built from ideas seen in other kits, written from scratch.
// Each array lands in the section it is named after (see registry.ts).
/* Turns pseudo-localisation on for every kit label below it, the way an app would at its root. */
export const PseudoScope = defineComponent({
  name: "PseudoScope",
  props: { on: { type: Boolean, default: false } },
  setup(props, { slots }) {
    provideLpConfig(() => ({ pseudoLocale: props.on }))
    return () => h("div", { class: "contents" }, slots.default?.())
  },
})

export const presetOptions = SHADER_PRESETS.map((value) => ({ value, label: value[0].toUpperCase() + value.slice(1) }))

import { expect, test } from "bun:test"
import { createSSRApp, defineComponent, h, type Component } from "vue"
import { renderToString } from "vue/server-renderer"
import { kitComponent } from "../src/composables/kitComponent"
import { lpConfig, mergeConfig, provideLpConfig, type LpConfig } from "../src/composables/useLpConfig"

/* `kitComponent` takes any key; the config's type knows only the kit's own. */
const defaults = (table: Record<string, Record<string, unknown>>) => ({ defaults: table }) as LpConfig

const Probe = kitComponent(
  defineComponent({
    props: { size: { type: String, default: "md" }, menuTitle: String, on: Boolean },
    setup: (props) => () => `${props.size} ${props.menuTitle ?? "-"} ${props.on}|`,
  }),
  "probe",
)
const Around = kitComponent(defineComponent({ setup: (_, { slots }) => () => [h(Probe), slots.default?.()] }), "around")
const Section = defineComponent({
  props: { config: Object },
  setup(props, { slots }) {
    provideLpConfig(() => props.config as LpConfig)
    return () => slots.default?.()
  },
})

const draw = async (root: () => unknown, config: LpConfig) =>
  (await renderToString(createSSRApp({ render: root } as Component).use(lpConfig(config)))).replace(/<!--.*?-->/g, "")

const APP = defaults({ probe: { size: "sm", menuTitle: "app", on: true, stranger: 1 } })

test("a prop not written takes the app's default, a written one keeps its value, false included", async () => {
  expect(await draw(() => h(Probe), {})).toBe("md - false|")
  expect(await draw(() => h(Probe), APP)).toBe("sm app true|")
  expect(await draw(() => h(Probe, { size: "lg", "menu-title": "mine", on: false }), APP)).toBe("lg mine false|")
  expect(await draw(() => h(Probe, { size: undefined }), APP)).toBe("sm app true|")
})

test("the nearest section wins per prop, and the kit's own part keeps the component's default", async () => {
  expect(await draw(() => h(Section, { config: defaults({ probe: { size: "lg" } }) }, () => h(Probe)), APP)).toBe("lg app true|")
  expect(await draw(() => h(Around), APP)).toBe("md - false|")
})

test("a whole view takes the app's defaults inside the kit too, under what its owner writes", async () => {
  const View = kitComponent(
    defineComponent({ appDefaults: true, props: { size: { type: String, default: "md" }, menuTitle: String }, setup: (props) => () => `${props.size} ${props.menuTitle ?? "-"}|` } as never) as Component,
    "probe",
  )
  const Owner = kitComponent(defineComponent({ setup: () => () => h(View, { size: "lg" }) }), "owner")
  expect(await draw(() => h(Owner), APP)).toBe("lg app|")
})

test("defaults, motion and text of a nested config refine the outer one's", () => {
  const merged = mergeConfig({ defaults: { button: { size: "sm" } }, motion: "calm", text: "wrap" }, { defaults: { button: { variant: "soft" }, badge: { size: "sm" } }, text: "cut" })
  expect(merged.defaults).toEqual({ button: { size: "sm", variant: "soft" }, badge: { size: "sm" } })
  expect(merged.motion).toBe("calm")
  expect(merged.text).toBe("cut")
})

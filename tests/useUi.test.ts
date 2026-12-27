import { describe, expect, test } from "bun:test"
import { createSSRApp, defineComponent, h } from "vue"
import { renderToString } from "vue/server-renderer"
import { kitComponent } from "../src/composables/kitComponent"
import { lpConfig } from "../src/composables/useLpConfig"
import { splitMarks } from "../src/composables/classMarks"
import { joinMarks, partClass, partProps } from "../src/composables/useMergedClass"
import { mergeUiConfig, useUi } from "../src/composables/useUi"

async function resolve(configUi: Record<string, Record<string, string>> | undefined, lookUi: Record<string, Record<string, string>> | undefined, mine?: Record<string, string>) {
  let out: Record<string, string> = {}
  const Probe = defineComponent({
    props: ["ui"],
    setup(props: { ui?: Record<string, string> }) {
      const ui = useUi("modal", () => ({ header: "p-5 pb-3 text-lg", footer: "flex justify-end p-5" }), () => props.ui)
      out = ui.value
      return () => h("div")
    },
  })
  const app = createSSRApp(kitComponent(Probe), { ui: mine })
  app.use(lpConfig({ ui: configUi, look: lookUi ? { name: "test", ui: lookUi } : undefined }))
  await renderToString(app)
  return out
}

describe("useUi", () => {
  test("the kit's own classes stand when nothing overrides them", async () => {
    expect(await resolve(undefined, undefined)).toEqual({ header: "p-5 pb-3 text-lg", footer: "flex justify-end p-5" })
  })

  test("look, then config, then the instance, each winning where they conflict", async () => {
    const ui = await resolve({ modal: { header: "p-4 border-b" } }, { modal: { header: "p-2 text-sm" } }, { header: "p-3" })
    // Padding: kit p-5 pb-3 → look p-2 → config p-4 → instance p-3 (a later p-* takes pb-* with it);
    // text-sm from the look beats text-lg; border-b, which nothing else says, is simply added.
    expect(ui.header.trim().split(/\s+/).sort()).toEqual(["border-b", "p-3", "text-sm"].sort())
    expect(ui.footer).toBe("flex justify-end p-5")
  })

  const words = (text: unknown) => String(text).trim().split(/\s+/)

  test("a state class the template adds does not beat the app's", async () => {
    const { header } = await resolve(undefined, undefined, { header: "opacity-100 z-modal rounded-control ease-linear" })
    const drawn = partClass([header, "opacity-40 z-sticky rounded-field ease-spring", { "text-muted": true }])
    expect(words(drawn).slice(-4)).toEqual(["opacity-100", "z-modal", "rounded-control", "ease-linear"])
    for (const lost of ["opacity-40", "z-sticky", "rounded-field", "ease-spring"]) expect(words(drawn)).not.toContain(lost)
    expect(words(drawn)).toContain("text-muted")
    // Handed on to another component, it is still the app's.
    expect(words(partClass(["opacity-100", drawn, "opacity-0"]))).not.toContain("opacity-0")
    expect(words((partProps({ class: header }, { class: "opacity-0" }) as { class: string }).class)).not.toContain("opacity-0")
  })

  test("an !important of the kit's gives way too, and only where they meet", () => {
    expect(words(joinMarks("!rounded-none !border-0 hover:p-1!", "rounded-card hover:p-2"))).toEqual(["!border-0", "rounded-card", "hover:p-2"])
  })

  test("without an override Vue's own string comes back, conflicts and all", () => {
    expect(partClass(["p-2  p-4", { "p-6": true }, ["opacity-40"]])).toBe("p-2  p-4 p-6 opacity-40")
  })

  test("an override settles only what it speaks of: the kit's own conflicts stay the stylesheet's", () => {
    const own = joinMarks("mx-auto rounded-card", "max-w-40")
    expect(words(partClass([own, "m-0"]))).toEqual(["mx-auto", "rounded-card", "m-0", "max-w-40"])
    expect(words(partClass([joinMarks("mx-auto", "m-2"), "m-0"]))).toEqual(["m-2"])
  })

  test("a part with nothing of the kit's keeps the app's class over the state's", async () => {
    expect(words(partClass([joinMarks("", "opacity-100"), "opacity-40"]))).toEqual(["opacity-100"])
    expect(splitMarks("a \fb c \fd")).toEqual(["a c", "b d"])
  })

  test("nested configs refine per part instead of replacing the component", () => {
    expect(mergeUiConfig({ modal: { header: "p-4", footer: "gap-2" } }, { modal: { header: "p-2" }, table: { row: "h-9" } })).toEqual({
      modal: { header: "p-2", footer: "gap-2" },
      table: { row: "h-9" },
    })
  })
})
